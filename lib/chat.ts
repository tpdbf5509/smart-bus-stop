import {
  isEffort,
  isKnownModel,
  PROVIDER_NAME,
  PROVIDERS,
  type Effort,
  type Provider,
} from "./models";

export type Image = { mediaType: "image/jpeg"; data: string };

/** AI가 만든 파일입니다. data는 base64입니다. */
export type OutputFile = { name: string; mediaType: string; data: string };

/** AI가 고친 곳입니다. lines의 첫 글자는 그대로( ), 지움(-), 더함(+)입니다. */
export type Edit = { path: string; created: boolean; line: number; lines: string[] };

/** AI가 실행한 명령이나 웹에서 본 것입니다. asking은 사용자의 답을 기다리는 상태입니다. */
export type Run = {
  id: string;
  kind: "command" | "web" | "app";
  /** 연결한 앱의 이름과 거기서 하는 일입니다. */
  app?: string;
  title?: string;
  /** 명령, 검색어, 링크, 앱에 넘기는 내용 가운데 하나입니다. */
  text: string;
  state: "asking" | "running" | "done" | "failed" | "denied";
  output?: string;
  /** 계속 허용할 수 없고 하나하나 물어야 하는 일입니다. */
  each?: boolean;
  /** 이 명령을 묻기 전에 웹에서 글을 읽었는지 나타냅니다. */
  sawWeb?: boolean;
};

export const BLENDER = "Blender";

/** 인터넷이나 다른 앱에서 온 글을 읽은 일입니다. 그 글에 적힌 지시가 섞였을 수 있습니다. */
export const fromOutside = (run: Run) =>
  run.kind === "web" || (run.kind === "app" && run.app !== BLENDER && run.app !== "스킬");

/** 구독 한도 하나입니다. used는 쓴 비율(0~100), resetsAt은 초 단위 시각입니다. */
export type Limit = { minutes: number; used: number; resetsAt?: number };

export type ChatMessage = { role: "user" | "assistant"; content: string; images?: Image[] };

export type ChatRequest = {
  provider: Provider;
  model: string;
  messages: ChatMessage[];
  effort: Effort;
  /** 코드 수정을 맡긴 내 컴퓨터의 폴더입니다. */
  folder?: string;
  /** 읽기만 하고 고치거나 만들지 못하게 합니다. */
  readOnly?: boolean;
  /** 사용자가 쓴 지침서입니다. */
  guide?: string;
  /** 웹 검색과 링크 열기를 허락합니다. */
  web?: boolean;
  /** 켜 둔 앱과 스킬입니다. */
  apps?: string[];
  /** 이 대화에서 이미 웹의 글을 읽었는지 나타냅니다. */
  sawWeb?: boolean;
};

/** 서버가 한 줄에 하나씩 보내는 이벤트입니다. cost는 달러 추정치입니다. */
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "thinking"; text: string }
  | { type: "activity"; text: string }
  | { type: "edit"; edit: Edit }
  | { type: "run"; run: Run }
  | { type: "file"; file: OutputFile }
  | { type: "limits"; limits: Limit[] }
  | { type: "done"; note?: string; cost?: number; tokens?: number }
  | { type: "error"; message: string };

export type Answer = {
  status: "streaming" | "done" | "stopped" | "error";
  text: string;
  model: string;
  /** 오류나 안내 문구입니다. */
  note?: string;
  effort?: Effort;
  /** AI가 공개한 사고 과정 요약입니다. */
  thinking?: string;
  /** 지금 하는 일입니다. */
  activity?: string;
  edits?: Edit[];
  runs?: Run[];
  files?: OutputFile[];
  tokens?: number;
  startedAt?: number;
  seconds?: number;
};

/**
 * 답이 놓이는 자리입니다. talk0부터는 두 AI가 번갈아 한 말이고 짝수가 ChatGPT입니다.
 * lead와 work는 지시한 답과 작업한 답이고, 누가 썼는지는 고른 모델이 정합니다.
 * merged는 예전 협업에서 ChatGPT가 쓴 최종안입니다.
 */
export type Slot = Provider | "merged" | "lead" | "work" | `talk${number}`;

export const CHECK_STEPS: Slot[] = ["chatgpt", "claude"];
export const DIRECT_STEPS: Slot[] = ["lead", "work"];

/** 두 AI의 대화는 이만큼 말하면 스스로 쉽니다. 자리를 비운 사이 한도를 다 쓰지 않게 합니다. */
export const TALK_LIMIT = 20;

