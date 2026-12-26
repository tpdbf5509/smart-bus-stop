import { spawn } from "node:child_process";
import { kill } from "./cli";
import { isWindows, toolEnv } from "./cli-path.mjs";

const TIME_MS = 120_000;
export const MAX_OUTPUT = 20_000;

/** 사용자가 허락한 명령을 고른 폴더에서 실행합니다. 2분이 지나면 끕니다. */
export function runCommand(
  command: string,
  cwd: string,
  signal: AbortSignal,
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    // chcp 65001은 Windows에서 한글이 깨지지 않게 합니다.
    const child = spawn(isWindows() ? `chcp 65001>nul & ${command}` : command, {
      cwd,
      env: toolEnv(),
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      // 명령이 켠 다른 프로그램까지 한꺼번에 끌 수 있게 묶습니다.
      detached: !isWindows(),
    });
    let output = "";
    let late = false;
    const add = (chunk: string) => (output = (output + chunk).slice(-MAX_OUTPUT));
    child.stdout.setEncoding("utf8").on("data", add);
    child.stderr.setEncoding("utf8").on("data", add);
    const stop = () => kill(child, true);
    const timer = setTimeout(() => {
      late = true;
      stop();
    }, TIME_MS);
    signal.addEventListener("abort", stop);
    const finish = (code: number | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      if (late) add("\n2분이 지나 명령을 껐습니다.");
      else if (code) add(`\n종료 코드 ${code}`);
      resolve({ ok: code === 0 && !late, output: output.trim() || "출력이 없습니다." });
    };
    child.on("error", (error) => {
      add(error.message);
      finish(1);
    });
    child.on("close", finish);
    if (signal.aborted) stop();
  });
}
