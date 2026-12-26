"use client";

import { useEffect, useRef, useState } from "react";
import { readAttachment } from "@/lib/attach";
import {
  CHECK_STEPS,
  checkPrompt,
  historyFor,
  MAX_BODY_BYTES,
  questionOf,
  readEvents,
  reviewPrompt,
  talkPrompt,
  talkSteps,
  TOO_LONG,
  writerOf,
  type Answer,
  type Attachment,
  type Image,
  type Slot,
  type Turn,
} from "@/lib/chat";
import { effortOf, otherProvider, PROVIDER_NAME, type Provider } from "@/lib/models";
import { addUsage, newId, saveWorkspace, type Workspace } from "@/lib/workspace";

const DISCONNECTED = "연결이 끊겨 답을 다 받지 못했습니다.";

export type Access = { password: string; preview: boolean; canSave: boolean };

/** 바로 앞에서 만든 그림을 돌려줍니다. "여기서 색만 바꿔 줘" 같은 부탁에 씁니다. */
async function lastPicture(before: Turn[]): Promise<Image | undefined> {
  const files = Object.values(before.at(-1)?.answers ?? {}).flatMap((a) => a.files ?? []);
  const file = files.findLast((f) => f.mediaType.startsWith("image/"));
  if (!file) return;
  const blob = await (await fetch(`data:${file.mediaType};base64,${file.data}`)).blob();
  const image = await readAttachment(new File([blob], file.name, { type: file.mediaType }));
  return image.kind === "image" ? { mediaType: image.mediaType, data: image.data } : undefined;
}

