import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatEvent, ChatRequest } from "../lib/chat";
import { describeToolError, readClaude, readCodex, streamFromTool, transcript } from "../lib/cli";
import { findTool, toolEnv, toolStatus } from "../lib/cli-path.mjs";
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

/** 진짜 도구 대신 켜질 가짜 도구를 만듭니다. 받은 입력을 log에 적습니다. */
function fake(name: string, body: string) {
  const file = join(bin, name);
  writeFileSync(
    file,
    `#!${process.execPath}
const fs = require("node:fs");
const input = process.argv.includes("status") ? "" : fs.readFileSync(0, "utf8");
fs.writeFileSync(${JSON.stringify(join(bin, "log"))}, JSON.stringify({ args: process.argv.slice(2), input, cwd: process.cwd(), files: fs.readdirSync("."), key: process.env.OPENAI_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? null, pid: process.pid }));
const say = (o) => console.log(JSON.stringify(o));
${body}`,
  );
  chmodSync(file, 0o755);
}
const log = () => JSON.parse(readFileSync(join(bin, "log"), "utf8"));

const ask = (provider: ChatRequest["provider"], images = false): ChatRequest => ({
  provider,
  model: provider === "claude" ? "claude-opus-5-6" : "gpt-6.2-sol",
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
  it("Claude의 답을 받고, 도구를 끄고, API 키를 넘기지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-secret");
    fake(
      "claude",
      `say({type:"system",subtype:"init",tools:[]});
say({type:"stream_event",event:{delta:{type:"text_delta",text:"안녕"}}});
say({type:"result",is_error:false,result:"안녕",stop_reason:"end_turn"});`,
    );
    expect(await collect(ask("claude", true))).toEqual([
      { type: "delta", text: "안녕" },
      { type: "done", note: undefined },
    ]);
    const { args, input, key, cwd, files } = log();
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).toContain("--safe-mode");
    expect(key).toBeNull();
    expect(files).toEqual([]);
    expect(existsSync(cwd)).toBe(false);
    const { content } = JSON.parse(input).message;
    expect(content.map((c: { type: string }) => c.type)).toEqual(["image", "text"]);
    expect(content[1].text).toContain("첫 답");
  });

  it("ChatGPT의 답을 받고, 이미지는 임시 파일로 넘긴 뒤 지운다", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-secret");
    fake(
      "codex",
      `say({type:"error",message:"Reconnecting... 2/5"});
say({type:"item.completed",item:{type:"agent_message",text:"반갑습니다"}});
say({type:"turn.completed"});`,
    );
    expect(await collect(ask("chatgpt", true))).toEqual([
      { type: "delta", text: "반갑습니다\n\n" },
      { type: "done" },
    ]);
    const { args, input, key, cwd, files } = log();
    expect(args[args.indexOf("--sandbox") + 1]).toBe("read-only");
    expect(args[args.indexOf("shell_tool") - 1]).toBe("--disable");
    expect(args.at(-1)).toBe("-");
    expect(files).toEqual(["1.jpg"]);
    expect(key).toBeNull();
    expect(existsSync(cwd)).toBe(false);
    expect(input).toContain("이어서 질문");
  });

  it("멈추면 도구도 끝난다", async () => {
    fake("codex", `say({type:"item.completed",item:{type:"agent_message",text:"하나"}}); setInterval(() => {}, 1000);`);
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
    expect((await collect(ask("claude")))[0]).toMatchObject({ type: "error", message: expect.stringContaining("설치") });
    fake("codex", `console.error("unknown feature: shell_tool"); process.exit(2);`);
    expect((await collect(ask("chatgpt")))[0]).toMatchObject({
      type: "error",
      message: expect.stringContaining("unknown feature"),
    });
  });
});

it("답 말고 다른 작업을 하려 하면 막는다", () => {
  expect(readCodex({ type: "item.started", item: { type: "command_execution" } })?.type).toBe("error");
  expect(readClaude({ type: "system", subtype: "init", tools: ["Bash"] })?.type).toBe("error");
});

it("오류를 조치할 수 있는 문장으로 바꾼다", () => {
  expect(describeToolError("claude", "Not logged in · Please run /login")).toContain("로그인");
  expect(describeToolError("chatgpt", "You've hit your usage limit.")).toContain("한도");
  expect(describeToolError("chatgpt", "")).toContain("다시 시도");
});

it("질문이 하나면 그대로, 이어지면 이전 대화를 붙인다", () => {
  expect(transcript([{ role: "user", content: "질문" }])).toBe("질문");
  expect(transcript(ask("claude").messages)).toMatch(/<user>\n첫 질문[\s\S]*<assistant>\n첫 답[\s\S]*이어서 질문$/);
});

it("Windows에서 npm이 만든 .cmd 대신 원본을 찾는다", () => {
  const js = join(bin, "node_modules", "@openai", "codex", "bin", "codex.js");
  mkdirSync(join(js, ".."), { recursive: true });
  writeFileSync(js, "");
  expect(findTool("chatgpt", { PATH: bin } as unknown as NodeJS.ProcessEnv, true)).toEqual([process.execPath, js]);
  writeFileSync(join(bin, "claude.exe"), "");
  expect(findTool("claude", { Path: bin } as unknown as NodeJS.ProcessEnv, true)).toEqual([join(bin, "claude.exe")]);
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
  fake("codex", `console.error("Logged in using ChatGPT");`);
  expect(await toolStatus("chatgpt")).toBe("ready");
  fake("codex", `console.error("Logged in using an API key - sk-***");`);
  expect(await toolStatus("chatgpt")).toBe("api");
  fake("claude", `say({loggedIn:false,authMethod:"none"}); process.exit(1);`);
  expect(await toolStatus("claude")).toBe("signedOut");
});

it("구독 방식은 내 컴퓨터에서만 켜지고 다른 환경 변수는 지킨다", () => {
  vi.stubEnv("ALL_AI_SOURCE", "subscription");
  expect(usesSubscription()).toBe(false);
  vi.stubEnv("ALL_AI_LOCAL", "1");
  expect(usesSubscription()).toBe(true);
  expect(toolEnv({ OPENAI_BASE_URL: "x", Path: "y" } as unknown as NodeJS.ProcessEnv)).toEqual({ Path: "y" });
});
