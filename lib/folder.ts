import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import type { Edit, OutputFile } from "./chat";

const MAX_READ_BYTES = 300_000;
const MAX_LIST = 800;
const MAX_FILES = 10;
const MAX_FILE_BYTES = 8_000_000;
/** 내려받은 부품과 빌드 결과는 목록과 검색에서 뺍니다. */
const SKIP = new Set(["node_modules", ".git", ".next", "dist", "build", "out", ".venv", "__pycache__"]);

/** 코드 수정을 맡길 수 있는 폴더인지 봅니다. 드라이브 전체와 사용자 폴더 전체는 받지 않습니다. */
export async function checkFolder(folder: string): Promise<string | null> {
  if (!isAbsolute(folder)) return "폴더의 전체 주소를 넣어 주세요.";
  const info = await stat(/* turbopackIgnore: true */ folder).catch(() => null);
  if (!info?.isDirectory()) return "폴더를 찾지 못했습니다.";
  const real = realpathSync.native(/* turbopackIgnore: true */ folder);
  const toHome = relative(real, homedir());
  const holdsHome = !toHome.startsWith("..") && !isAbsolute(toHome);
  if (real === parse(real).root || holdsHome) {
    return "범위가 너무 넓습니다. 고칠 코드가 든 폴더를 골라 주세요.";
  }
  return null;
}

/**
 * 폴더 안의 주소만 돌려줍니다. 바로 가기로 밖을 가리켜도 막습니다.
 * native는 Windows에서 ".git."이나 "GIT~1"처럼 돌려 쓴 이름도 진짜 이름으로 바꿉니다.
 */
export function inside(root: string, path: string): string {
  const base = realpathSync.native(/* turbopackIgnore: true */ root);
  const full = resolve(/* turbopackIgnore: true */ base, path);
  let existing = full;
  while (!existsSync(/* turbopackIgnore: true */ existing)) existing = dirname(existing);
  for (const p of [full, realpathSync.native(/* turbopackIgnore: true */ existing)]) {
    const rel = relative(base, p);
    if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw new Error("고른 폴더 밖의 파일은 열 수 없습니다.");
    }
    if (rel.split(sep).some((part) => part.toLowerCase() === ".git")) {
      throw new Error(".git 폴더는 열 수 없습니다.");
    }
  }
  return full;
}

/** 두 글에서 달라진 줄을 앞뒤 두 줄과 함께 뽑습니다. */
export function diffLines(before: string, after: string): Omit<Edit, "path" | "created"> {
  // 파일 끝의 줄바꿈은 빈 줄로 세지 않습니다.
  const split = (text: string) => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
  const a = split(before);
  const b = split(after);
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < a.length - top && end < b.length - top && a.at(-1 - end) === b.at(-1 - end)) end++;
  const from = Math.max(0, top - 2);
  return {
    line: from + 1,
    lines: [
      ...a.slice(from, top).map((l) => ` ${l}`),
      ...a.slice(top, a.length - end).map((l) => `-${l}`),
      ...b.slice(top, b.length - end).map((l) => `+${l}`),
      ...a.slice(a.length - end, a.length - end + 2).map((l) => ` ${l}`),
    ],
  };
}

