// 공식 Claude Code와 Codex를 찾고 로그인 여부를 묻습니다. 앱과 scripts/local.mjs가 함께 씁니다.
// 로그인 정보가 담긴 파일은 읽지 않습니다. 상태는 각 도구의 명령으로만 확인합니다.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";

// 빌드가 process.platform과 os.platform()을 묶음을 만든 컴퓨터의 값으로 굳혀
// Windows용 코드를 지웁니다. 그래서 Windows가 늘 넣어 두는 환경 변수로 구분합니다.
export const isWindows = () => process.env.OS === "Windows_NT";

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
    install: isWindows()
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
export function findTool(provider, env = process.env, windows = isWindows()) {
  const { bin, npm } = TOOLS[provider];
  /** @type {(...parts: string[]) => string} */
  const at = (...parts) => join(/* turbopackIgnore: true */ ...parts);
  for (const dir of toolDirs(env, windows)) {
    if (!windows) {
      if (existsSync(at(dir, bin))) return [at(dir, bin)];
      continue;
    }
    if (existsSync(at(dir, `${bin}.exe`))) return [at(dir, `${bin}.exe`)];
    const original = at(dir, "node_modules", ...npm);
    if (existsSync(original)) {
      return original.endsWith(".js") ? [process.execPath, original] : [original];
    }
  }
  return null;
}

/**
 * 찾아볼 폴더입니다. 막 설치한 도구는 지금 창의 PATH에 없을 수 있어 기본 설치 위치도 봅니다.
 * @param {NodeJS.ProcessEnv} env
 * @param {boolean} windows
 */
function toolDirs(env, windows) {
  const dirs = (env.PATH ?? env.Path ?? "")
    .split(delimiter)
    .map((dir) => dir.replace(/^"|"$/g, ""))
    .filter(Boolean);
  dirs.push(join(homedir(), ".local", "bin"));
  if (!windows) return dirs;
  if (env.APPDATA) dirs.push(join(env.APPDATA, "npm"));
  dirs.push(dirname(process.execPath));
  if (env.LOCALAPPDATA) {
    const winget = join(env.LOCALAPPDATA, "Microsoft", "WinGet");
    dirs.push(join(winget, "Links"));
    try {
      const packages = readdirSync(/* turbopackIgnore: true */ join(winget, "Packages"));
      for (const name of packages) {
        if (name.startsWith("Anthropic.ClaudeCode")) dirs.push(join(winget, "Packages", name));
      }
    } catch {
      // winget으로 설치한 프로그램이 없습니다.
    }
  }
  return dirs;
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
