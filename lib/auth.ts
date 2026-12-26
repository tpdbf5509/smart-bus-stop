import { createHash, timingSafeEqual } from "node:crypto";

const MIN_LENGTH = 12;

const digest = (s: string) => createHash("sha256").update(s).digest();

/**
 * 내 컴퓨터에서만 켤 때는 비밀번호를 묻지 않습니다. scripts/local.mjs가 켭니다.
 * 다른 웹사이트가 몰래 요청하지 못하도록 주소와 전용 헤더를 확인합니다.
 */
function checkLocal(req: Request): Response | null {
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (host === "localhost" && req.headers.has("x-app-password")) return null;
  return Response.json({ message: "이 컴퓨터에서만 쓸 수 있습니다." }, { status: 403 });
}

/** 문제가 없으면 null, 있으면 보낼 응답을 돌려줍니다. */
export function checkPassword(req: Request): Response | null {
  if (process.env.ALL_AI_LOCAL === "1") return checkLocal(req);
  const expected = process.env.APP_PASSWORD ?? "";
  if (expected.length < MIN_LENGTH) {
    return Response.json(
      { message: `서버에 APP_PASSWORD를 ${MIN_LENGTH}자 이상으로 설정해 주세요.` },
      { status: 503 },
    );
  }
  // 헤더에는 한글을 바로 담을 수 없어 인코딩한 값으로 받습니다.
  let given = "";
  try {
    given = decodeURIComponent(req.headers.get("x-app-password") ?? "");
  } catch {
    // 잘못된 인코딩은 틀린 비밀번호로 봅니다.
  }
  if (!timingSafeEqual(digest(given), digest(expected))) {
    return Response.json({ message: "비밀번호가 맞지 않습니다." }, { status: 401 });
  }
  return null;
}
