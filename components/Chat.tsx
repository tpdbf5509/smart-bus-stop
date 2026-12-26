"use client";

import { Menu as MenuIcon, Search, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Slot } from "@/lib/chat";
import { PROVIDERS } from "@/lib/models";
import { newId, type Mode, type Workspace } from "@/lib/workspace";
import { AnswerCard } from "./AnswerCard";
import { Composer } from "./Composer";
import { SearchDialog } from "./SearchDialog";
import { Sidebar } from "./Sidebar";
import { runningIn, useChats, type Access } from "./useChats";

const MODES: Record<Mode, string> = { compare: "비교", collaborate: "협업" };
const SLOTS: Slot[] = [...PROVIDERS, "merged"];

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
  const { ws, setWs, saveFailed, send, forward, retry, stop, removeChat } = useChats(
    initial,
    access,
    onUnauthorized,
  );
  const [searching, setSearching] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const lastTurn = useRef<HTMLElement>(null);

  const chat = ws.chats.find((c) => c.id === ws.chatId);
  const turns = chat?.turns ?? [];
  const busy = runningIn(turns) > 0;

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

  function selectChat(id: string) {
    setSidebar(false);
    setWs((w) => {
      const found = w.chats.find((c) => c.id === id);
      return found ? { ...w, chatId: id, projectId: found.projectId } : w;
    });
  }

  return (
    <div className="app">
      <Sidebar
        ws={ws}
        subscription={subscription}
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
        onSelectChat={selectChat}
        onRemoveChat={removeChat}
        onNewChat={() => {
          setSidebar(false);
          setWs((w) => ({ ...w, chatId: null }));
        }}
        onBudget={(p, dollars) => setWs((w) => ({ ...w, budget: { ...w.budget, [p]: dollars } }))}
      />

      <div className="work">
        <div className="heading">
          <button
            type="button"
            className="btn plain narrow"
            aria-label="대화 목록"
            onClick={() => setSidebar(true)}
          >
            <MenuIcon size={20} aria-hidden />
          </button>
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
          <div className="modes" role="group" aria-label="방식">
            {(Object.keys(MODES) as Mode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={ws.mode === mode}
                onClick={() => setWs((w) => ({ ...w, mode }))}
              >
                {MODES[mode]}
              </button>
            ))}
          </div>
          <button type="button" className="btn search" onClick={() => setSearching(true)}>
            <Search size={17} aria-hidden />
            <span>검색</span> <kbd>Ctrl+K</kbd>
          </button>
        </div>

        {(notice || saveFailed) && (
          <p className="notice" role="status">
            {saveFailed
              ? "대화를 이 브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요."
              : notice}
          </p>
        )}

        <main className="turns">
          {turns.length === 0 && (
            <p className="empty">
              {ws.mode === "compare" ? (
                <>
                  한 번 물으면
                  <br />두 답을 나란히 봅니다
                </>
              ) : (
                <>
                  두 AI가 답한 뒤
                  <br />
                  ChatGPT가 하나로 정리합니다
                </>
              )}
            </p>
          )}
          {chat &&
            turns.map((turn, i) => {
              const last = i === turns.length - 1;
              const slots = SLOTS.filter((s) => turn.answers[s]);
              return (
                <section key={turn.id} className="turn" ref={last ? lastTurn : undefined}>
                  <h2 className="prompt">
                    <UserRound size={20} aria-hidden />
                    <span>
                      {turn.prompt}
                      {turn.attachments?.map((a, j) => (
                        <small key={j}>{a.name}</small>
                      ))}
                    </span>
                  </h2>
                  <div className={slots.length === 1 ? "cards single" : "cards"}>
                    {slots.map((slot) => (
                      <AnswerCard
                        key={slot}
                        slot={slot}
                        answer={turn.answers[slot]!}
                        onRetry={
                          last && !busy
                            ? (model) => retry(chat.id, turn.id, slot, model)
                            : undefined
                        }
                        onForward={
                          slot !== "merged" && !busy ? () => forward(turn, slot) : undefined
                        }
                      />
                    ))}
                  </div>
                </section>
              );
            })}
        </main>

        <Composer
          busy={busy}
          collaborate={ws.mode === "collaborate"}
          models={ws.models}
          onModel={(p, id) => setWs((w) => ({ ...w, models: { ...w.models, [p]: id } }))}
          onSend={send}
          onStop={() => chat && stop(chat.id)}
        />
      </div>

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