/** 대화 상태와 AI 요청을 맡습니다. 다른 대화로 옮겨도 받던 답은 계속 받습니다. */
export function useChats(initial: Workspace, access: Access, onUnauthorized: () => void) {
  const [ws, setWs] = useState(initial);
  const [saveFailed, setSaveFailed] = useState(false);
  const aborts = useRef(new Map<string, AbortController>());

  // 답을 받는 동안에도 1초마다 저장합니다. 변경이 멈추기를 기다리면 긴 답을 받다 닫을 때 질문까지 잃습니다.
  const latest = useRef(ws);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    latest.current = ws;
    if (!access.canSave || saveTimer.current) return;
    saveTimer.current = setTimeout(() => {
      saveTimer.current = undefined;
      saveWorkspace(latest.current).then(
        () => setSaveFailed(false),
        () => setSaveFailed(true),
      );
    }, 1000);
  }, [ws, access.canSave]);

  useEffect(() => {
    const running = aborts.current;
    return () => running.forEach((a) => a.abort());
  }, []);

  function setAnswers(
    chatId: string,
    turnId: string,
    change: (now: Turn["answers"]) => Turn["answers"],
  ) {
    const inTurn = (t: Turn) => (t.id === turnId ? { ...t, answers: change(t.answers) } : t);
    setWs((w) => ({
      ...w,
      chats: w.chats.map((c) => (c.id === chatId ? { ...c, turns: c.turns.map(inTurn) } : c)),
    }));
  }

  /** 답 하나를 받습니다. 끝난 상태를 돌려줍니다. */
  async function receive(
    chatId: string,
    before: Turn[],
    turn: Turn,
    slot: Slot,
    text?: string,
  ): Promise<Answer> {
    const provider = writerOf(slot);
    const model = ws.models[provider];
    const effort = effortOf(provider, model, ws.efforts);
    const startedAt = Date.now();
    let answer: Answer = { status: "streaming", text: "", model, effort, startedAt };
    const update = (change: Partial<Answer>) => {
      const next = { ...answer, ...change };
      if (next.status !== "streaming") {
        next.activity = undefined;
        next.seconds = Math.round((Date.now() - startedAt) / 1000);
      }
      answer = next;
      setAnswers(chatId, turn.id, (now) => ({ ...now, [slot]: next }));
      return next;
    };
    update({});
    if (access.preview) {
      return update({
        status: "error",
        note: "지금은 미리보기입니다. API 키를 연결하면 답을 받을 수 있습니다.",
      });
    }

    const key = `${chatId}:${turn.id}:${slot}`;
    const abort = new AbortController();
    aborts.current.set(key, abort);
    try {
      const question = questionOf(turn, text);
      const picture = await lastPicture(before);
      if (picture) question.images = [...(question.images ?? []), picture];
      const messages = historyFor(before, provider, question);
      const { folder } = turn;
      const body = new Blob([JSON.stringify({ provider, model, effort, messages, folder })]);
      if (body.size > MAX_BODY_BYTES) return update({ status: "error", note: TOO_LONG });
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-app-password": encodeURIComponent(access.password),
        },
        body,
        signal: abort.signal,
      });
      if (res.status === 401) {
        onUnauthorized();
        return update({ status: "error", note: "비밀번호를 다시 입력해 주세요." });
      }
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        return update({
          status: "error",
          note: data?.message ?? "서버에서 오류가 났습니다. 다시 시도해 주세요.",
        });
      }
      setWs((w) => addUsage(w, provider, { calls: 1 }));
      for await (const event of readEvents(res.body)) {
        if (event.type === "delta") {
          update({ text: answer.text + event.text, activity: undefined });
        } else if (event.type === "thinking") {
          update({ thinking: (answer.thinking ?? "") + event.text, activity: undefined });
        } else if (event.type === "activity") {
          update({ activity: event.text });
        } else if (event.type === "edit") {
          update({ edits: [...(answer.edits ?? []), event.edit] });
        } else if (event.type === "file") {
          update({ files: [...(answer.files ?? []), event.file] });
        } else if (event.type === "limits") {
          setWs((w) => ({ ...w, limits: { ...w.limits, [provider]: event.limits } }));
        } else if (event.type === "done") {
          const { cost, tokens } = event;
          setWs((w) => addUsage(w, provider, { cost, tokens }));
          return update({ status: "done", note: event.note, tokens });
        } else {
          return update({ status: "error", note: event.message });
        }
      }
      return update({ status: "error", note: DISCONNECTED });
    } catch {
      return abort.signal.aborted
        ? update({ status: "stopped", note: "답을 멈췄습니다." })
        : update({ status: "error", note: DISCONNECTED });
    } finally {
      aborts.current.delete(key);
    }
  }

  /** 정해진 단계를 from부터 차례로 밟습니다. 한 단계라도 끝내지 못하면 멈춥니다. */
  async function runSteps(chatId: string, before: Turn[], turn: Turn, from: Slot) {
    const steps = turn.steps ?? [];
    const first = steps.indexOf(from);
    let answers: Turn["answers"] = {};
    for (const slot of steps.slice(0, first)) answers = { ...answers, [slot]: turn.answers[slot] };
    const kept = answers;
    setAnswers(chatId, turn.id, () => kept);
    for (const slot of steps.slice(first)) {
      const now = { ...turn, answers };
      const text =
        turn.kind === "talk"
          ? talkPrompt(now, writerOf(slot))
          : slot === "claude"
            ? checkPrompt(now)
            : undefined;
      const answer = await receive(chatId, before, now, slot, text);
      if (answer.status !== "done") return;
      answers = { ...answers, [slot]: answer };
    }
  }

  /** 답이 모두 끝났을 때 다른 대화를 보고 있으면 확인할 일로 남깁니다. */
  const finish = (chatId: string) =>
    setWs((w) => ({
      ...w,
      chats: w.chats.map((c) => (c.id === chatId && w.chatId !== chatId ? { ...c, unseen: true } : c)),
    }));

  /** 새 질문을 대화 끝에 붙이고 답을 받습니다. */
  function ask(
    prompt: string,
    targets: Provider[],
    extra: Omit<Turn, "id" | "prompt" | "answers"> = {},
  ) {
    const current = ws.chats.find((c) => c.id === ws.chatId);
    const chatId = current?.id ?? newId();
    const before = current?.turns ?? [];
    const blank = (p: Provider): Answer => ({ status: "streaming", text: "", model: ws.models[p] });
    const turn: Turn = {
      id: newId(),
      prompt,
      ...extra,
      answers: Object.fromEntries(
        (extra.steps?.slice(0, 1) ?? targets).map((slot) => [slot, blank(writerOf(slot))]),
      ),
    };
    const updatedAt = Date.now();
    setWs((w) => ({
      ...w,
      chatId,
      chats: current
        ? w.chats.map((c) => (c.id === chatId ? { ...c, updatedAt, turns: [...c.turns, turn] } : c))
        : [
            ...w.chats,
            {
              id: chatId,
              projectId: w.projectId,
              title: prompt.split("\n")[0].slice(0, 40),
              updatedAt,
              turns: [turn],
            },
          ],
    }));

    void (
      turn.steps
        ? runSteps(chatId, before, turn, turn.steps[0])
        : Promise.all(targets.map((p) => receive(chatId, before, turn, p)))
    ).then(() => finish(chatId));
  }

  return {
    ws,
    setWs,
    saveFailed,
    send(prompt: string, targets: Provider[], attachments: Attachment[]) {
      const { mode, rounds } = ws;
      const folder = ws.projects.find((p) => p.id === ws.projectId)?.folder;
      ask(prompt, targets, {
        ...(attachments.length ? { attachments } : {}),
        ...(mode === "talk" ? { kind: mode, steps: talkSteps(0, rounds) } : {}),
        ...(mode === "check" ? { kind: mode, steps: CHECK_STEPS } : {}),
        ...(mode === "code" ? { kind: mode, folder } : {}),
      });
    },
    /** 두 AI의 대화를 이어 갑니다. 끝내지 못한 말이 있으면 그 말부터 다시 합니다. */
    talkMore(chatId: string, turn: Turn) {
      const before = ws.chats.find((c) => c.id === chatId)!.turns.slice(0, -1);
      const said = Object.values(turn.answers).filter((a) => a.status === "done").length;
      const steps = talkSteps(0, said + ws.rounds);
      setWs((w) => ({
        ...w,
        chats: w.chats.map((c) =>
          c.id === chatId
            ? { ...c, turns: c.turns.map((t) => (t.id === turn.id ? { ...t, steps } : t)) }
            : c,
        ),
      }));
      void runSteps(chatId, before, { ...turn, steps }, steps[said]).then(() => finish(chatId));
    },
    /** 한 AI의 답을 다른 AI에게 보내 의견을 묻습니다. */
    forward(turn: Turn, from: Provider) {
      const to = otherProvider(from);
      ask(`${PROVIDER_NAME[from]}의 답을 ${PROVIDER_NAME[to]}에게 보내 의견을 물었습니다`, [to], {
        kind: "review",
        sent: reviewPrompt(turn, from),
        attachments: turn.attachments,
      });
    },
    /** 입력창에서 고른 모델로 다시 받습니다. 단계가 있으면 그 단계부터 끝까지 다시 합니다. */
    retry(chatId: string, turn: Turn, slot: Slot) {
      const before = ws.chats.find((c) => c.id === chatId)!.turns.slice(0, -1);
      const again = turn.steps
        ? runSteps(chatId, before, turn, slot)
        : receive(chatId, before, turn, slot);
      void again.then(() => finish(chatId));
    },
    stop(chatId: string) {
      aborts.current.forEach((a, key) => key.startsWith(`${chatId}:`) && a.abort());
    },
    removeChat(chatId: string) {
      aborts.current.forEach((a, key) => key.startsWith(`${chatId}:`) && a.abort());
      setWs((w) => ({
        ...w,
        chatId: w.chatId === chatId ? null : w.chatId,
        chats: w.chats.filter((c) => c.id !== chatId),
      }));
    },
  };
}

export const runningIn = (turns: Turn[]) =>
  turns.reduce(
    (n, t) => n + Object.values(t.answers).filter((a) => a.status === "streaming").length,
    0,
  );
