import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { ChatEvent, ChatMessage, ChatRequest } from "./chat";
import { findTool, isWindows, toolEnv, TOOLS } from "./cli-path.mjs";
import { PROVIDER_NAME, type Provider } from "./models";

const INSTRUCTIONS =
  "당신은 채팅으로 답하는 AI입니다. 파일을 만들거나 명령을 실행하지 말고 글로만 답하세요. 사용자가 쓴 언어로 답하세요.";

/**
 * Codex에서 끄는 기능입니다. 이름이 바뀌면 Codex가 실행을 거부하므로,
 * 업데이트 뒤에 도구가 몰래 켜지는 일은 없습니다.
 */
const CODEX_OFF = [
  "shell_tool",
  "unified_exec",
  "view_image",
  "image_generation",
  "browser_use",
  "computer_use",
  "apps",
  "plugins",
  "hooks",
  "goals",
  "multi_agent",
];

/** Codex가 답 말고 다른 일을 하려 할 때 나오는 항목입니다. 보이면 바로 멈춥니다. */
const CODEX_ACTIONS = ["command_execution", "file_change", "mcp_tool_call", "web_search"];

/** 두 도구는 질문 하나만 받으므로 이전 대화를 글로 이어 붙입니다. */
export function transcript(messages: ChatMessage[]): string {
  const text = (m: ChatMessage) =>
    m.images?.length ? `[이미지 ${m.images.length}장]\n${m.content}` : m.content;
  const question = text(messages[messages.length - 1]);
  if (messages.length === 1) return question;
  const before = messages
    .slice(0, -1)
    .map((m) => `<${m.role}>\n${text(m)}\n</${m.role}>`)
    .join("\n\n");
  return `지금까지의 대화입니다. assistant는 당신의 이전 답입니다. 이미지는 대화에 나온 순서대로 붙였습니다.\n\n${before}\n\n이어지는 질문입니다. 이 질문에만 답하세요.\n\n${question}`;
}

const claudeArgs = (model: string) => [
  "-p",
  ...["--input-format", "stream-json"],
  ...["--output-format", "stream-json", "--verbose", "--include-partial-messages"],
  ...["--model", model],
  ...["--system-prompt", INSTRUCTIONS],
  ...["--tools", ""],
  "--strict-mcp-config",
  "--safe-mode",
  "--disable-slash-commands",
  "--no-session-persistence",
];

const codexArgs = (model: string, images: string[]) => [
  "exec",
  "--json",
  "--ephemeral",
  "--skip-git-repo-check",
  "--ignore-user-config",
  "--ignore-rules",
  "--no-subagents",
  "--no-read-memories",
  ...["--web-search", "disabled"],
  ...CODEX_OFF.flatMap((name) => ["--disable", name]),
  ...images.flatMap((file) => ["--image", file]),
  ...["--sandbox", "read-only"],
  ...["--model", model],
  "-",
];

/** 도구가 낸 오류를 바로 조치할 수 있는 문장으로 바꿉니다. */
export function describeToolError(provider: Provider, detail: string): string {
  const name = PROVIDER_NAME[provider];
  const original = detail.trim().slice(0, 300);
  if (/not logged in|\/login|authenticat|unauthorized|\b401\b|log ?in again/i.test(detail)) {
    const { name: tool, bin, login } = TOOLS[provider];
    return `${tool} 로그인이 필요합니다. 새 명령 프롬프트에서 ${bin} ${login.join(" ")} 을 실행해 로그인한 뒤 다시 받기를 누르세요. (${original})`;
  }
  if (/hit your|usage limit|rate.?limit|limit reached|\b429\b/i.test(detail)) {
    return `${name} 구독 한도에 걸렸습니다. (${original})`;
  }
  return original
    ? `${name}에서 답을 받지 못했습니다. (${original})`
    : `${name}에서 답을 받지 못했습니다. 다시 시도해 주세요.`;
}

/** 두 도구가 보내는 JSON 한 줄입니다. */
type Line = Record<string, any>;

/** 읽고 쓴 토큰을 더합니다. Codex의 input_tokens에는 저장해 둔 몫이 이미 들어 있습니다. */
function tokensIn(usage?: Record<string, number>): number | undefined {
  if (!usage) return undefined;
  const { input_tokens = 0, output_tokens = 0 } = usage;
  const { cache_read_input_tokens = 0, cache_creation_input_tokens = 0 } = usage;
  return input_tokens + output_tokens + cache_read_input_tokens + cache_creation_input_tokens;
}

