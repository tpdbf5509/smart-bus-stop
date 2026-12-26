"use client";

import { Button } from "@astryxdesign/core/Button";
import { ArrowRightLeft, Copy, RotateCcw } from "lucide-react";
import { memo, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { writerOf, type Answer, type Slot } from "@/lib/chat";
import {
  isKnownModel,
  modelLabel,
  otherProvider,
  PROVIDER_NAME,
  PROVIDERS,
} from "@/lib/models";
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

const STEP_TITLE: Record<Slot, string> = {
  chatgpt: "초안",
  claude: "검토",
  merged: "최종안",
};

export function AnswerCard({
  slot,
  step,
  answer,
  onRetry,
  onForward,
}: {
  slot: Slot;
  /** 협업에서 몇 번째 단계인지 나타냅니다. */
  step?: number;
  /** 없으면 아직 차례가 오지 않은 단계입니다. */
  answer?: Answer;
  /** 마지막 질문의 답에만 있습니다. */
  onRetry?: () => void;
  onForward?: () => void;
}) {
  const [copied, setCopied] = useState("복사");
  const writer = PROVIDERS.find((p) => answer && isKnownModel(p, answer.model)) ?? writerOf(slot);
  const name = PROVIDER_NAME[writer];
  const title = step ? STEP_TITLE[slot] : slot === "merged" ? "함께 정리한 답" : name;

  if (!answer) {
    return (
      <article className="card waiting" aria-label={title}>
        <h3>
          {step}. {title}
        </h3>
        <span className="model">{name} 차례를 기다립니다</span>
      </article>
    );
  }
  const streaming = answer.status === "streaming";

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("복사했습니다");
    } catch {
      setCopied("복사하지 못했습니다");
    }
    setTimeout(() => setCopied("복사"), 1500);
  }

  return (
    <article
      className={slot === "merged" ? "card merged" : `card ${writer}`}
      aria-label={title === name ? name : `${name} ${title}`}
      aria-busy={streaming}
    >
      <div className="card-head">
        <ProviderIcon provider={writer} size={22} />
        <h3>
          {step && `${step}. `}
          {title}
        </h3>
        <span className="model">{modelLabel(writer, answer.model)}</span>
      </div>

      <div className="card-body">
        {answer.text && <Text>{answer.text}</Text>}
        {streaming && !answer.text && (
          <p className="note">
            {step && slot === "claude" ? "초안을 검토하는 중입니다" : "생각하는 중입니다"}
          </p>
        )}
        {answer.note && (
          <p className={answer.status === "error" ? "note error" : "note"} role="status">
            {answer.note}
          </p>
        )}
      </div>

      {!streaming && (
        <div className="card-actions">
          {answer.text && (
            <Button label={copied} icon={<Copy size={16} aria-hidden />} onClick={() => copy(answer.text)} />
          )}
          {answer.text && slot !== "merged" && onForward && (
            <Button
              label={`${PROVIDER_NAME[otherProvider(slot)]}에게 보내기`}
              icon={<ArrowRightLeft size={16} aria-hidden />}
              onClick={onForward}
            />
          )}
          {onRetry && (
            <Button
              label="다시 받기"
              icon={<RotateCcw size={16} aria-hidden />}
              onClick={onRetry}
            />
          )}
        </div>
      )}
    </article>
  );
}
