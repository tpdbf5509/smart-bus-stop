"use client";

import { useState, type KeyboardEvent } from "react";

export function Composer({
  busy,
  onSend,
  onStop,
}: {
  busy: boolean;
  onSend: (prompt: string) => void;
  onStop: () => void;
}) {
  const [value, setValue] = useState("");

  function submit() {
    const prompt = value.trim();
    if (!prompt || busy) return;
    onSend(prompt);
    setValue("");
  }

  function onKeyDown(e: KeyboardEvent) {
    // 한글을 조합하는 중의 Enter는 보내기로 보지 않습니다.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // 휴대폰에서는 Enter로 줄을 바꿉니다.
    if (matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    submit();
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        aria-label="질문"
        placeholder="두 AI에게 함께 묻기"
        rows={1}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {busy ? (
        <button type="button" className="primary" onClick={onStop}>
          멈추기
        </button>
      ) : (
        <button className="primary" disabled={!value.trim()}>
          보내기
        </button>
      )}
    </form>
  );
}
