"use client";

import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { ChartNoAxesColumn, ExternalLink } from "lucide-react";
import { PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { type Limit } from "@/lib/chat";
import { jobsIn, tokensOf, usageNow, type Job, type Workspace } from "@/lib/workspace";
import { Menu } from "./Menu";

/** 남은 한도나 요금을 보여 주는 공식 화면입니다. */
const OFFICIAL: Record<"subscription" | "api", Record<Provider, string>> = {
  subscription: {
    chatgpt: "https://chatgpt.com/settings/usage",
    claude: "https://claude.ai/settings/usage",
  },
  api: {
    chatgpt: "https://platform.openai.com/usage",
    claude: "https://platform.claude.com/usage",
  },
};

const count = new Intl.NumberFormat("ko-KR", { notation: "compact" });

const hour = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric" });

const span = (minutes: number) =>
  minutes % 10_080 === 0
    ? `${minutes / 10_080}주`
    : minutes % 1440 === 0
      ? `${minutes / 1440}일`
      : `${Math.round(minutes / 60)}시간`;

/** 남은 만큼 채워진 막대입니다. */
function LimitBar({ limit }: { limit: Limit }) {
  const reset = (limit.resetsAt ?? Infinity) * 1000;
  // 다시 채워지는 시각이 지났으면 새 한도로 봅니다.
  const left = reset < Date.now() ? 100 : Math.max(0, Math.round(100 - limit.used));
  const soon = reset - Date.now() < 86_400_000;
  return (
    <div>
      <ProgressBar
        label={`${span(limit.minutes)} 한도`}
        value={left}
        max={100}
        hasValueLabel
        formatValueLabel={() => `${left}% 남음`}
      />
      {reset > Date.now() && reset < Infinity && (
        <p className="note">{(soon ? hour : day).format(reset)}에 다시 채워집니다</p>
      )}
    </div>
  );
}

export function Usage({
  ws,
  subscription,
  onOpen,
  onBudget,
}: {
  ws: Workspace;
  subscription: boolean;
  /** 남은 한도를 새로 묻습니다. */
  onOpen: () => void;
  onBudget: (provider: Provider, dollars: number) => void;
}) {
  const { calls, tokens, cost } = usageNow(ws);
  const chat = ws.chats.find((c) => c.id === ws.chatId);
  return (
    <Menu
      className="status"
      label="사용량"
      icon={<ChartNoAxesColumn size={17} aria-hidden />}
      width={300}
      onOpen={onOpen}
    >
      {() => (
        <div className="usage">
          {subscription && (
            <>
              <h3>남은 구독 한도</h3>
              {PROVIDERS.map((p) => (
                <div key={p} className={`used ${p}`}>
                  <b>{PROVIDER_NAME[p]}</b>
                  {ws.limits[p]?.length ? (
                    ws.limits[p].map((limit) => <LimitBar key={limit.minutes} limit={limit} />)
                  ) : (
                    <p className="note">아직 받지 못했습니다. 계속 비어 있으면 아래 공식 화면에서 봐 주세요.</p>
                  )}
                </div>
              ))}
            </>
          )}

          {chat && (
            <>
              <h3>이 대화에서 쓴 토큰</h3>
              <p>{count.format(tokensOf(chat.turns))}</p>
            </>
          )}

          <h3>이 앱에서 이번 달에 쓴 양</h3>
          {PROVIDERS.map((p) => (
            <div key={p} className={`used ${p}`}>
              <p>
                <span>{PROVIDER_NAME[p]}</span>
                <b>{calls[p]}번</b>
              </p>
              <p className="note">토큰 {count.format(tokens[p])}</p>
              {!subscription && (
                <>
                  <ProgressBar
                    label={`추정 요금 $${cost[p].toFixed(2)}`}
                    value={Math.min(cost[p], ws.budget[p])}
                    max={ws.budget[p]}
                    hasValueLabel
                    formatValueLabel={() => `${Math.round((cost[p] / ws.budget[p]) * 100)}%`}
                  />
                  <NumberInput
                    label={`${PROVIDER_NAME[p]} 월 예산(달러)`}
                    min={1}
                    value={ws.budget[p]}
                    onChange={(value) => value > 0 && onBudget(p, value)}
                  />
                </>
              )}
            </div>
          ))}
          <p className="note">
            토큰은 AI가 읽은 글과 쓴 글을 합친 수입니다. 이 브라우저에서 보낸 것만 세고, 멈춘 답은
            빠집니다.
          </p>

          <h3>{subscription ? "공식 한도 화면" : "실제 요금"}</h3>
          {PROVIDERS.map((p) => (
            <a
              key={p}
              className="limit"
              href={OFFICIAL[subscription ? "subscription" : "api"][p]}
              target="_blank"
              rel="noreferrer"
            >
              {PROVIDER_NAME[p]}에서 확인
              <ExternalLink size={14} aria-hidden />
            </a>
          ))}
        </div>
      )}
    </Menu>
  );
}

const DOT = {
  "응답 중": "success",
  "두 AI 대화 중": "success",
  "코드 수정 중": "success",
  "다른 AI 검토 중": "accent",
  "내 확인 필요": "warning",
} as const satisfies Record<Job["state"], string>;

export function Jobs({ ws, onSelect }: { ws: Workspace; onSelect: (chatId: string) => void }) {
  const jobs = jobsIn(ws);
  const waiting = jobs.some((j) => j.state === "내 확인 필요");
  return (
    <Menu
      className="status"
      label={`작업 ${jobs.length}`}
      icon={
        <StatusDot
          variant={waiting ? "warning" : jobs.length ? "success" : "neutral"}
          label={waiting ? "확인할 답이 있습니다" : jobs.length ? "답을 받는 중" : "작업 없음"}
        />
      }
    >
      {(close) =>
        jobs.length === 0 ? (
          <p className="hint">진행 중인 작업이 없습니다</p>
        ) : (
          <List>
            {jobs.map(({ chat, state }) => (
              <ListItem
                key={chat.id}
                label={<span className="clip">{chat.title || "제목 없음"}</span>}
                description={state}
                startContent={<StatusDot variant={DOT[state]} label={state} />}
                onClick={() => {
                  onSelect(chat.id);
                  close();
                }}
              />
            ))}
          </List>
        )
      }
    </Menu>
  );
}
