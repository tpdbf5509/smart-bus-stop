import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { checkFolder, diffLines, inside, readGuides, runFolderTool, writeGuide } from "../lib/folder";

let top: string;
let root: string;
beforeEach(() => {
  top = realpathSync(mkdtempSync(join(tmpdir(), "all-ai-folder-")));
  root = join(top, "proj");
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(top, "proj-other"));
  writeFileSync(join(root, "src", "a.js"), "let x = 1;\nlet y = 1;\n");
  symlinkSync(top, join(root, "link"));
});
afterEach(() => rmSync(top, { recursive: true }));

it.each(["../secret.txt", "../proj-other/a", "/etc/passwd", "link/secret.txt", "link/new/deep.txt", ".git/config", "src/../.GIT/hooks/x"])(
  "폴더 밖과 .git을 막는다 %s",
  (path) => expect(() => inside(root, path)).toThrow(),
);

it("폴더 안의 새 파일과 점으로 시작하는 이름은 된다", () => {
  expect(inside(root, "src/new/b.js")).toBe(join(root, "src", "new", "b.js"));
  expect(inside(root, "..config")).toBe(join(root, "..config"));
});

it("드라이브 전체와 사용자 폴더 전체는 고를 수 없다", async () => {
  expect(await checkFolder("/")).not.toBeNull();
  expect(await checkFolder(homedir())).not.toBeNull();
  expect(await checkFolder(dirname(homedir()))).not.toBeNull();
  expect(await checkFolder("proj")).not.toBeNull();
  expect(await checkFolder(join(root, "src", "a.js"))).not.toBeNull();
  expect(await checkFolder(root)).toBeNull();
});

it("한 번만 나오는 글만 바꾸고, $ 기호를 그대로 쓴다", async () => {
  const edit = (old_text: string, new_text: string) =>
    runFolderTool(root, "edit_file", { path: "src/a.js", old_text, new_text });
  await expect(edit("= 1", "= 2")).rejects.toThrow("2번");
  await expect(edit("", "x")).rejects.toThrow();
  expect((await edit("y = 1", "y = $&")).edit).toMatchObject({ line: 1, created: false });
  expect((await runFolderTool(root, "read_file", { path: "src/a.js" })).output).toContain("y = $&");
  expect((await runFolderTool(root, "search_text", { text: "LET Y" })).output).toMatch(/^src\/a.js:2:/);
});

it("달라진 줄만 앞뒤 두 줄과 함께 뽑는다", () => {
  expect(diffLines("1\n2\n3\n4\n5\n6\n7", "1\n2\n3\nX\n5\n6\n7")).toEqual({
    line: 2,
    lines: [" 2", " 3", "-4", "+X", " 5", " 6"],
  });
});

it("폴더의 지침서를 읽고 저장한다", async () => {
  await writeGuide(root, "CLAUDE.md", "짧게");
  expect(await readGuides(root)).toEqual({ "CLAUDE.md": "짧게", "AGENTS.md": "" });
});
