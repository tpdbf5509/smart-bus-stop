"use client";

import { Box, Check, ExternalLink, MessageSquare, Plus, Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import { thisMonth, type Workspace } from "@/lib/workspace";
import { Menu } from "./Menu";
import { runningIn } from "./useChats";

/** 구독의 남은 한도를 보여 주는 공식 화면입니다. */
const LIMITS: Record<Provider, string> = {
  chatgpt: "https://chatgpt.com/settings/usage",
  claude: "https://claude.ai/settings/usage",
};

const THEMES: Record<Theme, string> = { dark: "어두운 화면", light: "밝은 화면" };

export function Sidebar({
  ws,
  subscription,
  open,
  onClose,
  onSelectProject,
  onAddProject,
  onRemoveProject,
  onSelectChat,
  onRemoveChat,
  onNewChat,
  onBudget,
}: {
  ws: Workspace;
  /** 구독으로 쓰면 요금 대신 각 서비스의 한도 화면을 안내합니다. */
  subscription: boolean;
  /** 좁은 화면에서만 씁니다. */
  open: boolean;
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onAddProject: (name: string) => void;
  onRemoveProject: (id: string) => void;
  onSelectChat: (id: string) => void;
  onRemoveChat: (id: string) => void;
  onNewChat: () => void;
  onBudget: (provider: Provider, dollars: number) => void;
}) {
  const [theme, setTheme] = useState(currentTheme);
  const project = ws.projects.find((p) => p.id === ws.projectId);
  const chats = ws.chats
    .filter((c) => c.projectId === ws.projectId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const running = ws.chats.filter((c) => runningIn(c.turns) > 0);
  const runningCount = running.reduce((n, c) => n + runningIn(c.turns), 0);

  return (
    <>
      {open && <div className="shade" onClick={onClose} />}
      <aside className={open ? "sidebar open" : "sidebar"}>
        <p className="brand">
          <img src="/icon-192.png" alt="" width={26} height={26} />
          all ai
        </p>

        <Menu
          className="wide"
          label={
            <>
              <Box size={18} className="accent" aria-hidden />
              <span className="clip">{project?.name}</span>
            </>
          }
        >
          {(close) => (
            <>
              {ws.projects.map((p) => (
                <Row
                  key={p.id}
                  label={p.name}
                  current={p.id === ws.projectId}
                  onSelect={() => {
                    onSelectProject(p.id);
                    close();
                  }}
                  onRemove={ws.projects.length > 1 ? () => onRemoveProject(p.id) : undefined}
                />
              ))}
              <AddProject
                onAdd={(name) => {
                  onAddProject(name);
                  close();
                }}
              />
            </>
          )}
        </Menu>

        <button type="button" className="btn primary wide" onClick={onNewChat}>
          <Plus size={18} aria-hidden />새 대화
        </button>

        <nav aria-label="최근 대화">
          <p className="hint">최근 대화</p>
          {chats.map((c) => (
            <Row
              key={c.id}
              label={c.title || "제목 없음"}
              icon
              current={c.id === ws.chatId}
              onSelect={() => onSelectChat(c.id)}
              onRemove={() => onRemoveChat(c.id)}
            />
          ))}
          {chats.length === 0 && <p className="hint">아직 대화가 없습니다</p>}
        </nav>

        <div className="usage">
          <p>{subscription ? "구독 한도 확인" : "이번 달 사용량"}</p>
          {PROVIDERS.map((p) => {
            if (subscription) {
              return (
                <a key={p} className="limit" href={LIMITS[p]} target="_blank" rel="noreferrer">
                  {PROVIDER_NAME[p]}
                  <ExternalLink size={14} aria-hidden />
                </a>
              );
            }
            const percent = Math.round((costOf(ws, p) / ws.budget[p]) * 100);
            return (
              <div key={p} className="meter">
                <span className="who">{PROVIDER_NAME[p]}</span>
                <span className="track">
                  <span className={`fill ${p}`} style={{ width: `${Math.min(100, percent)}%` }} />
                </span>
                {percent}%
              </div>
            );
          })}
        </div>

        <div className="foot">
          <Menu
            className="plain"
            arrow={false}
            label={
              <>
                <Settings size={18} aria-hidden />
                설정
              </>
            }
          >
            {() => (
              <div className="settings">
                {(Object.keys(THEMES) as Theme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="item"
                    aria-current={t === theme}
                    onClick={() => {
                      applyTheme(t);
                      setTheme(t);
                    }}
                  >
                    {THEMES[t]}
                    {t === theme && <Check size={16} aria-hidden />}
                  </button>
                ))}
                {!subscription && (
                  <>
                    {PROVIDERS.map((p) => (
                      <label key={p}>
                        {PROVIDER_NAME[p]} 월 예산
                        <span>
                          $
                          <input
                            type="number"
                            min={1}
                            step={1}
                            defaultValue={ws.budget[p]}
                            onChange={(e) => {
                              const value = Number(e.target.value);
                              if (value > 0) onBudget(p, value);
                            }}
                          />
                        </span>
                      </label>
                    ))}
                    <p className="hint">
                      이번 달 추정 요금은 ChatGPT ${costOf(ws, "chatgpt").toFixed(2)}, Claude $
                      {costOf(ws, "claude").toFixed(2)}입니다. 이 브라우저에서 쓴 것만 세고, 중간에 멈춘
                      답은 빠집니다. 예산을 넘어도 막지는 않습니다.
                    </p>
                  </>
                )}
              </div>
            )}
          </Menu>
          <Menu
            className="plain"
            arrow={false}
            label={
              <>
                <span className={runningCount ? "dot on" : "dot"} />
                진행 중 {runningCount}
              </>
            }
          >
            {(close) =>
              running.length === 0 ? (
                <p className="hint">지금 받고 있는 답이 없습니다</p>
              ) : (
                running.map((c) => (
                  <Row
                    key={c.id}
                    label={c.title}
                    onSelect={() => {
                      onSelectChat(c.id);
                      close();
                    }}
                  />
                ))
              )
            }
          </Menu>
        </div>
      </aside>
    </>
  );
}

const costOf = (ws: Workspace, p: Provider) =>
  ws.usage.month === thisMonth() ? ws.usage.cost[p] : 0;

function Row({
  label,
  icon,
  current,
  onSelect,
  onRemove,
}: {
  label: string;
  icon?: boolean;
  current?: boolean;
  onSelect: () => void;
  onRemove?: () => void;
}) {
  // 삭제는 두 번 눌러야 합니다.
  const [asking, setAsking] = useState(false);
  return (
    <div className="row">
      <button type="button" className="item" aria-current={current} onClick={onSelect}>
        {icon && <MessageSquare size={16} aria-hidden />}
        <span className="clip">{label}</span>
        {current && !icon && <Check size={16} aria-hidden />}
      </button>
      {onRemove && (
        <button
          type="button"
          className={asking ? "remove asking" : "remove"}
          aria-label={asking ? undefined : `${label} 삭제`}
          onClick={() => (asking ? onRemove() : setAsking(true))}
          onBlur={() => setAsking(false)}
        >
          {asking ? "삭제할까요?" : <Trash2 size={16} aria-hidden />}
        </button>
      )}
    </div>
  );
}

function AddProject({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="add"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onAdd(name.trim());
      }}
    >
      <input
        aria-label="새 프로젝트 이름"
        placeholder="새 프로젝트 이름"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn" disabled={!name.trim()}>
        추가
      </button>
    </form>
  );
}
