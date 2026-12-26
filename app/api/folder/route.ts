import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { checkPassword } from "@/lib/auth";
import { checkFolder } from "@/lib/folder";
import { usesSubscription } from "@/lib/providers";

/** 폴더를 고르는 창에 보여 줄 하위 폴더 이름입니다. 내 컴퓨터에서 켰을 때만 답합니다. */
export async function GET(req: Request) {
  const denied = checkPassword(req);
  if (denied) return denied;
  if (!usesSubscription()) {
    return Response.json({ message: "내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다." }, { status: 403 });
  }
  const path = resolve(
    /* turbopackIgnore: true */ new URL(req.url).searchParams.get("path") || homedir(),
  );
  const entries = await readdir(/* turbopackIgnore: true */ path, { withFileTypes: true }).catch(
    () => null,
  );
  if (!entries) return Response.json({ message: "폴더를 열지 못했습니다." }, { status: 404 });
  const parent = dirname(path);
  return Response.json({
    path,
    parent: parent === path ? null : parent,
    folders: entries
      .filter((e) => e.isDirectory() && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, "ko")),
    problem: await checkFolder(path),
  });
}
