import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { appTools, useAppTool } from "../lib/apps";
import { decide, type Decision } from "../lib/approve";
import type { ChatEvent, Run } from "../lib/chat";
import {
  addConnection,
  parseSecrets,
  readConnections,
  removeConnection,
  splitCommand,
} from "../lib/connections";
import { webGate } from "../lib/gate";
import { addSkill, headOf, listSkills, readSkill } from "../lib/skills";

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "all-ai-home-"));
  vi.stubEnv("HOME", home);
  vi.stubEnv("USERPROFILE", home);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true });
});

const signal = new AbortController().signal;

/** 물음마다 같은 답을 누르며 끝까지 받습니다. */
async function finish<T>(work: AsyncGenerator<ChatEvent, T>, decision: Decision) {
  const runs: Run[] = [];
  for (;;) {
    const { value, done } = await work.next();
    if (done) return { result: value, runs, states: runs.map((r) => r.state) };
    if (value.type !== "run") continue;
    runs.push(value.run);
    if (value.run.state === "asking") setTimeout(() => decide(value.run.id, decision));
  }
}

const SERVER = `require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const result = {
    initialize: () => ({ protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "t", version: "1" } }),
    "tools/list": () => ({ tools: [{ name: "say.hi", inputSchema: { type: "object" } }] }),
    "tools/call": () => ({ content: [{ type: "text", text: params.arguments.who + " " + process.env.KEY + " " + process.env.ANTHROPIC_API_KEY }] }),
  }[method]();
  console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
});`;

it("더한 앱은 물어본 뒤에만 쓰고, 이 앱의 환경 변수는 넘기지 않는다", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-secret");
  const file = join(home, "내 서버.cjs");
  writeFileSync(file, SERVER);
  const { id, tools: count } = await addConnection(
    "시험",
    `"${process.execPath}" "${file}"`,
    "KEY = 값=1",
  );
  expect(count).toBe(1);
  if (process.platform !== "win32") {
    expect(statSync(join(home, ".all-ai", "connections.json")).mode & 0o777).toBe(0o600);
  }

  const tools = await appTools([`mcp:${id}`], { readOnly: false });
  expect(tools[0].name).toBe(`c${id}_say_hi`);
  const gate = webGate({ sawWeb: false, signal });
  const use = (decision: Decision) =>
    finish(useAppTool(tools, tools[0].name, { who: "나" }, gate, signal), decision);
  expect((await use("no")).states).toEqual(["asking", "denied"]);
  const allowed = await use("all");
  expect(allowed.states).toEqual(["asking", "running", "done"]);
  expect(allowed.result.text).toBe("나 값=1 undefined");
  expect((await use("no")).states).toEqual(["running", "done"]);

  // 지시만 하는 AI에게는 주지 않습니다.
  expect(await appTools([`mcp:${id}`], { readOnly: true })).toEqual([]);
  await removeConnection(id);
  expect(await readConnections()).toEqual([]);
});

it("켜지지 않는 앱, 암호화되지 않은 주소, 정해진 이름은 더하지 않는다", async () => {
  await expect(addConnection("없음", "/no/such/tool", "")).rejects.toThrow("연결하지 못했습니다");
  await expect(addConnection("주소", "http://example.com/mcp", "")).rejects.toThrow("https");
  await expect(addConnection("Blender", "x", "")).rejects.toThrow("다른 이름");
  expect(await readConnections()).toEqual([]);
});

it("명령과 열쇠를 나눈다", () => {
  expect(splitCommand('"C:\\Program Files\\a.exe" -y x')).toEqual([
    "C:\\Program Files\\a.exe",
    "-y",
    "x",
  ]);
  expect(parseSecrets("A=1\r\n\r\nX-Key = b=c ")).toEqual({ A: "1", "X-Key": "b=c" });
  expect(() => parseSecrets("그냥 글")).toThrow();
});

it("Blender 코드는 묻고, 밖에서 온 글을 읽은 뒤에는 계속 허용하지 않는다", async () => {
  const tools = await appTools(["blender"], { readOnly: false });
  expect(tools.map((t) => t.name)).toEqual(["blender_look", "blender_run"]);
  expect((await appTools(["blender"], { readOnly: true })).map((t) => t.name)).toEqual([
    "blender_look",
  ]);

  const gate = webGate({ sawWeb: false, signal });
  const work = (decision: Decision) =>
    finish(
      useAppTool(tools, "blender_run", { title: "원뿔", code: "print(1)" }, gate, signal),
      decision,
    );
  const denied = await work("no");
  expect(denied.states).toEqual(["asking", "denied"]);
  expect(denied.runs[0]).toMatchObject({
    app: "Blender",
    title: "원뿔",
    text: "print(1)",
    each: false,
  });
  // Blender가 꺼져 있으면 이유를 알려 줍니다.
  expect(await work("all")).toMatchObject({
    states: ["asking", "running", "failed"],
    result: { ok: false },
  });
  expect((await work("no")).states).toEqual(["running", "failed"]);
  gate.watch({ type: "run", run: { id: "w", kind: "web", text: "x", state: "done" } });
  const again = await work("no");
  expect(again.runs[0]).toMatchObject({ state: "asking", each: true, sawWeb: true });
});

it("스킬을 만들고, 켠 것만 읽게 하고, 폴더 밖은 막는다", async () => {
  const id = await addSkill("표 만들기", "표를\n만들 때", "세 열로 만든다");
  expect(id).toBe("claude/표-만들기");
  expect(await listSkills()).toEqual([{ id, name: "표 만들기", description: "표를 만들 때" }]);
  await expect(addSkill("표 만들기", "a", "b")).rejects.toThrow("같은 이름");
  writeFileSync(join(home, ".claude", "skills", "표-만들기", "예.md"), "예시");
  writeFileSync(join(home, ".claude", "비밀.md"), "비밀");

  expect(await readSkill(id)).toContain("예.md");
  await expect(readSkill(id, "../../비밀.md")).rejects.toThrow();
  await expect(readSkill("claude/..", "비밀.md")).rejects.toThrow();
  expect(await appTools([], { readOnly: false })).toEqual([]);

  const project = join(home, "proj");
  mkdirSync(join(project, ".claude", "skills", "b"), { recursive: true });
  writeFileSync(
    join(project, ".claude", "skills", "b", "SKILL.md"),
    "---\nname: b\ndescription: >\n  두 줄\n  설명\n---\n내용",
  );
  const tools = await appTools(["skill:folder/b"], { folder: project, readOnly: true });
  expect(tools[0].description).toContain("두 줄 설명");
  const gate = webGate({ sawWeb: false, signal });
  const read = (skill: string) =>
    finish(useAppTool(tools, "use_skill", { id: skill }, gate, signal), "no");
  expect((await read("folder/b")).result.text).toContain("내용");
  expect((await read(id)).result.ok).toBe(false);
  expect(readFileSync(join(home, ".claude", "비밀.md"), "utf8")).toBe("비밀");
});

it("스킬의 머리글을 읽는다", () => {
  expect(headOf('---\r\nname: "a"\r\ndescription: b: c\r\n---\r\n')).toEqual({
    name: "a",
    description: "b: c",
  });
  expect(headOf("머리글 없음")).toEqual({ name: "", description: "" });
});
