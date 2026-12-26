import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { inside } from "./folder";

/** 할 일을 적어 둔 설명서입니다. id는 "어디에/폴더 이름"입니다. */
export type Skill = { id: string; name: string; description: string };

const MAX_SKILL = 60_000;

/** Claude Code와 Codex가 쓰는 자리를 그대로 읽습니다. */
const places = (folder?: string): Record<string, string> => ({
  claude: join(/* turbopackIgnore: true */ homedir(), ".claude", "skills"),
  codex: join(/* turbopackIgnore: true */ homedir(), ".agents", "skills"),
  ...(folder ? { folder: join(/* turbopackIgnore: true */ folder, ".claude", "skills") } : {}),
});

/** 파일 맨 위에 적힌 이름과 설명을 읽습니다. 여러 줄로 쓴 설명도 한 줄로 잇습니다. */
export function headOf(text: string) {
  const head = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const pick = (key: string) =>
    (head.match(new RegExp(`^${key}:[ \\t]*((?:.*)(?:\\r?\\n[ \\t]+.*)*)`, "m"))?.[1] ?? "")
      .replace(/^[|>][+-]?\s*/, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2");
  return { name: pick("name"), description: pick("description").slice(0, 1024) };
}

export async function listSkills(folder?: string): Promise<Skill[]> {
  const found = await Promise.all(
    Object.entries(places(folder)).map(async ([place, root]) => {
      const names = await readdir(/* turbopackIgnore: true */ root).catch(() => []);
      return Promise.all(
        names.map(async (dir): Promise<Skill | null> => {
          const text = await readSkill(`${place}/${dir}`, undefined, folder).catch(() => "");
          const { name, description } = headOf(text);
          return description ? { id: `${place}/${dir}`, name: name || dir, description } : null;
        }),
      );
    }),
  );
  return found.flat().filter((skill) => skill !== null);
}

/** 스킬 폴더 안의 글만 읽습니다. */
export async function readSkill(id: string, file = "SKILL.md", folder?: string): Promise<string> {
  const [place, dir, more] = id.split("/");
  const root = places(folder)[place];
  if (!root || !dir || more !== undefined || dir.startsWith(".")) {
    throw new Error("스킬을 찾지 못했습니다.");
  }
  const base = join(/* turbopackIgnore: true */ root, dir);
  const path = inside(base, file);
  if ((await stat(/* turbopackIgnore: true */ path)).size > 1_000_000) {
    throw new Error("파일이 너무 큽니다.");
  }
  const text = (await readFile(/* turbopackIgnore: true */ path, "utf8")).slice(0, MAX_SKILL);
  if (file !== "SKILL.md") return text;
  const others = (
    await readdir(/* turbopackIgnore: true */ base, { recursive: true, withFileTypes: true })
  )
    .filter((entry) => entry.isFile() && entry.name !== "SKILL.md")
    .slice(0, 50)
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(base.length + 1)
        .replaceAll("\\", "/"),
    );
  return others.length ? `${text}\n\n[함께 있는 파일]\n${others.join("\n")}` : text;
}

/** 새 스킬을 Claude Code의 스킬 자리에 만듭니다. Claude Code에서도 쓸 수 있습니다. */
export async function addSkill(name: string, description: string, body: string): Promise<string> {
  const line = (text: string) => text.replace(/\s+/g, " ").trim();
  const dir = line(name)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  if (!dir || !line(description) || !body.trim()) throw new Error("세 칸을 모두 채워 주세요.");
  if (body.length > MAX_SKILL) throw new Error("내용이 너무 깁니다.");
  const base = join(/* turbopackIgnore: true */ places().claude, dir);
  if (existsSync(/* turbopackIgnore: true */ base)) throw new Error("같은 이름의 스킬이 있습니다.");
  await mkdir(/* turbopackIgnore: true */ base, { recursive: true });
  const head = `---\nname: ${JSON.stringify(line(name))}\ndescription: ${JSON.stringify(line(description))}\n---\n\n`;
  await writeFile(/* turbopackIgnore: true */ join(base, "SKILL.md"), head + body.trim() + "\n");
  return `claude/${dir}`;
}
