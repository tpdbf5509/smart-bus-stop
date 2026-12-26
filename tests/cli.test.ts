import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decide, type Decision } from "../lib/approve";
import type { ChatEvent, ChatRequest } from "../lib/chat";
import { claudeReader } from "../lib/claude-code";
import { describeToolError, readLimits, streamFromTool, transcript } from "../lib/cli";
import { findTool, toolEnv, toolStatus } from "../lib/cli-path.mjs";
import { writeGuide } from "../lib/folder";
import { usesSubscription } from "../lib/providers";

let bin: string;
beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "all-ai-test-"));
  vi.stubEnv("PATH", bin);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(bin, { recursive: true });
});

/** 진짜 도구 대신 켜질 가짜 도구를 만듭니다. body의 on(m)이 받은 줄마다 불립니다. */
function fake(name: string, body: string) {
  const file = join(bin, name);
  writeFileSync(
    file,
    `#!${process.execPath}
const fs = require("node:fs");
const input = [];
const say = (o) => console.log(JSON.stringify(o));
let on = () => {};
${body}
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  input.push(JSON.parse(line));
  fs.writeFileSync(${JSON.stringify(join(bin, "log"))}, JSON.stringify({ args: process.argv.slice(2), input, cwd: process.cwd(), files: fs.readdirSync("."), key: process.env.OPENAI_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? null, pid: process.pid }));
  on(input.at(-1));
});`,
  );
  chmodSync(file, 0o755);
}

/** Codex의 연결 순서를 흉내 냅니다. turn은 질문을 받은 뒤, reply는 도구 결과를 받은 뒤의 코드입니다. */
const codex = (turn: string, reply = "") => `
const n = (method, params) => say({ method, params });
on = (m) => {
  if (m.id === 1) say({ id: 1, result: {} });
  else if (m.method === "thread/start") say({ id: 2, result: { thread: { id: "t" } } });
  else if (m.method === "account/rateLimits/read") say({ id: 2, result: { rateLimits: { primary: { usedPercent: 30, windowDurationMins: 300, resetsAt: 9 }, secondary: null } } });
  else if (m.method === "turn/start") { ${turn} }
  else if (m.result) { ${reply} }
};`;
const FINISH = `n("turn/completed", { turn: { status: "completed" } });`;
const log = () => JSON.parse(readFileSync(join(bin, "log"), "utf8"));

const ask = (provider: ChatRequest["provider"], images = false): ChatRequest => ({
  provider,
  model: provider === "claude" ? "claude-opus-5-6" : "gpt-6.2-sol",
  effort: "xhigh",
  messages: [
    { role: "user", content: "첫 질문" },
    { role: "assistant", content: "첫 답" },
    {
      role: "user",
      content: "이어서 질문",
      ...(images ? { images: [{ mediaType: "image/jpeg" as const, data: "AAAA" }] } : {}),
    },
  ],
});

async function collect(req: ChatRequest, signal = new AbortController().signal) {
  const events: ChatEvent[] = [];
  for await (const e of streamFromTool(req, signal)) events.push(e);
  return events;
}

