"use client";

import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { ChartNoAxesColumn, ExternalLink } from "lucide-react";
import { PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { jobsIn, usageNow, type Job, type Workspace } from "@/lib/workspace";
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

export function Usage({
  ws,
  subscription,
  onBudget,
}: {
  ws: Workspace;
  subscription: boolean;
  onBudget: (provider: Provider, dollars: number) => void;
}) {
  const { calls, tokens, cost } = usageNow(ws);
  return (
    <Menu className="status" label="사용량" icon={<ChartNoAxesColumn size={17} aria-hidden />}>
      {() => (
        <div className="usage">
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
          <p className="note">이 브라우저에서 보낸 것만 셉니다. 멈춘 답의 토큰은 빠집니다.</p>

          <h3>{subscription ? "남은 구독 한도" : "실제 요금"}</h3>
          <p className="note">각 서비스의 화면에서 확인합니다.</p>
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