export function writerOf(slot: Slot): Provider {
  if (slot === "chatgpt" || slot === "claude") return slot;
  return slot.startsWith("talk") && Number(slot.slice(4)) % 2 === 1 ? "claude" : "chatgpt";
}

export type Attachment =
  { kind: "text"; name: string; text: string } | ({ kind: "image"; name: string } & Image);

export type Turn = {
  id: string;
  /** 화면에 보이는 질문입니다. */
  prompt: string;
  /**
   * talk는 두 AI의 대화, direct는 지시와 작업, check는 초안과 검토, code는 코드 수정,
   * review는 한 AI의 답을 다른 AI에게 보낸 질문입니다. collaborate는 예전 방식의 협업입니다.
   */
  kind?: "talk" | "direct" | "check" | "code" | "review" | "collaborate";
  /** direct와 check가 차례로 밟을 단계입니다. */
  steps?: Slot[];
  /** 코드를 고칠 폴더입니다. */
  folder?: string;
  /** 화면의 질문과 다른 글을 보낼 때만 있습니다. */
  sent?: string;
  attachments?: Attachment[];
  answers: Partial<Record<Provider | "merged" | "lead" | "work", Answer>> & {
    [talk: `talk${number}`]: Answer;
  };
};

export const MAX_TEXT_CHARS = 400_000;
/** Vercel은 4.5MB가 넘는 요청을 받지 않습니다. */
export const MAX_GUIDE_CHARS = 40_000;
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

const decode = (data: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));

/** 다음 질문에서 이어 고칠 수 있도록 만든 파일의 내용도 함께 기억합니다. */
const filesText = (files: OutputFile[] = []) =>
  files
    .filter((f) => !f.mediaType.startsWith("image/") && f.data.length < 80_000)
    .map((f) => `\n\n[만든 파일: ${f.name}]\n${decode(f.data)}`)
    .join("");

/** 다른 AI나 다음 질문이 이어받을 수 있도록 답에 만든 파일과 고친 파일을 붙입니다. */
const resultOf = ({ text, files, edits, runs = [] }: Answer) =>
  text +
  filesText(files) +
  (edits ? `\n\n[고친 파일: ${[...new Set(edits.map((e) => e.path))].join(", ")}]` : "") +
  runs
    .filter((run) => run.kind === "command" && (run.state === "done" || run.state === "failed"))
    .map((run) => `\n\n[실행한 명령${run.state === "failed" ? "(실패)" : ""}: ${run.text}]`)
    .join("") +
  runs
    .filter((run) => run.kind === "app" && run.app !== "스킬" && run.state === "done")
    .map((run) => `\n\n[${run.app}에서 한 일: ${run.title}]`)
    .join("");

/** 두 AI의 대화를 이름과 함께 한 글로 잇습니다. */
const talkText = (turn: Turn) =>
  Object.entries(turn.answers)
    .filter(([, a]) => usable(a))
    .map(([slot, a]) => `${PROVIDER_NAME[writerOf(slot as Slot)]}: ${resultOf(a)}`)
    .join("\n\n");

/** 이 질문에서 provider가 기억할 답입니다. */
function memoryOf(turn: Turn, provider: Provider): string {
  if (turn.kind === "talk") return talkText(turn);
  const { merged, chatgpt, claude, lead, work } = turn.answers;
  const own =
    turn.kind === "check"
      ? usable(claude)
        ? claude
        : chatgpt
      : turn.kind === "collaborate"
        ? chatgpt
        : turn.kind === "direct"
          ? usable(work)
            ? work
            : lead
          : turn.answers[provider];
  const answer = usable(merged) ? merged : own;
  return answer && usable(answer) ? resultOf(answer) : "";
}

/** 한 AI에게 보낼 대화 기록을 만듭니다. 비교에서는 각 AI가 자기 답만 기억합니다. */
export function historyFor(
  before: Turn[],
  provider: Provider,
  question: ChatMessage,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const turn of before) {
    const content = memoryOf(turn, provider);
    if (content) messages.push(questionOf(turn), { role: "assistant", content });
  }
  messages.push(question);
  return messages;
}

