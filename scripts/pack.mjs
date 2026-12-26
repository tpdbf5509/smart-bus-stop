// 설치 없이 켤 수 있는 all-ai.zip을 만듭니다. git과 zip 명령이 필요합니다.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (command, args, options) =>
  execFileSync(command, args, { cwd: root, stdio: "inherit", ...options });

const envFile = [".env", ".env.local", ".env.production", ".env.production.local"].find((name) =>
  existsSync(join(root, name)),
);
if (envFile) throw new Error(`${envFile}의 키가 묶음에 들어갈 수 있어 멈췄습니다.`);

run(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], {
  env: { ...process.env, ALL_AI_PACK: "1" },
});

const temp = mkdtempSync(join(tmpdir(), "all-ai-pack-"));
const app = join(temp, "all-ai");
run("git", ["archive", "--format=tar", "--prefix=all-ai/", "-o", join(temp, "source.tar"), "HEAD"]);
run("tar", ["-xf", "source.tar"], { cwd: temp });
cpSync(join(root, ".next/standalone"), join(app, "ready"), { recursive: true, dereference: true });
cpSync(join(root, ".next/static"), join(app, "ready/.next/static"), { recursive: true });
cpSync(join(root, "public"), join(app, "ready/public"), { recursive: true });
// 이미지 최적화는 쓰지 않습니다. 이 컴퓨터용 네이티브 파일이 섞이지 않게 뺍니다.
for (const name of ["sharp", "@img"]) {
  rmSync(join(app, "ready/node_modules", name), { recursive: true, force: true });
}
rmSync(join(root, "all-ai.zip"), { force: true });
run("zip", ["-qr", join(root, "all-ai.zip"), "all-ai"], { cwd: temp });
rmSync(temp, { recursive: true });
