"use client";

import { useEffect, useRef, useState } from "react";
import { historyFor, readEvents, type Answer, type Turn } from "@/lib/chat";
import { MODELS, PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { loadChat, loadModels, saveChat, saveModels } from "@/lib/storage";
import { AnswerView } from "./AnswerView";
import { Composer } from "./Composer";

export function Chat({
  password,
  onUnauthorized,
}: {
  password: string;
  onUnauthorized: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>(loadChat);
  const [models, setModels] = useState(loadModels);
  const [tab, setTab] = useState<Provider>("chatgpt");
  const aborts = useRef(new Map<string, AbortController>());
  const lastTurn = useRef<HTMLElement>(null);

  const busy = turns.some((t) => PROVIDERS.some((p) => t.answers[p].status === "streaming"));

  // 답이 오는 동안에는 저장하지 않고, 멈춘 뒤 한 번만 저장합니다.
  useEffect(() => {
    if (!busy) saveChat(turns);
  }, [turns, busy]);
  useEffect(() => saveModels(models), [models]);

  // 새 질문을 보내면 그 질문이 화면 위로 오게 합니다.
  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: "start" });
  }, [turns.length]);

  // 화면을 떠나면 받던 답을 멈춥니다.
  useEffect(() => {
    const running = aborts.current;
    return () => running.forEach((a) => a.abort());
  }, []);

  function patch(turnId: string, provider: Provider, change: (a: Answer) => Partial<Answer>) {
    setTurns((all) =>
      all.map((t) => {
        if (t.id !== turnId) return t;
        const answer = t.answers[provider];
        return { ...t, answers: { ...t.answers, [provider]: { ...answer, ...change(answer) } } };
      }),
    );
  }

  async function run(turnId: string, provider: Provider, before: Turn[], prompt: string) {
    const model = models[provider];
    const abort = new AbortController();
    const key = `${turnId}:${provider}`;
    aborts.current.set(key, abort);
    patch(turnId, provider, () => ({ status: "streaming", text: "", note: undefined, model }));

    const fail = (note: string) => patch(turnId, provider, () => ({ status: "error", note }));
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-app-password": encodeURIComponent(password),
        },
        body: JSON.stringify({ provider, model, messages: historyFor(before, provider, prompt) }),
        signal: abort.signal,
      });
      if (res.status === 401) {
        fail("비밀번호를 다시 입력해 주세요.");
        onUnauthorized();
        return;
      }
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        fail(data?.message ?? "서버에서 오류가 났습니다. 다시 시도해 주세요.");
        return;
      }
      for await (const event of readEvents(res.body)) {
        if (event.type === "delta") {
          patch(turnId, provider, (a) => ({ text: a.text + event.text }));
        } else if (event.type === "done") {
          patch(turnId, provider, () => ({ status: "done", note: event.note }));
          return;
        } else {
          fail(event.message);
          return;
        }
      }
      fail("연결이 끊겨 답을 다 받지 못했습니다.");
    } catch {
      if (abort.signal.aborted) {
        patch(turnId, provider, () => ({ status: "stopped", note: "답을 멈췄습니다." }));
      } else {
        fail("연결이 끊겨 답을 다 받지 못했습니다.");
      }
    } finally {
      aborts.current.delete(key);
    }
  }

  function send(prompt: string) {
    const blank = (p: Provider): Answer => ({ status: "streaming", text: "", model: models[p] });
    const turn: Turn = {
      id: `${Date.now()}`,
      prompt,
      answers: { chatgpt: blank("chatgpt"), claude: blank("claude") },
    };
    setTurns([...turns, turn]);
    for (const p of PROVIDERS) void run(turn.id, p, turns, prompt);
  }

  return (
    <div className="app">
      <header>
        <p className="brand">all ai</p>
        <button className="quiet" disabled={busy || turns.length === 0} onClick={() => setTurns([])}>
          새 대화
        </button>
      </header>

      <div className="heads" data-tab={tab}>
        {PROVIDERS.map((p) => (
          <div key={p} className="head" data-provider={p}>
            <button className="name" aria-pressed={tab === p} onClick={() => setTab(p)}>
              {PROVIDER_NAME[p]}
            </button>
            <select
              aria-label={`${PROVIDER_NAME[p]} 모델`}
              value={models[p]}
              disabled={busy}
              onChange={(e) => setModels({ ...models, [p]: e.target.value })}
            >
              {MODELS[p].map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <main className="turns" data-tab={tab}>
        {turns.length === 0 && (
          <h1 className="empty">
            무엇이든 물어보세요
            <br />두 AI가 함께 답합니다
          </h1>
        )}
        {turns.map((turn, i) => {
          const last = i === turns.length - 1;
          return (
            <section key={turn.id} className="turn" ref={last ? lastTurn : undefined}>
              <h2 className="prompt">{turn.prompt}</h2>
              <div className="answers">
                {PROVIDERS.map((p) => (
                  <AnswerView
                    key={p}
                    provider={p}
                    answer={turn.answers[p]}
                    onRetry={
                      last ? () => void run(turn.id, p, turns.slice(0, i), turn.prompt) : undefined
                    }
                  />
                ))}
              </div>
            </section>
          );
        })}
      </main>

      <Composer busy={busy} onSend={send} onStop={() => aborts.current.forEach((a) => a.abort())} />
    </div>
  );
}