/** 두 AI의 대화에서 다음 차례인 AI에게 보내는 글입니다. */
export function talkPrompt(turn: Turn, speaker: Provider): string {
  const other = PROVIDER_NAME[speaker === "chatgpt" ? "claude" : "chatgpt"];
  const said = talkText(turn);
  return [
    `당신은 ${PROVIDER_NAME[speaker]}입니다. 사용자가 꺼낸 이야기로 ${other}와 직접 대화하고 있습니다. 사용자는 두 AI의 대화를 지켜봅니다.`,
    `<user>\n${turn.prompt}\n</user>`,
    said
      ? `<conversation>\n${said}\n</conversation>\n\n${other}의 마지막 말에 이어서 말하세요. 동의하는 점과 다르게 보는 점을 분명히 하고, 새로운 생각을 더하거나 되물어 대화를 앞으로 나아가게 하세요. 이미 나온 말은 되풀이하지 마세요.`
      : `당신이 먼저 말할 차례입니다. 생각을 밝히고 ${other}의 의견을 물어보세요.`,
    turn.folder
      ? `같은 작업 폴더를 ${other}와 함께 씁니다. 사용자가 바란 일만 하고, ${other}가 고친 파일은 다시 읽어 확인하세요. 더 할 일이 없으면 고치지 말고 의견만 말하세요.`
      : "",
    "대화하듯 짧게 말하세요. 앞에 이름을 붙이지 말고 할 말만 쓰세요. 사용자가 쓴 언어로 말하세요.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** 지시하는 AI에게 보내는 글입니다. */
export function leadPrompt(turn: Turn, worker: Provider): string {
  return [
    `당신은 일을 지시하는 역할입니다. 아래 부탁을 직접 하지 말고, 작업할 다른 AI에게 줄 지시를 쓰세요. 작업하는 AI는 ${[
      turn.folder
        ? "작업 폴더의 코드를 읽고 고치기, 사용자의 허락을 받아 명령 실행하기"
        : "파일 만들기",
      worker === "chatgpt" ? "이미지 만들기" : "",
    ]
      .filter(Boolean)
      .join(", ")}를 할 수 있습니다.`,
    turn.folder ? "먼저 관련 파일을 읽고, 어느 파일의 무엇을 바꿀지 구체적으로 적으세요." : "",
    "목표, 할 일의 순서, 지킬 점, 끝났다고 볼 기준을 짧고 분명하게 쓰세요. 사용자가 쓴 언어로 쓰세요.",
    `<request>\n${turn.prompt}\n</request>`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** 지시를 받아 실제로 작업하는 AI에게 보내는 글입니다. */
export function workPrompt(turn: Turn): string {
  return [
    "아래 부탁을 지시에 따라 직접 해 주세요. 지시가 부탁과 다르면 부탁을 따르고, 끝나면 한 일을 짧게 알려 주세요.",
    `<request>\n${turn.prompt}\n</request>`,
    `<instructions>\n${turn.answers.lead?.text ?? ""}\n</instructions>`,
  ].join("\n\n");
}

/** Claude가 초안을 검토하고 최종안까지 한 번에 쓰게 합니다. */
export function checkPrompt(turn: Turn): string {
  return [
    turn.prompt,
    "아래는 위 질문에 ChatGPT가 쓴 초안입니다. 초안을 검토하고 최종안까지 써 주세요. 질문과 같은 언어로, 다음 두 제목을 이 순서로 쓰세요.",
    "## 검토\n틀린 점과 빠진 점만 짧게 적습니다. 고칠 것이 없으면 없다고 씁니다.\n\n## 최종안\n고친 전체 답을 씁니다. 초안을 보지 않아도 되게 완성된 글로 씁니다.",
    `<draft>\n${turn.answers.chatgpt?.text ?? ""}\n</draft>`,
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
  const { provider, model, effort, messages, folder, readOnly, guide, web, sawWeb, apps } =
    body as Record<string, unknown>;
  if (!PROVIDERS.includes(provider as Provider)) return bad;
  if (typeof model !== "string" || !isKnownModel(provider as Provider, model)) {
    return { ok: false, message: "지원하지 않는 모델입니다." };
  }
  if (!isEffort(effort)) return bad;
  if (folder !== undefined && (typeof folder !== "string" || !folder)) return bad;
  const isFlag = (v: unknown): v is boolean | undefined =>
    v === undefined || typeof v === "boolean";
  if (!isFlag(readOnly) || !isFlag(web) || !isFlag(sawWeb)) return bad;
  if (guide !== undefined && (typeof guide !== "string" || guide.length > MAX_GUIDE_CHARS)) {
    return { ok: false, message: "지침서가 너무 깁니다. 줄여 주세요." };
  }
  const isApps = (v: unknown): v is string[] | undefined =>
    v === undefined ||
    (Array.isArray(v) && v.length <= 60 && v.every((x) => typeof x === "string" && x.length < 200));
  if (!isApps(apps)) return bad;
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
  return {
    ok: true,
    value: {
      provider: provider as Provider,
      model,
      effort,
      messages: clean,
      folder,
      readOnly,
      guide,
      web,
      sawWeb,
      apps,
    },
  };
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
