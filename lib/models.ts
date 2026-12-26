export type Provider = "chatgpt" | "claude";

export const PROVIDERS: Provider[] = ["chatgpt", "claude"];

export const PROVIDER_NAME: Record<Provider, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
};

/** 첫 번째 모델이 기본값입니다. */
export const MODELS: Record<Provider, { id: string; label: string }[]> = {
  chatgpt: [
    { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
    { id: "gpt-6.3-astra", label: "GPT-6.3 Astra" },
    { id: "gpt-6-luna", label: "GPT-6 Luna" },
  ],
  claude: [
    { id: "claude-opus-5-6", label: "Opus 5.6" },
    { id: "claude-sonnet-5-6", label: "Sonnet 5.6" },
    { id: "claude-haiku-5-5", label: "Haiku 5.5" },
  ],
};

export function isKnownModel(provider: Provider, model: string): boolean {
  return MODELS[provider].some((m) => m.id === model);
}
