"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Menu as MenuIcon, MessagesSquare, Search, UserRound } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { TALK_LIMIT, type Slot, type Turn } from "@/lib/chat";
import { modelLabel, PROVIDER_NAME, providerOf, type Provider } from "@/lib/models";
import {
  modelChanges,
  newId,
  tokensOf,
  type Mode,
  type ModelChange,
  type Workspace,
} from "@/lib/workspace";
import { AnswerCard } from "./AnswerCard";
import { Composer } from "./Composer";
import { FolderDialog } from "./FolderDialog";
import { AppsDialog } from "./AppsDialog";
import { Buddies } from "./Buddies";
import { GuideDialog } from "./GuideDialog";
import { Jobs, Usage } from "./Status";
import { SearchDialog } from "./SearchDialog";
import { Sidebar } from "./Sidebar";
import { modelFor, runningIn, useChats, type Access } from "./useChats";

const MODES: Record<Mode, string> = {
  compare: "기본",
  talk: "대화",
  direct: "지시",
  check: "검토",
  code: "코드",
};
const count = new Intl.NumberFormat("ko-KR", { notation: "compact" });

/** 답 위에 붙일 단계 이름입니다. 단계가 없는 질문은 AI 이름만 씁니다. */
const STEP_TITLES: Partial<Record<NonNullable<Turn["kind"]>, Partial<Record<Slot, string>>>> = {
  direct: { lead: "지시", work: "작업" },
  check: { chatgpt: "초안", claude: "검토와 최종안" },
  collaborate: { chatgpt: "초안", claude: "검토", merged: "최종안" },
};

/** 마지막 말을 지우고 그 자리부터 다시 하게 합니다. */
function redo(turn: Turn, slot: Slot): Turn {
  const answers = { ...turn.answers };
  delete answers[slot];
  return { ...turn, answers };
}

function ModelNotice({ provider, from, to }: ModelChange) {
  return (
    <p className="model-notice" role="status">
      {PROVIDER_NAME[provider]} 모델을 바꿨습니다 · {modelLabel(provider, from)} →{" "}
      {modelLabel(provider, to)}
    </p>
  );
}

