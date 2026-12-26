import { expect, it } from "vitest";
import { estimateCost } from "../lib/models";
import { sampleWorkspace } from "../lib/sample";
import { addCost, restore, searchChats } from "../lib/workspace";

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
  const ws = { ...sampleWorkspace(), usage: { month: "2026-11", cost: { chatgpt: 3, claude: 4 } } };
  expect(addCost(ws, "claude", 1, "2026-11").usage.cost).toEqual({ chatgpt: 3, claude: 5 });
  expect(addCost(ws, "claude", 1, "2026-12").usage.cost).toEqual({ chatgpt: 0, claude: 1 });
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