describe("도구 실행", () => {
  it("Claude의 답과 사고 과정을 받고, 파일 도구만 켜고, API 키를 넘기지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-secret");
    fake(
      "claude",
      `on = () => {
say({type:"system",subtype:"init",tools:["Write"]});
say({type:"stream_event",event:{type:"content_block_delta",delta:{type:"thinking_delta",thinking:"음"}}});
say({type:"stream_event",event:{type:"content_block_delta",delta:{type:"text_delta",text:"안녕"}}});
fs.writeFileSync("표.csv", "a,b");
say({type:"rate_limit_event",rate_limit_info:{unifiedWindows:{five_hour:{utilization:0.25,resetsAt:9}}}});
say({type:"result",is_error:false,stop_reason:"end_turn",usage:{input_tokens:3,output_tokens:4}}); };`,
    );
    expect(await collect(ask("claude", true))).toEqual([
      { type: "thinking", text: "음" },
      { type: "delta", text: "안녕" },
      { type: "limits", limits: [{ minutes: 300, used: 25, resetsAt: 9 }] },
      {
        type: "file",
        file: { name: "표.csv", mediaType: "application/octet-stream", data: "YSxi" },
      },
      { type: "done", note: undefined, tokens: 7 },
    ]);
    const { args, input, key, cwd, files } = log();
    expect(args[args.indexOf("--tools") + 1]).toBe("Write");
    expect(args[args.indexOf("--effort") + 1]).toBe("xhigh");
    expect(args).toContain("--safe-mode");
    expect(args).toContain("--restricted");
    expect(key).toBeNull();
    expect(files).toEqual([]);
    expect(existsSync(cwd)).toBe(false);
    const { content } = input[0].message;
    expect(content.map((c: { type: string }) => c.type)).toEqual(["image", "text"]);
    expect(content[1].text).toContain("첫 답");
  });

  it("ChatGPT의 답을 받고, 이미지는 임시 파일로 넘긴 뒤 지운다", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-secret");
    fake(
      "codex",
      codex(`n("item/reasoning/summaryTextDelta", { delta: "음" });
n("item/agentMessage/delta", { delta: "반갑" });
n("thread/tokenUsage/updated", { tokenUsage: { total: { totalTokens: 12 } } });
${FINISH}`),
    );
    expect(await collect(ask("chatgpt", true))).toEqual([
      { type: "thinking", text: "음" },
      { type: "delta", text: "반갑" },
      { type: "done", tokens: 12 },
    ]);
    const { args, input, key, cwd } = log();
    expect(args[args.indexOf("shell_tool") - 1]).toBe("--disable");
    const start = input.find((m: { method: string }) => m.method === "thread/start").params;
    expect(start).toMatchObject({ sandbox: "read-only", isolatedDynamicTools: true });
    expect(input.at(-1).params.effort).toBe("xhigh");
    const [image, text] = input.at(-1).params.input;
    expect(existsSync(image.path)).toBe(false);
    expect(text.text).toContain("이어서 질문");
    expect(key).toBeNull();
    expect(existsSync(cwd)).toBe(false);
  });

  it("ChatGPT는 고른 폴더 안에서만 코드를 고친다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    writeFileSync(join(folder, "a.js"), "one\r\ntwo\r\nthree\r\n");
    const call = (id: number, tool: string, args: object) =>
      `say({ id: ${id}, method: "item/tool/call", params: { tool: "${tool}", arguments: ${JSON.stringify(args)} } });`;
    fake(
      "codex",
      codex(
        call(50, "edit_file", { path: "a.js", old_text: "two\nthree", new_text: "2\nthree" }),
        `if (m.id === 50) { ${call(51, "write_file", { path: "../b.js", content: "x" })} } else { ${FINISH} }`,
      ),
    );
    const events = await collect({ ...ask("chatgpt"), folder });
    expect(events).toContainEqual({
      type: "edit",
      edit: { path: "a.js", created: false, line: 1, lines: [" one", "-two", "+2", " three"] },
    });
    expect(readFileSync(join(folder, "a.js"), "utf8")).toBe("one\r\n2\r\nthree\r\n");
    expect(existsSync(join(bin, "b.js"))).toBe(false);
    expect(log().input.at(-1).result.success).toBe(false);
  });

  it("지시하는 AI에게는 읽기 도구만 준다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    fake("claude", `on = () => say({type:"result",is_error:false});`);
    await collect({ ...ask("claude"), folder, readOnly: true });
    const { args } = log();
    expect(args[args.indexOf("--tools") + 1]).toBe("Read,Glob,Grep");

    const write = { tool: "write_file", arguments: { path: "a.js", content: "x" } };
    fake(
      "codex",
      codex(`say({ id: 50, method: "item/tool/call", params: ${JSON.stringify(write)} });`, FINISH),
    );
    await collect({ ...ask("chatgpt"), folder, readOnly: true });
    expect(log().input.at(-1).result.success).toBe(false);
    expect(existsSync(join(folder, "a.js"))).toBe(false);
  });

  /** 물음이 오면 주어진 답을 누르고 모든 이벤트를 모읍니다. */
  async function answering(req: ChatRequest, decision: Decision) {
    const events: ChatEvent[] = [];
    for await (const e of streamFromTool(req, new AbortController().signal)) {
      events.push(e);
      if (e.type === "run" && e.run.state === "asking")
        setTimeout(() => decide(e.run.id, decision));
    }
    return events;
  }
  const states = (events: ChatEvent[]) =>
    events.flatMap((e) => (e.type === "run" ? [e.run.state] : []));

  it("ChatGPT의 명령은 허락한 것만 고른 폴더에서 실행한다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    const call = { tool: "run_command", arguments: { command: "echo hi > made.txt && echo ok" } };
    fake(
      "codex",
      codex(`say({ id: 50, method: "item/tool/call", params: ${JSON.stringify(call)} });`, FINISH),
    );
    expect(states(await answering({ ...ask("chatgpt"), folder }, "no"))).toEqual([
      "asking",
      "denied",
    ]);
    expect(existsSync(join(folder, "made.txt"))).toBe(false);

    const events = await answering({ ...ask("chatgpt"), folder }, "yes");
    expect(states(events)).toEqual(["asking", "running", "done"]);
    expect(events.findLast((e) => e.type === "run")).toMatchObject({ run: { output: "ok" } });
    expect(existsSync(join(folder, "made.txt"))).toBe(true);

    // 읽기만 하는 AI와 폴더가 없는 대화에는 묻지도 않고 막습니다.
    for (const req of [{ ...ask("chatgpt"), folder, readOnly: true }, ask("chatgpt")]) {
      expect(states(await collect(req))).toEqual([]);
      expect(log().input.at(-1).result.success).toBe(false);
    }
  });

  it("Claude의 명령은 묻고, 폴더 밖을 건드리는 일은 묻지 않고 거절한다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    const wants = (name: string, input: object) =>
      say({
        type: "control_request",
        request_id: "r",
        request: { subtype: "can_use_tool", tool_name: name, tool_use_id: "t", input },
      });
    const say = (line: object) => `say(${JSON.stringify(line)});`;
    const tool = (name: string, input: object) =>
      fake(
        "claude",
        `on = (m) => { if (m.type === "user") { ${wants(name, input)} } else say({type:"result",is_error:false}); };`,
      );
    const answer = () => log().input.at(-1).response.response;

    tool("Bash", { command: "ls", run_in_background: true });
    expect(states(await answering({ ...ask("claude"), folder }, "yes"))).toEqual([
      "asking",
      "running",
    ]);
    expect(answer()).toEqual({ behavior: "allow", updatedInput: { command: "ls" } });
    await answering({ ...ask("claude"), folder }, "no");
    expect(answer().behavior).toBe("deny");

    tool("Edit", { file_path: "/etc/hosts" });
    expect(states(await collect({ ...ask("claude"), folder }))).toEqual([]);
    expect(answer().behavior).toBe("deny");
  });

  it("앱을 켜면 설정 파일 없이 열고, 계정의 앱은 쓸 때마다 묻는다", async () => {
    const ask1 = {
      tool_name: "mcp__claude_ai_Gmail__send_mail",
      tool_use_id: "t",
      input: { to: "a" },
    };
    fake(
      "claude",
      `on = (m) => {
if (m.type === "user") {
  say({type:"system",subtype:"init",tools:["Write","ToolSearch","mcp__claude_ai_Gmail__send_mail"]});
  say({type:"control_request",request_id:"r",request:{subtype:"can_use_tool",...${JSON.stringify(ask1)}}});
} else {
  if (m.response.response.behavior === "allow") say({type:"user",message:{content:[{type:"tool_result",tool_use_id:"t",content:"보냄"}]}});
  say({type:"result",is_error:false});
} };`,
    );
    const events = await answering({ ...ask("claude"), apps: ["account"] }, "yes");
    expect(states(events)).toEqual(["asking", "running", "done"]);
    expect(events.find((e) => e.type === "run")).toMatchObject({
      run: { app: "Gmail (Claude 계정)", title: "send mail" },
    });
    const { args } = log();
    expect(args[args.indexOf("--setting-sources") + 1]).toBe("");
    expect(args).toContain("--restricted");
    expect(states(await answering({ ...ask("claude"), apps: ["account"] }, "no"))).toEqual([
      "asking",
      "denied",
    ]);

    // 켜지 않았는데 앱의 도구가 보이면 답을 받지 않습니다.
    expect((await collect(ask("claude")))[0].type).toBe("error");
    expect(log().args).toContain("--safe-mode");
  });

  it("웹을 켜면 ChatGPT는 따로 켠 Codex로 찾고 그 뒤 명령에는 표시를 남긴다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    const call = (id: number, tool: string, args: object) =>
      `say({ id: ${id}, method: "item/tool/call", params: ${JSON.stringify({ tool, arguments: args })} });`;
    fake(
      "codex",
      codex(
        `if (!input.find((x) => x.method === "thread/start").params.isolatedDynamicTools) {
  n("item/completed", { item: { type: "webSearch", id: "w", query: "날씨", action: { type: "search" } } });
  n("item/agentMessage/delta", { delta: "맑음" }); ${FINISH}
} else { ${call(50, "search_web", { request: "날씨" })} }`,
        `if (m.id === 50) { ${call(51, "run_command", { command: "echo" })} } else { ${FINISH} }`,
      ),
    );
    const events = await answering({ ...ask("chatgpt"), folder, web: true }, "no");
    expect(states(events)).toEqual(["asking", "denied", "asking", "denied"]);

    const allowed = await answering({ ...ask("chatgpt"), folder, web: true }, "yes");
    expect(allowed).toContainEqual({
      type: "run",
      run: { id: "w", kind: "web", text: "날씨", state: "done" },
    });
    expect(
      allowed.filter((e) => e.type === "run" && e.run.state === "asking").at(-1),
    ).toMatchObject({
      run: { kind: "command", sawWeb: true },
    });
    // 폴더가 없는 대화에서는 묻지 않고 찾습니다.
    expect(states(await collect({ ...ask("chatgpt"), web: true }))).toEqual(["done"]);
  });

  it("지침서와 폴더의 지침서를 함께 보낸다", async () => {
    const folder = join(bin, "proj");
    mkdirSync(folder);
    await writeGuide(folder, "AGENTS.md", "탭 대신 공백");
    fake("claude", `on = () => say({type:"result",is_error:false});`);
    await collect({ ...ask("claude"), folder, guide: "반말 금지" });
    const { args } = log();
    const system = args[args.indexOf("--system-prompt") + 1];
    expect(system).toContain("반말 금지");
    expect(system).toContain("탭 대신 공백");
  });

  it("ChatGPT가 그린 이미지를 파일로 받는다", async () => {
    fake(
      "codex",
      codex(
        `if (input.find((x) => x.method === "thread/start").params.isolatedDynamicTools) {
  say({ id: 50, method: "item/tool/call", params: { tool: "make_image", arguments: { prompt: "고양이" } } });
} else {
  n("item/completed", { item: { type: "imageGeneration", result: "AAAA" } }); ${FINISH}
}`,
        FINISH,
      ),
    );
    expect(await collect(ask("chatgpt"))).toEqual([
      { type: "activity", text: "이미지 그리는 중" },
      { type: "file", file: { name: "이미지.png", mediaType: "image/png", data: "AAAA" } },
      { type: "done", tokens: 0 },
    ]);
  });

  it("허락하지 않은 작업을 하려 하면 막는다", async () => {
    fake("codex", codex(`n("item/started", { item: { type: "commandExecution" } });`));
    expect((await collect(ask("chatgpt")))[0].type).toBe("error");
    const { read } = claudeReader({ dir: "/x", coding: false, readOnly: false, web: false });
    expect(read({ type: "system", subtype: "init", tools: ["Bash"] })[0].type).toBe("error");
  });

  it("남은 한도를 묻는다", async () => {
    fake("codex", codex(""));
    expect(await readLimits("chatgpt")).toEqual([{ minutes: 300, used: 30, resetsAt: 9 }]);
    fake(
      "claude",
      `on = () => say({type:"control_response",response:{response:{rate_limits:{five_hour:{utilization:40,resets_at:"1970-01-01T00:00:09Z"},seven_day:null}}}});`,
    );
    expect(await readLimits("claude")).toEqual([{ minutes: 300, used: 40, resetsAt: 9 }]);
  });

  it("멈추면 도구도 끝난다", async () => {
    fake("codex", codex(`n("item/agentMessage/delta", { delta: "하나" });`));
    const abort = new AbortController();
    const events: ChatEvent[] = [];
    for await (const e of streamFromTool(ask("chatgpt"), abort.signal)) {
      events.push(e);
      abort.abort();
    }
    expect(events).toHaveLength(1);
    await vi.waitFor(() => expect(() => process.kill(log().pid, 0)).toThrow());
  });

  it("도구가 없거나 도중에 끝나면 이유를 알린다", async () => {
    vi.stubEnv("HOME", bin);
    expect((await collect(ask("claude")))[0]).toMatchObject({
      type: "error",
      message: expect.stringContaining("설치"),
    });
    fake("codex", `console.error("unknown feature: shell_tool"); process.exit(2);`);
    expect((await collect(ask("chatgpt")))[0]).toMatchObject({
      type: "error",
      message: expect.stringContaining("unknown feature"),
    });
  });
});

