import { isKnownModel, PROVIDERS, type Provider } from "./models";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatRequest = {
  provider: Provider;
  model: string;
  messages: ChatMessage[];
};

/** 서버가 한 줄에 하나씩 보내는 이벤트입니다. */
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "done"; note?: string }
  | { type: "error"; message: string };

export type Answer = {
  status: "streaming" | "done" | "stopped" | "error";
  text: string;
  model: string;
  /** 오류나 안내 문구입니다. */
  note?: string;
};

export type Turn = {
  id: string;
  prompt: string;
  answers: Record<Provider, Answer>;
};

export const MAX_TOTAL_CHARS = 400_000;

/**
 * 한 AI에게 보낼 대화 기록을 만듭니다. 각 AI는 자기 답만 기억합니다.
 * 답을 받지 못한 이전 질문은 뺍니다.
 */
export function historyFor(turns: Turn[], provider: Provider, prompt: string): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const turn of turns) {
    const answer = turn.answers[provider];
    if (answer.status === "error" || !answer.text.trim()) continue;
    messages.push({ role: "user", content: turn.prompt });
    messages.push({ role: "assistant", content: answer.text });
  }
  messages.push({ role: "user", content: prompt });
  return messages;
}

export function parseChatRequest(
  body: unknown,
): { ok: true; value: ChatRequest } | { ok: false; message: string } {
  const bad = { ok: false as const, message: "요청 형식이 올바르지 않습니다." };
  if (typeof body !== "object" || body === null) return bad;
  const { provider, model, messages } = body as Record<string, unknown>;
  if (!PROVIDERS.includes(provider as Provider)) return bad;
  if (typeof model !== "string" || !isKnownModel(provider as Provider, model)) {
    return { ok: false, message: "지원하지 않는 모델입니다." };
  }
  if (!Array.isArray(messages) || messages.length === 0) return bad;

  const clean: ChatMessage[] = [];
  let total = 0;
  for (const [i, m] of messages.entries()) {
    const role = i % 2 === 0 ? "user" : "assistant";
    if (m?.role !== role || typeof m.content !== "string" || !m.content.trim()) return bad;
    total += m.content.length;
    clean.push({ role, content: m.content });
  }
  if (clean.at(-1)?.role !== "user") return bad;
  if (total > MAX_TOTAL_CHARS) {
    return { ok: false, message: "대화가 너무 길어졌습니다. 새 대화를 시작해 주세요." };
  }
  return { ok: true, value: { provider: provider as Provider, model, messages: clean } };
}

/** 줄 단위 JSON 스트림을 이벤트로 읽습니다. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as ChatEvent;
    if (done) return;
  }
}
