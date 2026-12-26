// 내 컴퓨터에서 all ai를 켭니다. API 키를 묻고, 서버를 켠 뒤 브라우저를 엽니다.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = fileURLToPath(new URL("..", import.meta.url));
const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));
// 대화는 주소별로 저장되므로 포트를 바꾸면 이전 대화가 보이지 않습니다.
const PORT = 3210;
const url = `http://localhost:${PORT}`;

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
  await askKeys();
  console.log("all ai를 켜는 중입니다. 쓰는 동안 이 창을 닫지 마세요.\n");
  const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
  const server = spawn(
    process.execPath,
    [next, "dev", "--hostname", "localhost", "--port", String(PORT)],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ALL_AI_LOCAL: "1", NEXT_TELEMETRY_DISABLED: "1" },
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
