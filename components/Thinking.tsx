"use client";

import { Brain } from "lucide-react";
import { useEffect, useState } from "react";
import type { Answer } from "@/lib/chat";
import { Menu } from "./Menu";
import { Text } from "./Text";

export const timeText = (seconds: number) =>
  seconds < 60 ? `${seconds}초` : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;

/** 답을 만드는 동안 1초마다 올라가는 시간입니다. 숫자가 멈추면 앱이 멈춘 것입니다. */
function Elapsed({ from }: { from: number }) {
  const [now, setNow] = useState(from);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [from]);
  return <span aria-hidden>{timeText(Math.max(0, Math.round((now - from) / 1000)))}</span>;
}

/** 지금 하는 일과 사고 과정입니다. 누르면 사고 과정이 창으로 열립니다. */
export function Thinking({ answer }: { answer: Answer }) {
  const { status, text, thinking, activity, startedAt } = answer;
  const streaming = status === "streaming";
  if (!streaming && !thinking) return null;
  return (
    <Menu
      className="thinking-button"
      name="사고 과정"
      label={streaming ? (activity ?? (text ? "답을 쓰는 중" : "생각하는 중")) : "사고 과정 보기"}
      icon={
        streaming ? (
          <span className="dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Brain size={16} aria-hidden />
        )
      }
      after={streaming && startedAt ? <Elapsed from={startedAt} /> : undefined}
      width={420}
    >
      {() => (
        <div className="thinking">
          <h3>사고 과정</h3>
          {/* 새 글이 아래에 붙으면 따라 내려갑니다. */}
          <div className="thinking-text">
            <div>
              <Text>
                {thinking?.trim() ||
                  "아직 공개된 내용이 없습니다. 쉬운 질문은 바로 답하기도 합니다."}
              </Text>
            </div>
          </div>
          <p className="note">AI가 스스로 요약해 공개한 내용입니다. 원문은 제공되지 않습니다.</p>
        </div>
      )}
    </Menu>
  );
}
