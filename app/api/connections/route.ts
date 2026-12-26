import { checkPassword } from "@/lib/auth";
import { addConnection, readConnections, removeConnection } from "@/lib/connections";
import { usesSubscription } from "@/lib/providers";

const no = (message: string) => Response.json({ message }, { status: 400 });

async function answer(req: Request, work: () => Promise<unknown>) {
  const denied = checkPassword(req);
  if (denied) return denied;
  if (!usesSubscription()) return no("내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다.");
  try {
    return Response.json(await work());
  } catch (error) {
    return no((error as Error).message);
  }
}

export const GET = (req: Request) =>
  // 열쇠는 화면으로 보내지 않습니다.
  answer(req, async () =>
    (await readConnections()).map(({ id, name, target }) => ({ id, name, target })),
  );

export const POST = (req: Request) =>
  answer(req, async () => {
    const { name, target, secrets = "" } = (await req.json().catch(() => null)) ?? {};
    if (![name, target, secrets].every((v) => typeof v === "string")) {
      throw new Error("요청 형식이 올바르지 않습니다.");
    }
    return addConnection(name, target, secrets);
  });

export const DELETE = (req: Request) =>
  answer(req, async () => {
    await removeConnection(new URL(req.url).searchParams.get("id") ?? "");
    return { ok: true };
  });