async function walk(root: string, dir: string): Promise<string[]> {
  const found: string[] = [];
  const queue = [dir];
  while (queue.length && found.length < MAX_LIST) {
    const now = queue.shift()!;
    for (const e of await readdir(/* turbopackIgnore: true */ now, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const full = join(now, e.name);
      if (e.isDirectory()) queue.push(full);
      else if (e.isFile()) found.push(relative(root, full).split(sep).join("/"));
    }
  }
  return found.slice(0, MAX_LIST);
}

async function readText(full: string): Promise<string> {
  const { size } = await stat(/* turbopackIgnore: true */ full);
  if (size > MAX_READ_BYTES) throw new Error("300KB가 넘는 파일은 열지 않습니다.");
  const text = await readFile(/* turbopackIgnore: true */ full, "utf8");
  if (text.includes("\0")) throw new Error("글 파일이 아닙니다.");
  return text;
}

const params = (names: string[]) => ({
  type: "object",
  properties: Object.fromEntries(names.map((n) => [n, { type: "string" }])),
  required: names,
  additionalProperties: false,
});

/** ChatGPT에게 주는 도구입니다. 모두 고른 폴더 안에서만 움직입니다. */
export const FOLDER_TOOLS = [
  { name: "list_files", description: "List files under a folder. Use . for the top.", inputSchema: params(["path"]) },
  { name: "search_text", description: "Find lines that contain a text (case-insensitive) in all files.", inputSchema: params(["text"]) },
  { name: "read_file", description: "Read a text file.", inputSchema: params(["path"]) },
  { name: "edit_file", description: "Replace old_text with new_text. old_text must appear exactly once in the file.", inputSchema: params(["path", "old_text", "new_text"]) },
  { name: "write_file", description: "Create a file, or replace all of its content.", inputSchema: params(["path", "content"]) },
];

export type ToolResult = { output: string; edit?: Edit };

export async function runFolderTool(
  root: string,
  name: string,
  args: Record<string, string>,
): Promise<ToolResult> {
  const base = realpathSync.native(/* turbopackIgnore: true */ root);
  if (name === "search_text") {
    const text = args.text.toLowerCase();
    const hits: string[] = [];
    for (const path of await walk(base, base)) {
      const body = await readText(join(base, path)).catch(() => "");
      body.split(/\r?\n/).forEach((line, i) => {
        if (hits.length < 100 && line.toLowerCase().includes(text)) {
          hits.push(`${path}:${i + 1}: ${line.trim().slice(0, 200)}`);
        }
      });
    }
    return { output: hits.join("\n") || "없습니다." };
  }

  const full = inside(base, args.path);
  const path = relative(base, full).split(sep).join("/");
  if (name === "list_files") return { output: (await walk(base, full)).join("\n") || "비어 있습니다." };
  if (name === "read_file") return { output: await readText(full) };

  let before = "";
  let after = args.content;
  const created = !existsSync(/* turbopackIgnore: true */ full);
  if (!created) before = await readText(full);
  if (name === "edit_file") {
    // Windows에서 만든 파일의 줄 끝을 그대로 지킵니다.
    const same = (t: string) => (before.includes("\r\n") ? t.replace(/\r?\n/g, "\r\n") : t);
    const parts = before.split(same(args.old_text));
    if (!args.old_text || parts.length !== 2) {
      throw new Error(`old_text가 파일에 ${parts.length - 1}번 나옵니다. 한 번만 나오게 넓혀 주세요.`);
    }
    after = parts.join(same(args.new_text));
  }
  await mkdir(/* turbopackIgnore: true */ dirname(full), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ full, after);
  if (!created && before === after) return { output: "이미 같은 내용입니다." };
  return { output: "저장했습니다.", edit: { path, created, ...diffLines(before, after) } };
}

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export const mediaTypeOf = (name: string) =>
  TYPES[name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

/** AI가 임시 폴더에 만든 파일을 모읍니다. */
export async function collectFiles(dir: string): Promise<OutputFile[]> {
  const files: OutputFile[] = [];
  for (const path of (await walk(dir, dir)).slice(0, MAX_FILES)) {
    const full = join(dir, path);
    if ((await stat(/* turbopackIgnore: true */ full)).size > MAX_FILE_BYTES) continue;
    const data = (await readFile(/* turbopackIgnore: true */ full)).toString("base64");
    files.push({ name: path.split("/").pop()!, mediaType: mediaTypeOf(path), data });
  }
  return files;
}

export const GUIDE_FILES = ["CLAUDE.md", "AGENTS.md"];

/** 폴더의 지침서입니다. 없으면 빈 글입니다. */
export async function readGuides(folder: string): Promise<Record<string, string>> {
  const read = async (name: string) => {
    try {
      return await readText(inside(folder, name));
    } catch {
      return "";
    }
  };
  return Object.fromEntries(
    await Promise.all(GUIDE_FILES.map(async (name) => [name, await read(name)])),
  );
}

export const writeGuide = (folder: string, name: string, text: string) =>
  writeFile(/* turbopackIgnore: true */ inside(folder, name), text);
