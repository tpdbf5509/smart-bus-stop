import { createHash, timingSafeEqual } from "node:crypto";

const MIN_LENGTH = 12;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** 문제가 없으면 null, 있으면 보낼 응답을 돌려줍니다. */
export function checkPassword(req: Request): Response | null {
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
