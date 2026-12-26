import { checkPassword } from "@/lib/auth";
import { checkFolder } from "@/lib/folder";
import { usesSubscription } from "@/lib/providers";
import { addSkill, listSkills } from "@/lib/skills";

const no = (message: string) => Response.json({ message }, { status: 400 });

function refuse(req: Request): Response | null {
  const denied = checkPassword(req);
  if (denied) return denied;
  return usesSubscription() ? null : no("내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다.");
}

export async function GET(req: Request) {
  const refused = refuse(req);
  if (refused) return refused;
  const folder = new URL(req.url).searchParams.get("folder");
  const usable = folder && !(await checkFolder(folder)) ? folder : undefined;
  return Response.json(await listSkills(usable));
}

export async function POST(req: Request) {
  const refused = refuse(req);
  if (refused) return refused;
  const { name, description, body } = (await req.json().catch(() => null)) ?? {};
  if (![name, description, body].every((v) => typeof v === "string")) {
    return no("요청 형식이 올바르지 않습니다.");
  }
  try {
    return Response.json({ id: await addSkill(name, description, body) });
  } catch (error) {
    return no((error as Error).message);
  }
}
