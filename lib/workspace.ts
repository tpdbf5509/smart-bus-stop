import { writerOf, type Limit, type Slot, type Turn } from "./chat";
import { isKnownModel, MODELS, PROVIDERS, type Efforts, type Provider } from "./models";

export type Mode = "compare" | "talk" | "direct" | "check" | "code";
export type Project = {
  id: string;
  name: string;
  /** 코드 수정을 맡길 내 컴퓨터의 폴더입니다. */
  folder?: string;
  /** 이 프로젝트에서만 쓰는 지침서입니다. */
  guide?: string;
};
export type Chat = {
  id: string;
  projectId: string;
  title: string;
  updatedAt: number;
  /** 다른 대화를 보는 동안 답이 끝나 아직 확인하지 않았습니다. */
  unseen?: boolean;
  turns: Turn[];
};

export type Roles = { lead: string; work: string };

export type Workspace = {
  projects: Project[];
  chats: Chat[];
  projectId: string;
  /** null이면 아직 질문하지 않은 새 대화입니다. */
  chatId: string | null;
  mode: Mode;
  models: Record<Provider, string>;
  efforts: Efforts;
  /** 모든 대화에 쓰는 지침서입니다. */
  guide: string;
  /** 웹 검색과 링크 열기를 켰는지 나타냅니다. */
  web: boolean;
  /** 켜 둔 앱과 스킬입니다. blender, account, mcp:번호, skill:이름 가운데 하나입니다. */
  apps: string[];
  /** 화면에 보일 캐릭터입니다. */
  buddies: Record<Provider, boolean>;
  /** 한 달 예산과 이번 달 추정 요금입니다. 단위는 달러입니다. */
  budget: Record<Provider, number>;
  usage: Usage;
  /** 지시 방식에서 지시할 모델과 작업할 모델입니다. */
  roles: Roles;
  /** 마지막으로 확인한 구독 한도입니다. */
  limits: Partial<Record<Provider, Limit[]>>;
};

/** 이 앱에서 한 달 동안 쓴 양입니다. calls는 AI에게 보낸 횟수입니다. */
export type Usage = { month: string } & Record<
  "cost" | "calls" | "tokens",
  Record<Provider, number>
>;

const noUsage = (month: string): Usage => ({
  month,
  cost: { chatgpt: 0, claude: 0 },
  calls: { chatgpt: 0, claude: 0 },
  tokens: { chatgpt: 0, claude: 0 },
});

export const newId = () => crypto.randomUUID();

const thisMonth = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

export function emptyWorkspace(): Workspace {
  const project = { id: newId(), name: "첫 프로젝트" };
  return {
    projects: [project],
    chats: [],
    projectId: project.id,
    chatId: null,
    mode: "compare",
    roles: { lead: MODELS.claude[0].id, work: MODELS.chatgpt[0].id },
    limits: {},
    models: { chatgpt: MODELS.chatgpt[0].id, claude: MODELS.claude[0].id },
    efforts: {},
    guide: "",
    web: true,
    apps: [],
    buddies: { chatgpt: true, claude: true },
    budget: { chatgpt: 10, claude: 10 },
    usage: noUsage(thisMonth()),
  };
}

/** 저장해 둔 값을 지금 쓸 수 있는 상태로 맞춥니다. */
export function restore(saved: Workspace): Workspace {
  const models = { ...saved.models };
  for (const p of PROVIDERS) if (!isKnownModel(p, models[p])) models[p] = MODELS[p][0].id;
  return {
    ...saved,
    // 예전 이름인 collaborate는 검토로 옮깁니다.
    mode: ["compare", "talk", "direct", "check", "code"].includes(saved.mode)
      ? saved.mode
      : "check",
    roles: saved.roles ?? emptyWorkspace().roles,
    limits: saved.limits ?? {},
    efforts: saved.efforts ?? {},
    guide: saved.guide ?? "",
    web: saved.web ?? true,
    apps: saved.apps ?? [],
    buddies: saved.buddies ?? { chatgpt: true, claude: true },
    models,
    // 예전에 저장한 값에는 횟수와 토큰이 없습니다.
    usage: { ...noUsage(saved.usage.month), ...saved.usage },
    chats: saved.chats.map((chat) => ({
      ...chat,
      turns: chat.turns.map((turn) => ({
        ...turn,
        answers: Object.fromEntries(
          Object.entries(turn.answers).map(([slot, a]) => [
            slot,
            a.status === "streaming"
              ? { ...a, status: "stopped", note: "답을 받다가 멈췄습니다." }
              : a,
          ]),
        ),
      })),
    })),
  };
}

