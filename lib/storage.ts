import type { Turn } from "./chat";
import { isKnownModel, MODELS, PROVIDERS, type Provider } from "./models";

const CHAT = "all-ai:chat";
const MODEL = "all-ai:models";

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간이 없어도 대화는 계속할 수 있습니다.
  }
}

export function loadChat(): Turn[] {
  const turns = read(CHAT);
  return Array.isArray(turns) ? turns : [];
}

export const saveChat = (turns: Turn[]) => write(CHAT, turns);

export function loadModels(): Record<Provider, string> {
  const saved = read(MODEL) as Partial<Record<Provider, string>> | null;
  const pick = (p: Provider) => {
    const id = saved?.[p];
    return id && isKnownModel(p, id) ? id : MODELS[p][0].id;
  };
  return Object.fromEntries(PROVIDERS.map((p) => [p, pick(p)])) as Record<Provider, string>;
}

export const saveModels = (models: Record<Provider, string>) => write(MODEL, models);
