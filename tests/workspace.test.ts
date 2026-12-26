import { expect, it } from "vitest";
import { estimateCost } from "../lib/models";
import { sampleWorkspace } from "../lib/sample";
import { addUsage, emptyWorkspace, jobsIn, modelChanges, restore, searchChats, type Workspace } from "../lib/workspace";

it("요금을 추정한다", () => {
  expect(estimateCost("chatgpt", "gpt-6.2-sol", { input: 1e5, output: 1e5 })).toBeCloseTo(1.2);
  // 긴 입력에는 더 비싼 요금을 적용합니다.
  expect(estimateCost("chatgpt", "gpt-6.2-sol", { input: 1e6, output: 0 })).toBeCloseTo(4);
  expect(
    estimateCost("claude", "claude-opus-5-6", {
      input: 0,
      output: 0,
      cacheRead: 1e6,
      cacheWrite: 1e6,
    }),
  ).toBeCloseTo(5.2);
});

it("달이 바뀌면 사용량을 0부터 센다", () => {
  const ws = addUsage(emptyWorkspace(), "claude", { cost: 4, calls: 1, tokens: 10 }, "2026-11");
  const same = addUsage(ws, "claude", { calls: 1 }, "2026-11").usage;
  expect([same.cost.claude, same.calls.claude, same.tokens.claude]).toEqual([4, 2, 10]);
  const next = addUsage(ws, "claude", { calls: 1 }, "2026-12").usage;
  expect([next.cost.claude, next.calls.claude, next.tokens.claude]).toEqual([0, 1, 0]);
});

it("횟수를 세기 전에 저장한 사용량도 연다", () => {
  const old = { ...emptyWorkspace(), usage: { month: "2026-12", cost: { chatgpt: 1, claude: 2 } } };
  const { usage } = restore(old as Workspace);
  expect(usage.cost.claude).toBe(2);
  expect(usage.calls.claude).toBe(0);
});

it("작업 목록에 응답 중, 검토 중, 확인 필요를 나눠 담는다", () => {
  const state = (change: (ws: Workspace) => void) => {
    const ws = sampleWorkspace();
    change(ws);
    return jobsIn(ws)[0]?.state;
  };
  const review = (kind?: "check" | "talk") => (ws: Workspace) => {
    ws.chats[0].turns[0].kind = kind;
    ws.chats[0].turns[0].answers.claude!.status = "streaming";
  };
  expect(state(() => {})).toBeUndefined();
  expect(state(review())).toBe("응답 중");
  expect(state(review("check"))).toBe("다른 AI 검토 중");
  expect(state(review("talk"))).toBe("두 AI 대화 중");
  expect(state((ws) => (ws.chats[0].unseen = true))).toBe("내 확인 필요");
});

it("받다가 닫은 답은 멈춘 답으로 되살린다", () => {
  const ws = sampleWorkspace();
  ws.chats[0].turns[0].answers.claude!.status = "streaming";
  ws.models.claude = "없어진-모델";
  const restored = restore(ws);
  expect(restored.chats[0].turns[0].answers.claude!.status).toBe("stopped");
  expect(restored.models.claude).toBe("claude-opus-5-6");
});

it("답 속의 글도 검색한다", () => {
  const ws = sampleWorkspace();
  expect(searchChats(ws, "대역폭")).toHaveLength(1);
  expect(searchChats(ws, "없는 말")).toHaveLength(0);
});

it("모델이 바뀐 자리와 지금 바꾼 모델을 찾는다", () => {
  const { chats, models } = sampleWorkspace();
  const [first] = chats[0].turns;
  const second = structuredClone(first);
  second.id = "second";
  second.answers.claude!.model = "claude-sonnet-5-6";
  expect(modelChanges([first], models)).toEqual({ at: {}, now: [] });
  const back = { provider: "claude", from: "claude-sonnet-5-6", to: models.claude };
  expect(modelChanges([first, second], models)).toEqual({
    at: { "second:claude": { provider: "claude", from: models.claude, to: "claude-sonnet-5-6" } },
    now: [back],
  });
});

it("예전 협업 방식은 검토로 연다", () => {
  const old = { ...emptyWorkspace(), mode: "collaborate", roles: undefined, limits: undefined };
  expect(restore(old as unknown as Workspace)).toMatchObject({
    mode: "check",
    roles: { lead: "claude-opus-5-6" },
    limits: {},
  });
});
