"use client";

import { ArrowRightLeft, Copy, RotateCcw, Sparkles } from "lucide-react";
import { memo, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MERGER, type Answer, type Slot } from "@/lib/chat";
import {
  isKnownModel,
  modelLabel,
  MODELS,
  otherProvider,
  PROVIDER_NAME,
  PROVIDERS,
} from "@/lib/models";
import { Menu } from "./Menu";
import { ProviderIcon } from "./ProviderIcon";

const Text = memo(function Text({ children }: { children: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      // 답 속 이미지는 외부 주소로 요청을 보내므로 불러오지 않습니다.
      disallowedElements={["img"]}
      components={{
        a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      }}
    >
      {children}
    </Markdown>
  );
});

export function AnswerCard({
  slot,
  answer,
  onRetry,
  onForward,
}: {
  slot: Slot;
  answer: Answer;
  /** 마지막 질문의 답에만 있습니다. */
  onRetry?: (model?: string) => void;
  onForward?: () => void;
}) {
  const [copied, setCopied] = useState("복사");
  const streaming = answer.status === "streaming";
  const title = slot === "merged" ? "함께 정리한 답" : PROVIDER_NAME[slot];

  async function copy() {
    try {
      await navigator.clipboard.writeText(answer.text);
      setCopied("복사했습니다");
    } catch {
      setCopied("복사하지 못했습니다");
    }
    setTimeout(() => setCopied("복사"), 1500);
  }

  return (
    <article className={`card ${slot}`} aria-label={title} aria-busy={streaming}>
      <div className="card-head">
        {slot === "merged" ? (
          <Sparkles className="accent" size={24} aria-hidden />
        ) : (
          <ProviderIcon provider={slot} size={28} />
        )}
        <h3>{title}</h3>
        {slot !== "merged" && onRetry && !streaming ? (
          <Menu
            align="right"
            label={modelLabel(slot, answer.model)}
            ariaLabel={`${title} 다른 모델로 다시 받기`}
          >
            {(close) => (
              <>
                <p className="hint">고른 모델로 이 답을 다시 받습니다</p>
                {MODELS[slot].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="item"
                    onClick={() => {
                      close();
                      onRetry(m.id);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </>
            )}
          </Menu>
        ) : (
          <span className="model">
            {modelLabel(
              // 예전에 Claude가 정리한 답도 맞는 이름으로 보여 줍니다.
              PROVIDERS.find((p) => isKnownModel(p, answer.model)) ?? MERGER,
              answer.model,
            )}
          </span>
        )}
      </div>

      <div className="card-body">
        {answer.text && <Text>{answer.text}</Text>}
        {streaming && !answer.text && <p className="note">생각하는 중입니다</p>}
        {answer.note && (
          <p className={answer.status === "error" ? "note error" : "note"} role="status">
            {answer.note}
          </p>
        )}
      </div>

      {!streaming && (
        <div className="card-actions">
          {answer.text && (
            <button type="button" className="btn" onClick={copy}>
              <Copy size={17} aria-hidden />
              {copied}
            </button>
          )}
          {answer.text && slot !== "merged" && onForward && (
            <button type="button" className="btn" onClick={onForward}>
              <ArrowRightLeft size={17} aria-hidden />
              {PROVIDER_NAME[otherProvider(slot)]}에게 보내기
            </button>
          )}
          {onRetry && (slot === "merged" || answer.status !== "done") && (
            <button type="button" className="btn" onClick={() => onRetry()}>
              <RotateCcw size={17} aria-hidden />
              다시 받기
            </button>
          )}
        </div>
      )}
    </article>
  );
}
