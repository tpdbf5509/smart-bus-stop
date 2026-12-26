// 내 컴퓨터에서 all ai를 켭니다. 기본은 구독이고, --api를 붙이면 API 키를 씁니다.
// --login을 붙이면 이미 로그인했어도 다시 로그인합니다.
// --dev를 붙이면 고친 코드가 바로 반영됩니다. 이때는 npm install이 먼저 필요합니다.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { findTool, toolEnv, TOOLS, toolStatus } from "../lib/cli-path.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));
// 대화는 주소별로 저장되므로 포트를 바꾸면 이전 대화가 보이지 않습니다.
const PORT = 3210;
const url = `http://localhost:${PORT}`;
const useApi = process.argv.includes("--api");
// 내려받은 묶음에는 바로 켤 수 있는 서버가 들어 있습니다.
const ready = fileURLToPath(new URL("../ready/server.js", import.meta.url));
const useReady = existsSync(ready) && !process.argv.includes("--dev");

const KEYS = [
  ["OPENAI_API_KEY", "OpenAI(ChatGPT)", "https://platform.openai.com/api-keys"],
  ["ANTHROPIC_API_KEY", "Claude", "https://platform.claude.com/settings/keys"],
];

const isOpen = () =>
  new Promise((resolve) => {
    const socket = createConnection({ port: PORT, host: "localhost" });
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });

function openBrowser() {
  const [command, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  spawn(command, args, { stdio: "ignore" }).on("error", () => {});
}

/** 이 창에서 명령을 실행하고 끝날 때까지 기다립니다. */
const runHere = (file, args, options) =>
  new Promise((resolve) => {
    spawn(file, args, { stdio: "inherit", ...options })
      .on("close", resolve)
      .on("error", resolve);
  });

async function agree(question) {
  if (!process.stdin.isTTY) return false;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => {
    prompt.on("close", () => resolve("n"));
    prompt.question(`${question} (Enter = 예, n = 아니요) `, resolve);
  });
  prompt.close();
  return !/^n/i.test(answer.trim());
}

/** 도구 설치와 구독 로그인을 확인합니다. 로그인은 공식 도구가 직접 합니다. */
async function checkSubscriptions() {
  const providers = Object.keys(TOOLS);
  console.log("구독 로그인을 확인하는 중입니다.");
  const states = await Promise.all(providers.map(toolStatus));
  let readyCount = 0;
  for (const [i, provider] of providers.entries()) {
    const { name, install, login } = TOOLS[provider];
    let state = states[i];
    if (state === "missing") {
      console.log(`\n${name}가 설치되어 있지 않습니다. 설치 명령은 ${install} 입니다.`);
      if (await agree("지금 설치할까요?")) {
        // 정해진 명령만 넘깁니다. npm은 Windows에서 셸이 있어야 켜집니다.
        await runHere(install, [], { shell: true });
        state = await toolStatus(provider);
      }
    }
    const again = state === "ready" && process.argv.includes("--login");
    if ((state === "signedOut" || state === "api" || again) && process.stdin.isTTY) {
      console.log(`\n${name} 로그인을 시작합니다. 열리는 브라우저에서 구독 계정으로 로그인하세요.`);
      const [file, ...args] = findTool(provider);
      await runHere(file, [...args, ...login], { env: toolEnv() });
      state = await toolStatus(provider);
    }
    if (state === "ready") {
      readyCount += 1;
      console.log(`${name}: 준비됐습니다.`);
    } else if (state === "missing") {
      console.log(`${name}: 설치가 필요합니다. 새 창에서 이 명령을 실행하세요.\n  ${install}`);
    } else if (state === "api") {
      console.log(
        `${name}: 구독이 아니라 API 요금으로 로그인되어 있습니다. 구독 계정으로 다시 로그인하세요.\n  ${TOOLS[provider].bin} ${login.join(" ")}`,
      );
    } else {
      console.log(`${name}: 아직 로그인되지 않았습니다.`);
    }
  }
  console.log("");
  return readyCount > 0;
}

async function askKeys() {
  let text = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  const saved = parseEnv(text);
  const missing = KEYS.filter(([name]) => !saved[name]);
  if (missing.length === 0) return;

  console.log("\nAPI 키를 붙여 넣고 Enter를 누르세요. 아직 없으면 그냥 Enter를 누르면 됩니다.");
  console.log("키는 이 폴더의 .env.local 파일에만 저장됩니다.\n");
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const lines = prompt[Symbol.asyncIterator]();
  const ask = async (question) => {
    prompt.setPrompt(question);
    prompt.prompt();
    return ((await lines.next()).value ?? "").trim();
  };
  for (const [name, label, page] of missing) {
    console.log(`${label} 키 받는 곳: ${page}`);
    let key = await ask(`${label} 키: `);
    while (key && !/^[\w-]+$/.test(key)) {
      key = await ask("키에 쓸 수 없는 글자가 있습니다. 다시 붙여 넣어 주세요: ");
    }
    console.log("");
    if (!key) continue;
    // 비어 있는 줄이 이미 있으면 지우고 새로 적습니다.
    text = text.replace(new RegExp(`^${name}=.*\\r?\\n?`, "m"), "");
    if (text && !text.endsWith("\n")) text += "\n";
    text += `${name}=${key}\n`;
    writeFileSync(envFile, text, { mode: 0o600 });
  }
  prompt.close();
}

if (await isOpen()) {
  console.log(`이미 켜져 있습니다. ${url} 을 엽니다.`);
  openBrowser();
} else {
  if (useApi) await askKeys();
  else if (!(await checkSubscriptions())) {
    console.log("쓸 수 있는 AI가 없습니다. 위 안내대로 준비한 뒤 다시 실행하세요.");
    process.exit(1);
  }
  console.log("all ai를 켜는 중입니다. 쓰는 동안 이 창을 닫지 마세요.\n");
  const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
  if (!useReady && !existsSync(next)) {
    console.log("npm install을 먼저 실행하세요.");
    process.exit(1);
  }
  const saved = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
  const server = spawn(
    process.execPath,
    useReady ? [ready] : [next, "dev", "--hostname", "localhost", "--port", String(PORT)],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        ...(useApi ? saved : {}),
        ALL_AI_LOCAL: "1",
        ALL_AI_SOURCE: useApi ? "api" : "subscription",
        HOSTNAME: "localhost",
        PORT: String(PORT),
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  let running = true;
  server.on("exit", (code) => {
    running = false;
    process.exitCode = code ?? 0;
  });
  while (running && !(await isOpen())) await new Promise((r) => setTimeout(r, 300));
  if (running) openBrowser();
}