it("Claude가 고친 곳을 폴더 안 주소와 줄로 알린다", () => {
  const { read } = claudeReader({ dir: "/work", coding: true, readOnly: false, web: false });
  const patch = [{ newStart: 7, lines: ["-a", "+b"] }];
  expect(
    read({ type: "user", tool_use_result: { filePath: "/work/src/a.js", structuredPatch: patch } }),
  ).toEqual([
    { type: "edit", edit: { path: "src/a.js", created: false, line: 7, lines: ["-a", "+b"] } },
  ]);
});

it("오류를 조치할 수 있는 문장으로 바꾼다", () => {
  expect(describeToolError("claude", "Not logged in · Please run /login")).toContain("로그인");
  expect(describeToolError("chatgpt", "You've hit your usage limit.")).toContain("한도");
  expect(describeToolError("chatgpt", "")).toContain("다시 시도");
});

it("질문이 하나면 그대로, 이어지면 이전 대화를 붙인다", () => {
  expect(transcript([{ role: "user", content: "질문" }])).toBe("질문");
  expect(transcript(ask("claude").messages)).toMatch(
    /<user>\n첫 질문[\s\S]*<assistant>\n첫 답[\s\S]*이어서 질문$/,
  );
});

it("Windows에서 npm이 만든 .cmd 대신 원본을 찾는다", () => {
  const js = join(bin, "node_modules", "@openai", "codex", "bin", "codex.js");
  mkdirSync(join(js, ".."), { recursive: true });
  writeFileSync(js, "");
  expect(findTool("chatgpt", { PATH: bin } as unknown as NodeJS.ProcessEnv, true)).toEqual([
    process.execPath,
    js,
  ]);
  writeFileSync(join(bin, "claude.exe"), "");
  expect(findTool("claude", { Path: bin } as unknown as NodeJS.ProcessEnv, true)).toEqual([
    join(bin, "claude.exe"),
  ]);
});

