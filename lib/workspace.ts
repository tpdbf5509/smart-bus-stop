import type { Turn } from "./chat";
import { isKnownModel, MODELS, PROVIDERS, type Provider } from "./models";

export type Mode = "compare" | "collaborate";
export type Project = { id: string; name: string };
export type Chat = {
  id: string;
  projectId: string;
  title: string;
  updatedAt: number;
  /** 다른 대화를 보는 동안 답이 끝나 아직 확인하지 않았습니다. */
  unseen?: boolean;
  turns: Turn[];
};

export type Workspace = {
  projects: Project[];
  chats: Chat[];
  projectId: string;
  /** null이면 아직 질문하지 않은 새 대화입니다. */
  chatId: string | null;
  mode: Mode;
  models: Record<Provider, string>;
  /** 한 달 예산과 이번 달 추정 요금입니다. 단위는 달러입니다. */
  budget: Record<Provider, number>;
  usage: Usage;
};

/** 이 앱에서 한 달 동안 쓴 양입니다. calls는 AI에게 보낸 횟수입니다. */
export type Usage = { month: string } & Record<"cost" | "calls" | "tokens", Record<Provider, number>>;

const noUsage = (month: string): Usage => ({
  month,
  cost: { chatgpt: 0, claude: 0 },
  calls: { chatgpt: 0, claude: 0 },
  tokens: { chatgpt: 0, claude: 0 },
});

export const newId = () => crypto.randomUUID();

export const thisMonth = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

export function emptyWorkspace(): Workspace {
  const project = { id: newId(), name: "첫 프로젝트" };
  return {
    projects: [project],
    chats: [],
    projectId: project.id,
    chatId: null,
    mode: "compare",
    models: { chatgpt: MODELS.chatgpt[0].id, claude: MODELS.claude[0].id },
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

export type Job = { chat: Chat; state: "응답 중" | "다른 AI 검토 중" | "내 확인 필요" };

/** 상단의 작업 목록입니다. */
export function jobsIn(ws: Workspace): Job[] {
  return ws.chats.flatMap((chat): Job[] => {
    const running = chat.turns.flatMap((turn) =>
      Object.entries(turn.answers)
        .filter(([, a]) => a.status === "streaming")
        .map(([slot]) => turn.kind === "review" || (turn.kind === "collaborate" && slot === "claude")),
    );
    if (running.length > 0) {
      return [{ chat, state: running.some(Boolean) ? "다른 AI 검토 중" : "응답 중" }];
    }
    return chat.unseen ? [{ chat, state: "내 확인 필요" }] : [];
  });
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
