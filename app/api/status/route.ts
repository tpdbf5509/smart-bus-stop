import { checkPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** 비밀번호가 맞는지 확인합니다. */
export function GET(req: Request) {
  return checkPassword(req) ?? Response.json({ ok: true });
}
