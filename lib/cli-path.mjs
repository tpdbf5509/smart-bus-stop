// 공식 Claude Code와 Codex를 찾고 로그인 여부를 묻습니다. 앱과 scripts/local.mjs가 함께 씁니다.
// 로그인 정보가 담긴 파일은 읽지 않습니다. 상태는 각 도구의 명령으로만 확인합니다.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

/** @typedef {"chatgpt" | "claude"} Provider */

export const TOOLS = {
  chatgpt: {
    name: "Codex",
    bin: "codex",
    npm: ["@openai", "codex", "bin", "codex.js"],
    status: ["login", "status"],
    login: ["login"],
    install: "npm install -g @openai/codex",
  },
  claude: {
    name: "Claude Code",
    bin: "claude",
    npm: ["@anthropic-ai", "claude-code", "bin", "claude.exe"],
    status: ["auth", "status"],
    login: ["auth", "login"],
    // npm 12는 Claude Code의 설치 스크립트를 건너뛰므로 Windows에서는 winget을 씁니다.
    install:
      process.platform === "win32"
        ? "winget install Anthropic.ClaudeCode"
        : "npm install -g @anthropic-ai/claude-code",
  },
};

/**
 * 실행할 명령을 찾습니다. 없으면 null입니다.
 * Windows에서 npm이 만드는 .cmd 파일은 셸 없이 켤 수 없어 그 안의 원본을 찾습니다.
 * @param {Provider} provider
 * @returns {string[] | null}
 */
export function findTool(provider, env = process.env, platform = process.platform) {
  const { bin, npm } = TOOLS[provider];
  const dirs = (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean);
  // 공식 설치 프로그램은 이 폴더를 쓰는데 PATH에 없을 수 있습니다.
  dirs.push(join(/* turbopackIgnore: true */ homedir(), ".local", "bin"));
  for (const dir of dirs) {
    if (platform !== "win32") {
      if (existsSync(join(/* turbopackIgnore: true */ dir, bin))) return [join(/* turbopackIgnore: true */ dir, bin)];
      continue;
    }
    if (existsSync(join(/* turbopackIgnore: true */ dir, `${bin}.exe`))) return [join(/* turbopackIgnore: true */ dir, `${bin}.exe`)];
    const original = join(/* turbopackIgnore: true */ dir, "node_modules", ...npm);
    if (existsSync(join(/* turbopackIgnore: true */ dir, `${bin}.cmd`)) && existsSync(original)) {
      return original.endsWith(".js") ? [process.execPath, original] : [original];
    }
  }
  return null;
}

/**
 * API 키가 있으면 두 도구가 구독 대신 키로 요금을 냅니다. 그래서 빼고 넘깁니다.
 * @returns {NodeJS.ProcessEnv}
 */
export function toolEnv(env = process.env) {
  const blocked = /^(ANTHROPIC_|OPENAI_|CODEX_API_KEY$|CODEX_ACCESS_TOKEN$|CLAUDE_CODE_USE_)/i;
  return /** @type {NodeJS.ProcessEnv} */ (
    Object.fromEntries(Object.entries(env).filter(([name]) => !blocked.test(name)))
  );
}

/**
 * api는 구독이 아닌 API 요금으로 로그인한 상태입니다.
 * @param {Provider} provider
 * @returns {Promise<"ready" | "missing" | "signedOut" | "api">}
 */
export function toolStatus(provider) {
  const command = findTool(provider);
  if (!command) return Promise.resolve("missing");
  return new Promise((resolve) => {
    const child = spawn(command[0], [...command.slice(1), ...TOOLS[provider].status], {
      env: toolEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15_000,
      windowsHide: true,
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", () => resolve("missing"));
    child.on("close", (code) => {
      if (code !== 0) return resolve("signedOut");
      const api = /"authMethod":\s*"(api_key|api_key_helper|third_party)"|using an API key/i;
      resolve(api.test(output) ? "api" : "ready");
    });
  });
}
