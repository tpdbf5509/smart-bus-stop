import { checkPassword } from "@/lib/auth";
import { blenderVersion, findBlender, openBlender } from "@/lib/blender";
import { usesSubscription } from "@/lib/providers";

function refuse(req: Request): Response | null {
  const denied = checkPassword(req);
  if (denied) return denied;
  if (usesSubscription()) return null;
  return Response.json(
    { message: "내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다." },
    { status: 400 },
  );
}

export async function GET(req: Request) {
  const refused = refuse(req);
  if (refused) return refused;
  const [version, path] = await Promise.all([blenderVersion(), findBlender()]);
  return Response.json({ version, path });
}

export async function POST(req: Request) {
  const refused = refuse(req);
  if (refused) return refused;
  const body = await req.json().catch(() => null);
  try {
    if (!(await blenderVersion())) {
      await openBlender(typeof body?.path === "string" ? body.path : undefined);
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ message: (error as Error).message }, { status: 400 });
  }
}
