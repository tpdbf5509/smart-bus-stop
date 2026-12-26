import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import {
  MAX_GUIDE_CHARS,
  type ChatEvent,
  type ChatMessage,
  type ChatRequest,
  type Limit,
} from "./chat";
import { ACCOUNT, appTools, type AppTool } from "./apps";
import { claudeLimits, runClaude } from "./claude-code";
import { findTool, isWindows, toolEnv, TOOLS } from "./cli-path.mjs";
import { codexLimits, runCodex } from "./codex";
import { checkFolder, collectFiles, readGuides } from "./folder";
import { baseGuide, withGuide } from "./guide";
import { PROVIDER_NAME, type Effort, type Provider } from "./models";

/** 도구가 주고받는 JSON 한 줄입니다. */
export type Line = Record<string, any>;

/** 두 도구에 똑같이 넘기는 일감입니다. */
export type Job = {
  model: string;
  effort: Effort;
  prompt: string;
  images: { path: string; mediaType: string; data: string }[];
  /** 파일을 만들거나 고치는 폴더입니다. 도구는 이 밖을 볼 수 없습니다. */
  dir: string;
  /** 사용자의 폴더에서 코드를 고치는 중인지 나타냅니다. */
  coding: boolean;
  /** 읽기 도구만 줍니다. */
  readOnly: boolean;
  /** 이미지를 그릴 때 쓰는 빈 폴더입니다. */
  temp: string;
  guide?: string;
  web: boolean;
  sawWeb: boolean;
  /** 앱과 스킬의 도구입니다. */
  tools: AppTool[];
  /** Claude 계정에 연결해 둔 앱도 씁니다. */
  account: boolean;
  signal: AbortSignal;
};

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

// 채팅의 임시 폴더 주소는 매번 달라서 넣지 않습니다. 넣으면 AI가 저장해 둔 앞부분을 다시 쓰지 못합니다.
export const instructions = ({ dir, coding, readOnly, web, guide, tools, account }: Job) =>
  withGuide(
    baseGuide({ dir: coding ? dir : undefined, readOnly, web, apps: account || !!tools.length }),
    guide,
  );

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

/** group은 묶어서 켠 프로그램을 모두 끕니다. */
export function kill(child: ChildProcess, group = false) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (isWindows()) {
    // Codex는 안에서 다른 프로그램을 켜므로 함께 끕니다.
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    }).on("error", () => child.kill());
  } else if (group) {
    try {
      process.kill(-child.pid);
    } catch {
      // 이미 끝났습니다.
    }
  } else {
    child.kill();
  }
}

/**
 * 도구를 켜고 JSON을 한 줄씩 읽습니다. 읽기를 그만두면 도구도 끕니다.
 * 도구가 스스로 끝나면 마지막 오류를 돌려줍니다.
 */
export async function* openTool(
  provider: Provider,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  start: (send: (line: Line) => void) => void,
  env: Record<string, string> = {},
): AsyncGenerator<Line, string> {
  const command = findTool(provider);
  if (!command || signal.aborted) return "";
  const child = spawn(command[0], [...command.slice(1), ...args], {
    cwd,
    env: { ...toolEnv(), ...env },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  let errors = "";
  const closed = new Promise<void>((resolve) => {
    child.on("close", () => resolve());
    child.on("error", (error) => {
      errors += error.message;
      resolve();
    });
  });
  child.stderr.on("data", (chunk) => (errors = (errors + chunk).slice(-2000)));
  child.stdin.on("error", () => {});
  const stop = () => kill(child);
  signal.addEventListener("abort", stop);
  try {
    start((line) => child.stdin.write(JSON.stringify(line) + "\n"));
    for await (const text of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
      let line: Line;
      try {
        line = JSON.parse(text);
      } catch {
        continue;
      }
      yield line;
    }
    await closed;
    if (errors && !signal.aborted) console.error(`${TOOLS[provider].name} stopped early`, errors);
    return errors.split("\n").filter(Boolean).at(-1) ?? "";
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}

/** 폴더의 지침서는 각 도구가 원래 읽는 파일을 먼저 쓰고, 없으면 다른 쪽을 씁니다. */
async function folderGuide(folder: string, provider: Provider): Promise<string> {
  const { "CLAUDE.md": claude, "AGENTS.md": agents } = await readGuides(folder);
  return (provider === "claude" ? claude || agents : agents || claude).slice(0, MAX_GUIDE_CHARS);
}

/** 이 컴퓨터에 설치된 공식 도구에 질문을 넘기고 답을 받습니다. */
export async function* streamFromTool(
  req: ChatRequest,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const {
    provider,
    model,
    effort,
    messages,
    folder,
    readOnly = false,
    web = false,
    sawWeb = false,
    apps = [],
  } = req;
  if (!findTool(provider)) {
    const { name, install } = TOOLS[provider];
    yield {
      type: "error",
      message: `${name}가 설치되어 있지 않습니다. 새 명령 프롬프트에서 ${install} 을 실행한 뒤 다시 켜세요.`,
    };
    return;
  }
  const wrong = folder && (await checkFolder(folder));
  if (wrong) {
    yield { type: "error", message: wrong };
    return;
  }

  let tools: AppTool[];
  try {
    tools = await appTools(apps, { folder, readOnly });
  } catch (error) {
    yield { type: "error", message: (error as Error).message };
    return;
  }

  // 내 파일이 보이지 않도록 채팅은 빈 폴더에서 켭니다.
  const temp = await mkdtemp(join(tmpdir(), "all-ai-"));
  try {
    const made = join(/* turbopackIgnore: true */ temp, "files");
    await mkdir(made);
    const images = messages
      .flatMap((m) => m.images ?? [])
      .map((image, i) => ({
        ...image,
        path: join(/* turbopackIgnore: true */ temp, `${i + 1}.${image.mediaType.slice(6)}`),
      }));
    await Promise.all(images.map((i) => writeFile(i.path, i.data, "base64")));
    const job: Job = {
      model,
      effort,
      prompt: transcript(messages),
      images,
      dir: folder ?? made,
      coding: !!folder,
      readOnly,
      temp: made,
      guide: [req.guide, folder && (await folderGuide(folder, provider))]
        .filter(Boolean)
        .join("\n\n"),
      web,
      sawWeb,
      tools,
      account: provider === "claude" && !readOnly && apps.includes(ACCOUNT),
      signal,
    };
    for await (const event of provider === "claude" ? runClaude(job) : runCodex(job)) {
      if (event.type === "done" && !folder) {
        for (const file of await collectFiles(made)) yield { type: "file", file };
      }
      yield event;
      if (event.type === "done" || event.type === "error") return;
    }
  } finally {
    // Windows는 도구가 꺼지기 전에 폴더를 지우지 못하므로 몇 번 더 시도합니다.
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(
      () => {},
    );
  }
}

/** 남은 구독 한도를 공식 도구에게 묻습니다. 질문 횟수는 줄지 않습니다. */
export const readLimits = (provider: Provider): Promise<Limit[]> =>
  (provider === "claude" ? claudeLimits : codexLimits)(AbortSignal.timeout(20_000)).catch(() => []);
