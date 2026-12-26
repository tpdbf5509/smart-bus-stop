import { checkPassword } from "@/lib/auth";
import { PROVIDERS } from "@/lib/models";
import { API_KEY_ENV } from "@/lib/providers";

export const dynamic = "force-dynamic";

/** 200은 사용 가능, 401은 비밀번호 필요, 503은 서버 설정 전(미리보기)입니다. */
export function GET(req: Request) {
  return (
    checkPassword(req) ??
    Response.json({ missing: PROVIDERS.filter((p) => !process.env[API_KEY_ENV[p]]) })
  );
}
