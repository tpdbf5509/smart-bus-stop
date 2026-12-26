import { describe, expect, it } from "vitest";
import {
  historyFor,
  MAX_TEXT_CHARS,
  checkPrompt,
  leadPrompt,
  workPrompt,
  parseChatRequest,
  questionOf,
  readEvents,
  talkPrompt,
  writerOf,
  type ChatMessage,
  type Turn,
} from "../lib/chat";

const turn = (prompt: string, gpt: string, claude: string, claudeStatus = "done"): Turn =>
  ({
    id: prompt,
    prompt,
    answers: {
      chatgpt: { status: "done", text: gpt, model: "gpt-6.2-sol" },
      claude: { status: claudeStatus, text: claude, model: "claude-opus-5-6" },
    },
  }) as Turn;

const ask = (content: string): ChatMessage => ({ role: "user", content });

describe("historyFor", () => {
  it("각 AI에게 자기 답만 보낸다", () => {
    expect(historyFor([turn("q1", "g1", "c1")], "claude", ask("q2"))).toEqual([
      { role: "user", content: "q1" },
      { role: "assistant", content: "c1" },
      { role: "user", content: "q2" },
    ]);
  });

  it("답을 받지 못한 질문은 뺀다", () => {
    const turns = [turn("q1", "g1", "일부", "error"), turn("q2", "g2", "", "stopped")];
    expect(historyFor(turns, "claude", ask("q3"))).toEqual([{ role: "user", content: "q3" }]);
    expect(historyFor(turns, "chatgpt", ask("q3"))).toHaveLength(5);
  });
});

describe("단계와 첨부", () => {
  it("정리한 답이 있으면 두 AI 모두 그 답을 기억한다", () => {
    const t = turn("q1", "g1", "c1");
    t.answers.merged = { status: "done", text: "m1", model: "claude-opus-5-6" };
    for (const p of ["chatgpt", "claude"] as const) {
      expect(historyFor([t], p, ask("q2"))[1].content).toBe("m1");
    }
  });

  it("협업이 도중에 끝나면 검토가 아니라 초안을 기억한다", () => {
    const t: Turn = { ...turn("q1", "초안", "검토"), kind: "collaborate" };
    expect(historyFor([t], "claude", ask("q2"))[1].content).toBe("초안");
  });

  it("검토를 마치면 Claude의 최종안을, 못 마치면 초안을 기억한다", () => {
    const t: Turn = { ...turn("q1", "초안", "## 최종안"), kind: "check" };
    expect(checkPrompt(t)).toContain("<draft>\n초안\n</draft>");
    expect(historyFor([t], "chatgpt", ask("q2"))[1].content).toBe("## 최종안");
    t.answers.claude!.status = "error";
    expect(historyFor([t], "claude", ask("q2"))[1].content).toBe("초안");
  });

  it("두 AI가 번갈아 말하고, 앞에서 나온 말을 이름과 함께 받는다", () => {
    expect((["talk0", "talk1", "talk12"] as const).map(writerOf)).toEqual(["chatgpt", "claude", "chatgpt"]);
    const t: Turn = { id: "t", prompt: "주제", kind: "talk", answers: {} };
    expect(talkPrompt(t, "chatgpt")).toContain("먼저 말할 차례");
    t.answers.talk0 = { status: "done", text: "나는 찬성", model: "gpt-6.2-sol" };
    expect(talkPrompt(t, "claude")).toContain("ChatGPT: 나는 찬성");
    expect(historyFor([t], "claude", ask("q2"))[1].content).toBe("ChatGPT: 나는 찬성");
  });

  it("지시를 작업하는 AI에게 넘기고, 작업한 답과 고친 파일을 기억한다", () => {
    const t: Turn = { id: "t", prompt: "버그 고쳐", kind: "direct", folder: "/work", answers: {} };
    expect(leadPrompt(t, "claude")).not.toContain("이미지");
    t.answers.lead = { status: "done", text: "a.js를 고치세요", model: "claude-opus-5-6" };
    expect(workPrompt(t)).toContain("<instructions>\na.js를 고치세요");
    expect(historyFor([t], "chatgpt", ask("q2"))[1].content).toBe("a.js를 고치세요");
    const edit = { path: "a.js", created: false, line: 1, lines: ["+x"] };
    t.answers.work = { status: "done", text: "고쳤습니다", model: "gpt-6-luna", edits: [edit, edit] };
    expect(historyFor([t], "claude", ask("q2"))[1].content).toBe("고쳤습니다\n\n[고친 파일: a.js]");
  });

  it("만든 글 파일의 내용도 기억한다", () => {
    const t = turn("q1", "g1", "c1");
    const data = Buffer.from("가,나").toString("base64");
    t.answers.claude!.files = [{ name: "표.csv", mediaType: "application/octet-stream", data }];
    expect(historyFor([t], "claude", ask("q2"))[1].content).toContain("[만든 파일: 표.csv]\n가,나");
  });

  it("글 파일은 질문에 붙이고 이미지는 따로 보낸다", () => {
    const t = turn("q", "", "");
    t.attachments = [
      { kind: "text", name: "a.txt", text: "내용" },
      { kind: "image", name: "b.png", mediaType: "image/jpeg", data: "AAAA" },
    ];
    const q = questionOf(t);
    expect(q.content).toContain("a.txt\n\n내용");
    expect(q.images).toEqual([{ mediaType: "image/jpeg", data: "AAAA" }]);
  });
});

describe("parseChatRequest", () => {
  const ok = {
    provider: "claude",
    model: "claude-opus-5-6",
    effort: "medium",
    messages: [{ role: "user", content: "안녕" }],
  };

  it("올바른 요청을 받는다", () => expect(parseChatRequest(ok).ok).toBe(true));

  it.each([
    null,
    { ...ok, provider: "other" },
    { ...ok, model: "gpt-6.2-sol" },
    { ...ok, effort: "ultra" },
    { ...ok, messages: [] },
    { ...ok, messages: [null] },
    {
      ...ok,
      messages: [{ ...ok.messages[0], images: [{ mediaType: "image/jpeg", data: "<x>" }] }],
    },
    { ...ok, messages: [{ role: "system", content: "x" }] },
    { ...ok, messages: [...ok.messages, { role: "assistant", content: "x" }] },
    { ...ok, messages: [{ role: "user", content: "x".repeat(MAX_TEXT_CHARS + 1) }] },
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
