import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { BRIDGE } from "./blender-bridge";
import { isWindows, toolEnv } from "./cli-path.mjs";

/** 앱이 이 컴퓨터에 남기는 설정을 두는 곳입니다. */
export const home = (...path: string[]) =>
  join(/* turbopackIgnore: true */ homedir(), ".all-ai", ...path);

const WORK_MS = 10 * 60_000;

type Reply = { ok: boolean; text: string; image?: string | null };

/** 켜진 Blender에 일을 하나 맡기고 결과를 받습니다. */
export async function askBlender(
  request: { op: "ping" | "look" | "run"; code?: string; title?: string },
  signal = AbortSignal.timeout(WORK_MS),
): Promise<Reply> {
  const closed = new Error(
    "Blender와 연결되어 있지 않습니다. 사용자에게 all ai의 연결 화면에서 Blender 열기를 눌러 달라고 하세요.",
  );
  const state = await readFile(/* turbopackIgnore: true */ home("blender.json"), "utf8").catch(
    () => "",
  );
  if (!state) throw closed;
  const { port, token } = JSON.parse(state);
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port, signal });
    let text = "";
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(JSON.stringify({ ...request, token }) + "\n"));
    socket.on("data", (part) => (text += part));
    socket.on("error", () =>
      reject(signal.aborted ? new Error("Blender의 답을 기다리다 멈췄습니다.") : closed),
    );
    socket.on("close", () => {
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(closed);
      }
    });
  });
}

/** Blender의 버전입니다. 연결되지 않았으면 null입니다. */
export const blenderVersion = () =>
  askBlender({ op: "ping" }, AbortSignal.timeout(2500)).then(
    ({ text }) => text,
    () => null,
  );

/** 설치된 Blender를 찾습니다. 여러 개면 가장 새 버전을 고릅니다. */
export async function findBlender(): Promise<string | null> {
  const saved = await readFile(/* turbopackIgnore: true */ home("blender-path"), "utf8").catch(
    () => "",
  );
  const { ProgramFiles, PATH = "", Path = PATH, "ProgramFiles(x86)": x86 } = process.env;
  const exe = isWindows() ? "blender.exe" : "blender";
  const base = join(/* turbopackIgnore: true */ ProgramFiles ?? "", "Blender Foundation");
  const versions =
    isWindows() && existsSync(base)
      ? readdirSync(base).sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
      : [];
  const places = [
    saved,
    ...versions.map((v) => join(/* turbopackIgnore: true */ base, v, exe)),
    ...[ProgramFiles, x86]
      .filter(Boolean)
      .map((p) =>
        join(/* turbopackIgnore: true */ p!, "Steam", "steamapps", "common", "Blender", exe),
      ),
    ...Path.split(delimiter)
      .filter(Boolean)
      .map((p) => join(/* turbopackIgnore: true */ p, exe)),
  ];
  return places.find((p) => p && existsSync(/* turbopackIgnore: true */ p)) ?? null;
}

/** Blender를 열면서 연결 코드를 함께 넘깁니다. Blender에는 아무것도 설치하지 않습니다. */
export async function openBlender(path?: string): Promise<void> {
  await mkdir(/* turbopackIgnore: true */ home(), { recursive: true, mode: 0o700 });
  if (path) {
    if (!/^blender(\.exe)?$/i.test(path.split(/[\\/]/).pop()!) || !existsSync(path)) {
      throw new Error("blender.exe 파일의 전체 주소를 넣어 주세요.");
    }
    await writeFile(/* turbopackIgnore: true */ home("blender-path"), path);
  }
  const blender = await findBlender();
  if (!blender) throw new Error("Blender를 찾지 못했습니다. blender.exe의 주소를 넣어 주세요.");
  const script = home("blender_bridge.py");
  await writeFile(/* turbopackIgnore: true */ script, BRIDGE);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(/* turbopackIgnore: true */ blender, ["--python", script], {
      env: { ...toolEnv(), ALL_AI_BLENDER_STATE: home("blender.json") },
      detached: true,
      stdio: "ignore",
    });
    child.on("spawn", () => {
      // all ai를 꺼도 Blender는 켜 둡니다.
      child.unref();
      resolve();
    });
    child.on("error", () => reject(new Error("Blender를 열지 못했습니다.")));
  });
}
