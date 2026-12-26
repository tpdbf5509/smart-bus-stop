import { checkPassword } from "@/lib/auth";
import { parseChatRequest, type ChatEvent } from "@/lib/chat";
import { PROVIDER_NAME } from "@/lib/models";
import { API_KEY_ENV, describeError, streamAnswer, usesSubscription } from "@/lib/providers";

export const maxDuration = 300;

export async function POST(req: Request) {
  const denied = checkPassword(req);
  if (denied) return denied;

  const parsed = parseChatRequest(await req.json().catch(() => null));
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 });
  const { provider } = parsed.value;

  if (parsed.value.folder && !usesSubscription()) {
    return Response.json(
      { message: "코드 수정은 내 컴퓨터에서 구독으로 켰을 때만 쓸 수 있습니다." },
      { status: 400 },
    );
  }
  if (!usesSubscription() && !process.env[API_KEY_ENV[provider]]) {
    return Response.json(
      { message: `${PROVIDER_NAME[provider]} API 키가 없습니다. ${API_KEY_ENV[provider]}를 설정해 주세요.` },
      { status: 503 },
    );
  }

  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for await (const event of streamAnswer(parsed.value, abort.signal)) send(event);
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error(`${provider} request failed`, error);
        send({ type: "error", message: describeError(provider, error) });
      }
      if (!abort.signal.aborted) controller.close();
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
