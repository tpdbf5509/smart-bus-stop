import { isKnownModel, PROVIDER_NAME, PROVIDERS, type Provider } from "./models";

export type Image = { mediaType: "image/jpeg"; data: string };

export type ChatMessage = { role: "user" | "assistant"; content: string; images?: Image[] };

export type ChatRequest = {
  provider: Provider;
  model: string;
  messages: ChatMessage[];
};

/** 서버가 한 줄에 하나씩 보내는 이벤트입니다. cost는 달러 추정치입니다. */
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "done"; note?: string; cost?: number; tokens?: number }
  | { type: "error"; message: string };

export type Answer = {
  status: "streaming" | "done" | "stopped" | "error";
  text: string;
  model: string;
  /** 오류나 안내 문구입니다. */
  note?: string;
};

/**
 * 협업은 ChatGPT 초안, Claude 검토, ChatGPT 최종안 순서로 이어집니다.
 * 초안은 chatgpt, 검토는 claude, 최종안은 merged 자리에 담습니다.
 */
export const STEPS = ["chatgpt", "claude", "merged"] as const satisfies Slot[];

export const writerOf = (slot: Slot): Provider => (slot === "merged" ? "chatgpt" : slot);

/** merged는 두 AI의 글을 바탕으로 쓴 마지막 답입니다. */
export type Slot = Provider | "merged";

export type Attachment =
  { kind: "text"; name: string; text: string } | ({ kind: "image"; name: string } & Image);

export type Turn = {
  id: string;
  /** 화면에 보이는 질문입니다. */
  prompt: string;
  /** collaborate는 협업, review는 한 AI의 답을 다른 AI에게 보낸 질문입니다. */
  kind?: "collaborate" | "review";
  /** 화면의 질문과 다른 글을 보낼 때만 있습니다. */
  sent?: string;
  attachments?: Attachment[];
  answers: Partial<Record<Slot, Answer>>;
};

export const MAX_TEXT_CHARS = 400_000;
/** Vercel은 4.5MB가 넘는 요청을 받지 않습니다. */
export const MAX_BODY_BYTES = 4_200_000;
export const TOO_LONG = "대화가 너무 길어졌습니다. 새 대화를 시작해 주세요.";

const usable = (a?: Answer) => !!a && a.status !== "error" && !!a.text.trim();

export function questionOf(turn: Turn, text = turn.sent ?? turn.prompt): ChatMessage {
  const files = (turn.attachments ?? []).flatMap((a) =>
    a.kind === "text" ? [`첨부 파일: ${a.name}\n\n${a.text}`] : [],
  );
  const images = (turn.attachments ?? []).flatMap((a) =>
    a.kind === "image" ? [{ mediaType: a.mediaType, data: a.data }] : [],
  );
  return {
    role: "user",
    content: [text, ...files].join("\n\n---\n\n"),
    ...(images.length ? { images } : {}),
  };
}

/**
 * 한 AI에게 보낼 대화 기록을 만듭니다. 각 AI는 자기 답만 기억하고,
 * 협업으로 정리한 답이 있으면 두 AI 모두 그 답을 기억합니다.
 */
export function historyFor(
  before: Turn[],
  provider: Provider,
  question: ChatMessage,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const turn of before) {
    const { merged, chatgpt } = turn.answers;
    // 협업이 도중에 끝나면 검토가 아니라 초안을 답으로 기억합니다.
    const own = turn.kind === "collaborate" ? chatgpt : turn.answers[provider];
    const answer = usable(merged) ? merged : own;
    if (!answer || !usable(answer)) continue;
    messages.push(questionOf(turn), { role: "assistant", content: answer.text });
  }
  messages.push(question);
  return messages;
}

/** 협업의 마지막 단계입니다. 초안과 검토가 모두 있어야 합니다. */
export function finalPrompt(turn: Turn): string | null {
  const { chatgpt, claude } = turn.answers;
  if (!usable(chatgpt) || !usable(claude)) return null;
  return [
    turn.sent ?? turn.prompt,
    `아래는 위 질문에 당신이 쓴 초안과 Claude의 검토입니다. 맞는 지적을 반영해 초안을 고치고, 틀린 지적은 따르지 마세요. 고친 과정은 설명하지 말고 최종 답만 써 주세요. 질문과 같은 언어로 써 주세요.`,
    `<draft>\n${chatgpt!.text}\n</draft>`,
    `<review>\n${claude!.text}\n</review>`,
  ].join("\n\n");
}

/** 한 AI의 답을 다른 AI에게 보내 의견을 묻는 글입니다. */
export function reviewPrompt(turn: Turn, from: Provider): string {
  return [
    `다음 질문에 ${PROVIDER_NAME[from]}가 답했습니다. 이 답을 검토해 맞는 점, 틀린 점, 더할 점을 알려 주세요. 질문과 같은 언어로 써 주세요.`,
    `<question>\n${turn.sent ?? turn.prompt}\n</question>`,
    `<answer>\n${turn.answers[from]?.text ?? ""}\n</answer>`,
  ].join("\n\n");
}

function parseImages(value: unknown): Image[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;
  const images: Image[] = [];
  for (const v of value) {
    if (v?.mediaType !== "image/jpeg" || typeof v.data !== "string") return null;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(v.data)) return null;
    images.push({ mediaType: "image/jpeg", data: v.data });
  }
  return images;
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
    const message: ChatMessage = { role, content: m.content };
    if (m.images !== undefined) {
      const images = role === "user" ? parseImages(m.images) : null;
      if (!images) return bad;
      message.images = images;
    }
    clean.push(message);
  }
  if (clean.at(-1)?.role !== "user") return bad;
  if (total > MAX_TEXT_CHARS) return { ok: false, message: TOO_LONG };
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
