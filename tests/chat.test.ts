import { describe, expect, it } from "vitest";
import { historyFor, MAX_TOTAL_CHARS, parseChatRequest, readEvents, type Turn } from "../lib/chat";

const turn = (prompt: string, gpt: string, claude: string, claudeStatus = "done"): Turn =>
  ({
    id: prompt,
    prompt,
    answers: {
      chatgpt: { status: "done", text: gpt, model: "gpt-6.2-sol" },
      claude: { status: claudeStatus, text: claude, model: "claude-opus-5-6" },
    },
  }) as Turn;

describe("historyFor", () => {
  it("각 AI에게 자기 답만 보낸다", () => {
    expect(historyFor([turn("q1", "g1", "c1")], "claude", "q2")).toEqual([
      { role: "user", content: "q1" },
      { role: "assistant", content: "c1" },
      { role: "user", content: "q2" },
    ]);
  });

  it("답을 받지 못한 질문은 뺀다", () => {
    const turns = [turn("q1", "g1", "일부", "error"), turn("q2", "g2", "", "stopped")];
    expect(historyFor(turns, "claude", "q3")).toEqual([{ role: "user", content: "q3" }]);
    expect(historyFor(turns, "chatgpt", "q3")).toHaveLength(5);
  });
});

describe("parseChatRequest", () => {
  const ok = {
    provider: "claude",
    model: "claude-opus-5-6",
    messages: [{ role: "user", content: "안녕" }],
  };

  it("올바른 요청을 받는다", () => expect(parseChatRequest(ok).ok).toBe(true));

  it.each([
    null,
    { ...ok, provider: "other" },
    { ...ok, model: "gpt-6.2-sol" },
    { ...ok, messages: [] },
    { ...ok, messages: [null] },
    { ...ok, messages: [{ role: "system", content: "x" }] },
    { ...ok, messages: [...ok.messages, { role: "assistant", content: "x" }] },
    { ...ok, messages: [{ role: "user", content: "x".repeat(MAX_TOTAL_CHARS + 1) }] },
  ])("잘못된 요청을 거절한다 %#", (body) => expect(parseChatRequest(body).ok).toBe(false));
});

describe("readEvents", () => {
  it("한글이 조각 사이에서 잘려도 그대로 읽는다", async () => {
    const bytes = new TextEncoder().encode('{"type":"delta","text":"안녕"}\n{"type":"done"}\n');
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const b of bytes) c.enqueue(new Uint8Array([b]));
        c.close();
      },
    });
    const events = [];
    for await (const e of readEvents(stream)) events.push(e);
    expect(events).toEqual([{ type: "delta", text: "안녕" }, { type: "done" }]);
  });
});
