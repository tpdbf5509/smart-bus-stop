import { checkPassword } from "@/lib/auth";
import { checkFolder, GUIDE_FILES, readGuides, writeGuide } from "@/lib/folder";
import { usesSubscription } from "@/lib/providers";

const no = (message: string) => Response.json({ message }, { status: 400 });

async function refuse(req: Request, folder: unknown): Promise<Response | null> {
  const denied = checkPassword(req);
  if (denied) return denied;
  if (!usesSubscription()) return no("내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다.");
  if (typeof folder !== "string") return no("폴더를 골라 주세요.");
  const problem = await checkFolder(folder);
  return problem ? no(problem) : null;
}

/** 코드 폴더에 든 지침서(CLAUDE.md, AGENTS.md)를 읽습니다. */
export async function GET(req: Request) {
  const folder = new URL(req.url).searchParams.get("folder");
  return (await refuse(req, folder)) ?? Response.json(await readGuides(folder!));
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const refused = await refuse(req, body?.folder);
  if (refused) return refused;
  const { folder, name, text } = body;
  if (!GUIDE_FILES.includes(name) || typeof text !== "string")
    return no("요청 형식이 올바르지 않습니다.");
  try {
    await writeGuide(folder, name, text);
  } catch (error) {
    return no(`${name}를 저장하지 못했습니다. (${(error as Error).message})`);
  }
  return Response.json({ ok: true });
}
