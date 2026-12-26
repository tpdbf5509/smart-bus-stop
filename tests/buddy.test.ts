import { expect, it } from "vitest";
import { busyAnswer, findAnswer, lineOf } from "../lib/buddy";
import type { Answer, Run } from "../lib/chat";
import { emptyWorkspace, type Workspace } from "../lib/workspace";

const answer = (change: Partial<Answer>): Answer => ({
  status: "done",
  text: "답",
  model: "claude-opus-5-6",
  ...change,
});
const run = (state: Run["state"], kind: Run["kind"] = "command"): Run => ({
  id: state,
  kind,
  text: "x",
  state,
});

it.each<[string, Partial<Answer>]>([
  ["생각 중이에요...", { status: "streaming", text: "" }],
  ["작업 중...", { status: "streaming", activity: "파일 읽는 중" }],
  ["답을 쓰고 있어요...", { status: "streaming" }],
  ["확인해 주세요!", { status: "streaming", activity: "x", runs: [run("asking")] }],
  ["다 했어요!", {}],
  ["다 했어요!", { runs: [run("denied")] }],
  ["다 했어요!", { runs: [run("done", "web")] }],
  ["성공이에요!", { runs: [run("done")] }],
  ["성공이에요!", { edits: [{ path: "a", created: false, line: 1, lines: [] }] }],
  ["끝났는데 실패한 게 있어요", { runs: [run("done"), run("failed")] }],
  ["문제가 생겼어요", { status: "error", runs: [run("done")] }],
  ["멈췄어요", { status: "stopped" }],
])("말풍선: %s", (line, change) => expect(lineOf(answer(change))).toBe(line));

it("답을 쓴 AI의 캐릭터만 말한다", () => {
  const ws = emptyWorkspace();
  const turn = {
    id: "t",
    prompt: "",
    kind: "direct",
    answers: { lead: answer({ status: "streaming" }) },
  };
  const busy = {
    ...ws,
    chats: [{ id: "c", projectId: "", title: "", updatedAt: 0, turns: [turn] }],
  } as Workspace;
  expect(busyAnswer(busy, "claude")?.key).toBe("c:t:lead");
  expect(findAnswer(busy, "claude", "c:t:lead")).toBe(turn.answers.lead);
  expect(busyAnswer(busy, "chatgpt")).toBeUndefined();
});