/** 이번 달 사용량입니다. 달이 바뀌면 0부터 다시 셉니다. */
export const usageNow = (ws: Workspace, month = thisMonth()): Usage =>
  ws.usage.month === month ? ws.usage : noUsage(month);

export function addUsage(
  ws: Workspace,
  provider: Provider,
  added: { cost?: number; calls?: number; tokens?: number },
  month = thisMonth(),
): Workspace {
  const now = usageNow(ws, month);
  const plus = (kind: "cost" | "calls" | "tokens") => ({
    ...now[kind],
    [provider]: now[kind][provider] + (added[kind] ?? 0),
  });
  return {
    ...ws,
    usage: { month, cost: plus("cost"), calls: plus("calls"), tokens: plus("tokens") },
  };
}

export type Job = {
  chat: Chat;
  state: "응답 중" | "두 AI 대화 중" | "다른 AI 검토 중" | "코드 수정 중" | "내 확인 필요";
};

/** 상단의 작업 목록입니다. */
export function jobsIn(ws: Workspace): Job[] {
  return ws.chats.flatMap((chat): Job[] => {
    for (const { kind, folder, answers } of chat.turns) {
      const slot = Object.keys(answers).find((s) => answers[s as Slot]?.status === "streaming");
      if (!slot) continue;
      if (answers[slot as Slot]?.runs?.some((run) => run.state === "asking")) {
        return [{ chat, state: "내 확인 필요" }];
      }
      const reviewing = kind === "review" || (kind === "check" && slot === "claude");
      const state = reviewing
        ? "다른 AI 검토 중"
        : kind === "talk"
          ? "두 AI 대화 중"
          : folder && slot !== "lead"
            ? "코드 수정 중"
            : "응답 중";
      return [{ chat, state }];
    }
    return chat.unseen ? [{ chat, state: "내 확인 필요" }] : [];
  });
}

export const tokensOf = (turns: Turn[]) =>
  turns.flatMap((t) => Object.values(t.answers)).reduce((n, a) => n + (a.tokens ?? 0), 0);

export type ModelChange = { provider: Provider; from: string; to: string };

/**
 * 대화 중에 모델이 바뀐 자리를 찾습니다. at의 열쇠는 "질문id:자리"이고,
 * now는 지금 고른 모델이 이 대화에서 마지막으로 쓴 모델과 다를 때 담깁니다.
 */
export function modelChanges(turns: Turn[], models: Record<Provider, string>) {
  const used: Partial<Record<Provider, string>> = {};
  const at: Record<string, ModelChange> = {};
  for (const turn of turns) {
    // 지시 방식은 모델을 따로 고르므로 견주지 않습니다.
    if (turn.kind === "direct") continue;
    for (const [slot, { model: to }] of Object.entries(turn.answers)) {
      const provider = writerOf(slot as Slot);
      const from = used[provider];
      if (from && from !== to) at[`${turn.id}:${slot}`] = { provider, from, to };
      used[provider] = to;
    }
  }
  const now = PROVIDERS.flatMap((provider): ModelChange[] => {
    const from = used[provider];
    return from && from !== models[provider] ? [{ provider, from, to: models[provider] }] : [];
  });
  return { at, now };
}

export function searchChats(ws: Workspace, query: string): { chat: Chat; excerpt: string }[] {
  const q = query.trim().toLowerCase();
  const results: { chat: Chat; excerpt: string }[] = [];
  for (const chat of [...ws.chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const texts = [
      chat.title,
      ...chat.turns.flatMap((t) => [t.prompt, ...Object.values(t.answers).map((a) => a.text)]),
    ];
    const hit = texts.find((t) => t.toLowerCase().includes(q));
    if (hit === undefined) continue;
    const at = hit.toLowerCase().indexOf(q);
    results.push({ chat, excerpt: q ? hit.slice(Math.max(0, at - 20), at + 80) : "" });
  }
  return results.slice(0, 30);
}

const DB = "all-ai";
const STORE = "workspace";

function withStore<T>(
  mode: IDBTransactionMode,
  use: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const request = use(tx.objectStore(STORE));
      tx.oncomplete = () => {
        open.result.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        open.result.close();
        reject(tx.error);
      };
    };
  });
}

export async function loadWorkspace(): Promise<Workspace> {
  const saved = await withStore<Workspace | undefined>("readonly", (s) => s.get("main"));
  return saved ? restore(saved) : emptyWorkspace();
}

export const saveWorkspace = (ws: Workspace) =>
  withStore("readwrite", (s) => s.put(ws, "main")).then(() => undefined);
