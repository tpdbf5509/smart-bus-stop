"use client";

import { Button } from "@astryxdesign/core/Button";
import { ArrowRightLeft, Copy, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { Decision } from "@/lib/approve";
import { type Answer, type Slot } from "@/lib/chat";
import {
  EFFORT_LABEL,
  isKnownModel,
  modelLabel,
  otherProvider,
  PROVIDER_NAME,
  PROVIDERS,
  type Provider,
} from "@/lib/models";
import { ProviderIcon } from "./ProviderIcon";
import { Edits, Files } from "./Results";
import { Runs } from "./Runs";
import { Text } from "./Text";
import { Thinking, timeText } from "./Thinking";

const count = new Intl.NumberFormat("ko-KR", { notation: "compact" });

export function AnswerCard({
  slot,
  step,
  title,
  answer,
  next,
  onDecide,
  onRetry,
  onForward,
}: {
  slot: Slot;
  /** 검토에서 몇 번째 단계인지 나타냅니다. */
  step?: number;
  /** 없으면 AI 이름을 씁니다. */
  title?: string;
  /** 없으면 아직 차례가 오지 않은 단계입니다. */
  answer?: Answer;
  /** 아직 차례가 오지 않았을 때 답할 AI입니다. */
  next: Provider;
  onDecide: (id: string, answer: Decision) => void;
  /** 마지막 질문의 답에만 있습니다. */
  onRetry?: () => void;
  onForward?: () => void;
}) {
  const [copied, setCopied] = useState("복사");
  const writer = PROVIDERS.find((p) => answer && isKnownModel(p, answer.model)) ?? next;
  const name = PROVIDER_NAME[writer];
  const heading = `${step ? `${step}. ` : ""}${title ?? name}`;

  if (!answer) {
    return (
      <article className="card waiting" aria-label={title}>
        <h3>{heading}</h3>
        <span className="model">{name} 차례를 기다립니다</span>
      </article>
    );
  }
  const { status, text, note, tokens, seconds, files, edits, runs } = answer;
  const streaming = status === "streaming";
  const spent = [
    tokens && `토큰 ${count.format(tokens)}`,
    seconds !== undefined && timeText(seconds),
  ].filter(Boolean);

  async function copy() {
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
      aria-label={title ? `${name} ${title}` : name}
      aria-busy={streaming}
    >
      <div className="card-head">
        <ProviderIcon provider={writer} size={22} />
        <h3>{heading}</h3>
        <span className="model">
          {modelLabel(writer, answer.model)}
          {answer.effort && ` · 노력 ${EFFORT_LABEL[answer.effort]}`}
        </span>
      </div>

      <Thinking answer={answer} />
      {edits && <Edits edits={edits} />}
      {runs && <Runs runs={runs} streaming={streaming} onDecide={onDecide} />}
      <div className="card-body">
        {text && <Text>{text}</Text>}
        {note && (
          <p className={status === "error" ? "note error" : "note"} role="status">
            {note}
          </p>
        )}
      </div>
      {files && <Files files={files} />}

      {!streaming && (
        <div className="card-actions">
          {text && <Button label={copied} icon={<Copy size={16} aria-hidden />} onClick={copy} />}
          {text && onForward && (
            <Button
              label={`${PROVIDER_NAME[otherProvider(writer)]}에게 보내기`}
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
          {spent.length > 0 && <span className="spent">{spent.join(" · ")}</span>}
        </div>
      )}
    </article>
  );
}