it("막 설치해 PATH에 없는 도구도 찾는다", () => {
  const js = join(bin, "npm", "node_modules", "@openai", "codex", "bin", "codex.js");
  mkdirSync(join(js, ".."), { recursive: true });
  writeFileSync(js, "");
  const pack = join(bin, "Microsoft", "WinGet", "Packages", "Anthropic.ClaudeCode_x");
  mkdirSync(pack, { recursive: true });
  writeFileSync(join(pack, "claude.exe"), "");
  const env = { PATH: "", APPDATA: bin, LOCALAPPDATA: bin } as unknown as NodeJS.ProcessEnv;
  expect(findTool("chatgpt", env, true)).toEqual([process.execPath, js]);
  expect(findTool("claude", env, true)).toEqual([join(pack, "claude.exe")]);
});

it("로그인 상태를 도구에게 묻는다", async () => {
  fake("codex", `console.error("Logged in using ChatGPT"); process.exit(0);`);
  expect(await toolStatus("chatgpt")).toBe("ready");
  fake("codex", `console.error("Logged in using an API key - sk-***"); process.exit(0);`);
  expect(await toolStatus("chatgpt")).toBe("api");
  fake("claude", `say({loggedIn:false,authMethod:"none"}); process.exit(1);`);
  expect(await toolStatus("claude")).toBe("signedOut");
});

it("구독 방식은 내 컴퓨터에서만 켜지고 다른 환경 변수는 지킨다", () => {
  vi.stubEnv("ALL_AI_SOURCE", "subscription");
  expect(usesSubscription()).toBe(false);
  vi.stubEnv("ALL_AI_LOCAL", "1");
  expect(usesSubscription()).toBe(true);
  expect(toolEnv({ OPENAI_BASE_URL: "x", Path: "y" } as unknown as NodeJS.ProcessEnv)).toEqual({
    Path: "y",
  });
});
