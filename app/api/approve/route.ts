import { DECISIONS, decide, type Decision } from "@/lib/approve";
import { checkPassword } from "@/lib/auth";

/** 명령 실행이나 웹 열기를 묻는 카드에서 고른 답을 받습니다. */
export async function POST(req: Request) {
  const denied = checkPassword(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !DECISIONS.includes(body.decision as Decision)) {
    return Response.json({ message: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  return Response.json({ ok: decide(body.id, body.decision) });
}
