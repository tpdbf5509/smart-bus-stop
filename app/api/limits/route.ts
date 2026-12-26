import { checkPassword } from "@/lib/auth";
import { readLimits } from "@/lib/cli";
import { usesSubscription } from "@/lib/providers";

/** 두 구독의 남은 한도입니다. 알 수 없으면 빈 목록입니다. */
export async function GET(req: Request) {
  const denied = checkPassword(req);
  if (denied) return denied;
  if (!usesSubscription()) return Response.json({});
  const [chatgpt, claude] = await Promise.all([readLimits("chatgpt"), readLimits("claude")]);
  return Response.json({ chatgpt, claude });
}
