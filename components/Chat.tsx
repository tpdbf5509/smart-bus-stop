"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Menu as MenuIcon, Search, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { STEPS, type Slot } from "@/lib/chat";
import { PROVIDERS } from "@/lib/models";
import { newId, type Mode, type Workspace } from "@/lib/workspace";
import { AnswerCard } from "./AnswerCard";
import { Composer } from "./Composer";
import { Jobs, Usage } from "./Status";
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
          <SegmentedControl
            label="방식"
            size="lg"
            value={ws.mode}
            onChange={(mode) => setWs((w) => ({ ...w, mode: mode as Mode }))}
          >
            {(Object.keys(MODES) as Mode[]).map((mode) => (
              <SegmentedControlItem key={mode} value={mode} label={MODES[mode]} />
            ))}
          </SegmentedControl>
          <Usage
            ws={ws}
            subscription={subscription}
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

        <main className="turns">
          {chat &&
            turns.map((turn, i) => {
              const last = i === turns.length - 1;
              const together = turn.kind === "collaborate";
              const slots: Slot[] = SLOTS.filter((s) => turn.answers[s]);
              // 비교만 두 열을 쓰고, 나머지는 가운데 한 열로 봅니다.
              const wide = !together && slots.length > 1;
              const going = last && busy;
              return (
                <section
                  key={turn.id}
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
                    </span>
                  </h2>
                  <div className="cards">
                    {(together && going ? STEPS : slots).map((slot) => (
                      <AnswerCard
                        key={slot}
                        slot={slot}
                        step={together ? STEPS.indexOf(slot) + 1 : undefined}
                        answer={turn.answers[slot]}
                        onRetry={
                          last && !busy ? () => retry(chat.id, turn.id, slot) : undefined
                        }
                        onForward={
                          !together && slot !== "merged" && !busy
                            ? () => forward(turn, slot)
                            : undefined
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