export function Chat({
  initial,
  access,
  subscription,
  notice,
  onUnauthorized,
}: {
  initial: Workspace;
  access: Access;
  subscription: boolean;
  notice?: string;
  onUnauthorized: () => void;
}) {
  const {
    ws,
    setWs,
    saveFailed,
    send,
    decide,
    talkMore,
    pause,
    pausing,
    forward,
    retry,
    stop,
    removeChat,
  } = useChats(initial, access, onUnauthorized);
  const [searching, setSearching] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [linking, setLinking] = useState(false);
  const [guiding, setGuiding] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const lastTurn = useRef<HTMLElement>(null);
  const talkEnd = useRef<HTMLDivElement>(null);
  const wasBusy = useRef(false);

  const chat = ws.chats.find((c) => c.id === ws.chatId);
  const turns = chat?.turns ?? [];
  const busy = runningIn(turns) > 0;
  const tokens = tokensOf(turns);
  const changes = modelChanges(turns, ws.models);
  const talkingNow = busy && turns.at(-1)?.kind === "talk";
  const folder = ws.projects.find((p) => p.id === ws.projectId)?.folder;
  const usableFolder = subscription ? folder : undefined;

  async function readLimits() {
    if (!subscription) return;
    const res = await fetch("/api/limits", {
      headers: { "x-app-password": encodeURIComponent(access.password) },
    }).catch(() => null);
    if (!res?.ok) return;
    const found = (await res.json()) as Workspace["limits"];
    // 이번에 알아내지 못한 AI는 마지막으로 본 값을 그대로 둡니다.
    const known = Object.fromEntries(Object.entries(found).filter(([, limits]) => limits.length));
    setWs((w) => ({ ...w, limits: { ...w.limits, ...known } }));
  }

  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      setSearching(true);
    };
    document.addEventListener("keydown", open);
    return () => document.removeEventListener("keydown", open);
  }, []);

  // 새 질문을 보내거나 대화를 옮기면 마지막 질문이 화면 위로 옵니다.
  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: "start" });
  }, [ws.chatId, turns.length]);

  // 두 AI가 이야기하는 동안 끝을 보고 있으면 새 말을 따라 내려갑니다. 위를 읽고 있으면 그대로 둡니다.
  useEffect(() => {
    const end = talkEnd.current;
    const talking = busy || wasBusy.current;
    wasBusy.current = busy;
    if (!talking || !end) return;
    const hidden = end.getBoundingClientRect().bottom - innerHeight;
    if (hidden < 260) end.scrollIntoView({ block: "nearest" });
  }, [busy, turns]);

  function selectChat(id: string) {
    setSidebar(false);
    setWs((w) => {
      const found = w.chats.find((c) => c.id === id);
      if (!found) return w;
      const chats = w.chats.map((c) => (c.id === id ? { ...c, unseen: false } : c));
      return { ...w, chats, chatId: id, projectId: found.projectId };
    });
  }

  return (
    <div className="app">
      <Sidebar
        ws={ws}
        open={sidebar}
        onClose={() => setSidebar(false)}
        onSelectProject={(projectId) => setWs((w) => ({ ...w, projectId, chatId: null }))}
        onAddProject={(name) => {
          const project = { id: newId(), name };
          setWs((w) => ({
            ...w,
            projects: [...w.projects, project],
            projectId: project.id,
            chatId: null,
          }));
        }}
        onRemoveProject={(id) => {
          ws.chats.filter((c) => c.projectId === id).forEach((c) => removeChat(c.id));
          setWs((w) => {
            const projects = w.projects.filter((p) => p.id !== id);
            return w.projectId === id
              ? { ...w, projects, projectId: projects[0].id, chatId: null }
              : { ...w, projects };
          });
        }}
        onBuddy={(p, on) => setWs((w) => ({ ...w, buddies: { ...w.buddies, [p]: on } }))}
        onApps={() => {
          setSidebar(false);
          setLinking(true);
        }}
        onGuide={() => {
          setSidebar(false);
          setGuiding(true);
        }}
        onSelectChat={selectChat}
        onRemoveChat={removeChat}
        onNewChat={() => {
          setSidebar(false);
          setWs((w) => ({ ...w, chatId: null }));
        }}
      />

      <div className="work">
        <div className="heading">
          <IconButton
            className="narrow"
            variant="ghost"
            size="lg"
            label="대화 목록"
            icon={<MenuIcon size={20} aria-hidden />}
            onClick={() => setSidebar(true)}
          />
          {chat ? (
            <input
              className="title"
              aria-label="대화 제목"
              maxLength={60}
              value={chat.title}
              onChange={(e) => {
                const title = e.target.value;
                setWs((w) => ({
                  ...w,
                  chats: w.chats.map((c) => (c.id === chat.id ? { ...c, title } : c)),
                }));
              }}
            />
          ) : (
            <h1 className="title">새 대화</h1>
          )}
          {tokens > 0 && <span className="chat-tokens">토큰 {count.format(tokens)}</span>}
          <SegmentedControl
            label="방식"
            size="lg"
            value={ws.mode}
            onChange={(mode) => setWs((w) => ({ ...w, mode: mode as Mode }))}
          >
            {(Object.keys(MODES) as Mode[])
              .filter((mode) => mode !== "code" || subscription)
              .map((mode) => (
                <SegmentedControlItem key={mode} value={mode} label={MODES[mode]} />
              ))}
          </SegmentedControl>
          <Usage
            ws={ws}
            subscription={subscription}
            onOpen={() => void readLimits()}
            onBudget={(p, dollars) =>
              setWs((w) => ({ ...w, budget: { ...w.budget, [p]: dollars } }))
            }
          />
          <Jobs ws={ws} onSelect={selectChat} />
          <Button
            className="search"
            size="lg"
            label="검색"
            icon={<Search size={17} aria-hidden />}
            endContent={<Kbd keys="ctrl+k" />}
            onClick={() => setSearching(true)}
          />
        </div>

        {(notice || saveFailed) && (
          <Banner
            container="section"
            status={saveFailed ? "error" : "info"}
            title={
              saveFailed
                ? "대화를 이 브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요."
                : notice
            }
          />
        )}

        <main className="turns" data-buddies={Object.values(ws.buddies).some(Boolean) || undefined}>
          {chat &&
            turns.map((turn, i) => {
              const last = i === turns.length - 1;
              const going = last && busy;
              const titles = turn.kind && STEP_TITLES[turn.kind];
              const asked = Object.keys(turn.answers) as Slot[];
              // 지시와 검토는 아직 오지 않은 차례도 미리 보여 줍니다.
              const slots = going && turn.steps ? turn.steps : asked;
              // 기본만 두 열을 쓰고, 나머지는 가운데 한 열로 봅니다.
              const wide = !turn.kind && slots.length > 1;
              const talking = turn.kind === "talk";
              const said = asked.filter((s) => turn.answers[s]?.status === "done").length;
              const noticeOf = (slot: Slot) => {
                const change = changes.at[`${turn.id}:${slot}`];
                return change && <ModelNotice {...change} />;
              };
              return (
                <Fragment key={turn.id}>
                  {wide && slots.map((slot) => <Fragment key={slot}>{noticeOf(slot)}</Fragment>)}
                  <section
                    className={wide ? "turn wide" : "turn"}
                    ref={last ? lastTurn : undefined}
                  >
                    <h2 className="prompt">
                      <UserRound size={18} aria-hidden />
                      <span>
                        {turn.prompt}
                        {turn.attachments?.map((a, j) => (
                          <small key={j}>{a.name}</small>
                        ))}
                        {turn.folder && <small>작업 폴더 {turn.folder}</small>}
                      </span>
                    </h2>
                    <div className="cards">
                      {slots.map((slot, j) => (
                        <Fragment key={slot}>
                          {!wide && noticeOf(slot)}
                          <AnswerCard
                            slot={slot}
                            step={titles && j + 1}
                            title={titles?.[slot]}
                            answer={turn.answers[slot]}
                            onDecide={decide}
                            next={providerOf(modelFor(ws, slot))}
                            onRetry={
                              // 예전 협업은 다시 받을 수 없고, 대화는 마지막 말만 다시 받습니다.
                              last &&
                              !busy &&
                              turn.kind !== "collaborate" &&
                              (!talking || j === slots.length - 1)
                                ? () =>
                                    talking
                                      ? talkMore(chat.id, redo(turn, slot), 1)
                                      : retry(chat.id, turn, slot)
                                : undefined
                            }
                            onForward={
                              !busy && (!turn.kind || turn.kind === "review")
                                ? () => forward(turn, slot as Provider)
                                : undefined
                            }
                          />
                        </Fragment>
                      ))}
                      {talking && last && (
                        <div className="talk-more" ref={talkEnd}>
                          {busy ? (
                            <span className="note">{said + 1}번째 말을 하고 있습니다</span>
                          ) : (
                            <>
                              {said > 0 && said % TALK_LIMIT === 0 && (
                                <p className="note">
                                  한도를 아끼려고 {TALK_LIMIT}번째 말에서 쉬고 있습니다
                                </p>
                              )}
                              <Button
                                label="대화 이어 가기"
                                size="lg"
                                icon={<MessagesSquare size={17} aria-hidden />}
                                onClick={() => talkMore(chat.id, turn)}
                              />
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    {last &&
                      (!busy || talking) &&
                      changes.now.map((c) => <ModelNotice key={c.provider} {...c} />)}
                  </section>
                </Fragment>
              );
            })}
        </main>

        <Composer
          busy={busy}
          mode={ws.mode}
          roles={ws.roles}
          onRoles={(roles) => setWs((w) => ({ ...w, roles }))}
          web={ws.web}
          onWeb={(web) => setWs((w) => ({ ...w, web }))}
          canFolder={subscription}
          folder={folder}
          onFolder={() => setChoosing(true)}
          models={ws.models}
          onModel={(p, id) => setWs((w) => ({ ...w, models: { ...w.models, [p]: id } }))}
          efforts={ws.efforts}
          onEffort={(model, effort) =>
            setWs((w) => ({ ...w, efforts: { ...w.efforts, [model]: effort } }))
          }
          onSend={(prompt, targets, files) => send(prompt, targets, files, usableFolder)}
          onStop={() => chat && stop(chat.id)}
          onPause={chat && talkingNow ? () => pause(chat.id) : undefined}
          pausing={!!chat && pausing.includes(chat.id)}
        />
      </div>

      <Buddies ws={ws} />

      {linking && (
        <AppsDialog
          apps={ws.apps}
          folder={usableFolder}
          password={access.password}
          onClose={() => setLinking(false)}
          onChange={(id, on) =>
            setWs((w) => ({ ...w, apps: [...w.apps.filter((x) => x !== id), ...(on ? [id] : [])] }))
          }
        />
      )}

      {guiding && (
        <GuideDialog
          common={ws.guide}
          project={ws.projects.find((p) => p.id === ws.projectId)!}
          folder={usableFolder}
          web={ws.web && subscription}
          password={access.password}
          onClose={() => setGuiding(false)}
          onSave={(guide, own) => {
            setGuiding(false);
            setWs((w) => ({
              ...w,
              guide,
              projects: w.projects.map((p) => (p.id === w.projectId ? { ...p, guide: own } : p)),
            }));
          }}
        />
      )}

      {choosing && (
        <FolderDialog
          initial={folder}
          password={access.password}
          onClose={() => setChoosing(false)}
          onPick={(picked) => {
            setChoosing(false);
            setWs((w) => ({
              ...w,
              projects: w.projects.map((p) =>
                p.id === w.projectId ? { ...p, folder: picked } : p,
              ),
            }));
          }}
        />
      )}

      {searching && (
        <SearchDialog
          ws={ws}
          onClose={() => setSearching(false)}
          onSelect={(id) => {
            selectChat(id);
            setSearching(false);
          }}
        />
      )}
    </div>
  );
}