/** Claude Code가 보낸 한 줄을 읽습니다. */
export function readClaude(line: Line): ChatEvent | null {
  if (line.type === "system" && line.subtype === "init" && line.tools?.length) {
    return { type: "error", message: "Claude Code의 도구가 꺼지지 않아 답을 받지 않았습니다." };
  }
  if (line.type === "stream_event") {
    const { delta } = line.event ?? {};
    return delta?.type === "text_delta" ? { type: "delta", text: delta.text } : null;
  }
  if (line.type !== "result") return null;
  if (line.is_error) {
    const detail = line.result ?? line.errors?.join(" ") ?? "";
    return { type: "error", message: describeToolError("claude", String(detail)) };
  }
  const note =
    line.stop_reason === "max_tokens"
      ? "답이 길어 중간에 끊겼습니다."
      : line.stop_reason === "refusal"
        ? "이 질문에는 답하지 않았습니다."
        : undefined;
  return { type: "done", note, tokens: tokensIn(line.usage) };
}

/** Codex가 보낸 한 줄을 읽습니다. 답은 글자 단위가 아니라 한 번에 옵니다. */
export function readCodex(line: Line): ChatEvent | null {
  if (CODEX_ACTIONS.includes(line.item?.type)) {
    return { type: "error", message: "Codex가 답 대신 다른 작업을 하려고 해서 멈췄습니다." };
  }
  switch (line.type) {
    case "item.completed":
      return line.item?.type === "agent_message"
        ? { type: "delta", text: `${line.item.text}\n\n` }
        : null;
    case "turn.completed":
      return { type: "done", tokens: tokensIn(line.usage) };
    case "turn.failed":
      return {
        type: "error",
        message: describeToolError("chatgpt", String(line.error?.message ?? "")),
      };
    default:
      // error 줄은 다시 연결하는 중에도 나옵니다. 끝난 오류는 turn.failed로 옵니다.
      return null;
  }
}

function kill(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (isWindows()) {
    // Codex는 안에서 다른 프로그램을 켜므로 함께 끕니다.
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    }).on("error", () => child.kill());
  } else {
    child.kill();
  }
}

/** 이 컴퓨터에 설치된 공식 도구에 질문을 넘기고 답을 받습니다. */
export async function* streamFromTool(
  req: ChatRequest,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const { provider, model, messages } = req;
  const command = findTool(provider);
  if (!command) {
    const { name, install } = TOOLS[provider];
    yield { type: "error", message: `${name}가 설치되어 있지 않습니다. 새 명령 프롬프트에서 ${install} 을 실행한 뒤 다시 켜세요.` };
    return;
  }

  const images = messages.flatMap((m) => m.images ?? []);
  const prompt = transcript(messages);
  // 내 파일이 보이지 않도록 빈 폴더에서 켭니다.
  const dir = await mkdtemp(join(tmpdir(), "all-ai-"));
  let child: ChildProcess | undefined;
  const stop = () => child && kill(child);

  try {
    let args: string[];
    let input: string;
    if (provider === "claude") {
      args = claudeArgs(model);
      const content = [
        ...images.map((i) => ({
          type: "image",
          source: { type: "base64", media_type: i.mediaType, data: i.data },
        })),
        { type: "text", text: prompt },
      ];
      input = JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
    } else {
      const files = images.map((_, i) => join(dir, `${i + 1}.jpg`));
      await Promise.all(files.map((f, i) => writeFile(f, images[i].data, "base64")));
      args = codexArgs(model, files);
      input = `${INSTRUCTIONS}\n\n${prompt}`;
    }
    if (signal.aborted) return;

    child = spawn(command[0], [...command.slice(1), ...args], {
      cwd: dir,
      env: toolEnv(),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const closed = new Promise<void>((resolve) => {
      child!.on("close", () => resolve());
      child!.on("error", (error) => {
        errors += error.message;
        resolve();
      });
    });
    let errors = "";
    child.stderr!.on("data", (chunk) => (errors = (errors + chunk).slice(-2000)));
    child.stdin!.on("error", () => {});
    child.stdin!.end(input);
    signal.addEventListener("abort", stop);
    if (signal.aborted) stop();

    const read = provider === "claude" ? readClaude : readCodex;
    for await (const text of createInterface({ input: child.stdout!, crlfDelay: Infinity })) {
      let line: Line;
      try {
        line = JSON.parse(text);
      } catch {
        continue;
      }
      const event = read(line);
      if (!event) continue;
      yield event;
      if (event.type !== "delta") return;
    }
    await closed;
    if (signal.aborted) return;
    console.error(`${TOOLS[provider].name} stopped early`, errors);
    yield { type: "error", message: describeToolError(provider, errors.split("\n").filter(Boolean).at(-1) ?? "") };
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    // Windows는 도구가 꺼지기 전에 폴더를 지우지 못하므로 몇 번 더 시도합니다.
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}
