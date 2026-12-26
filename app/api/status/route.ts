import { checkPassword } from "@/lib/auth";
import { TOOLS, toolStatus } from "@/lib/cli-path.mjs";
import { PROVIDER_NAME, PROVIDERS } from "@/lib/models";
import { API_KEY_ENV, usesSubscription } from "@/lib/providers";

export const dynamic = "force-dynamic";

/** 200은 사용 가능, 401은 비밀번호 필요, 503은 서버 설정 전(미리보기)입니다. */
export async function GET(req: Request) {
  const denied = checkPassword(req);
  if (denied) return denied;

  if (usesSubscription()) {
    const states = await Promise.all(PROVIDERS.map(toolStatus));
    const waiting = PROVIDERS.filter((_, i) => states[i] !== "ready").map((p) => TOOLS[p].name);
    return Response.json({
      subscription: true,
      notice: waiting.length
        ? `${waiting.join(", ")} 준비가 필요합니다. 검은 창을 닫고 다시 켜면 설치와 로그인을 안내합니다.`
        : undefined,
    });
  }
  const missing = PROVIDERS.filter((p) => !process.env[API_KEY_ENV[p]]);
  return Response.json({
    subscription: false,
    notice: missing.length
      ? `${missing.map((p) => PROVIDER_NAME[p]).join(", ")} API 키가 아직 없습니다.`
      : undefined,
  });
}
