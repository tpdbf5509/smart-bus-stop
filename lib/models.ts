export type Provider = "chatgpt" | "claude";

export const PROVIDERS: Provider[] = ["chatgpt", "claude"];

export const PROVIDER_NAME: Record<Provider, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
};

export const otherProvider = (p: Provider): Provider => (p === "chatgpt" ? "claude" : "chatgpt");

/** 토큰 100만 개당 달러입니다. 요금이 바뀌면 여기를 고칩니다. */
type Price = {
  input: number;
  output: number;
  cacheRead?: number;
  /** 입력이 이 토큰 수를 넘으면 적용하는 요금입니다. */
  long?: { over: number; input: number; output: number };
};

export type Model = { id: string; label: string; price: Price };

/** 첫 번째 모델이 기본값입니다. */
export const MODELS: Record<Provider, Model[]> = {
  chatgpt: [
    {
      id: "gpt-6.2-sol",
      label: "GPT-6.2 Sol",
      price: { input: 2, output: 10, long: { over: 272_000, input: 4, output: 15 } },
    },
    {
      id: "gpt-6.3-astra",
      label: "GPT-6.3 Astra",
      price: { input: 8, output: 40, long: { over: 272_000, input: 16, output: 60 } },
    },
    {
      id: "gpt-6-luna",
      label: "GPT-6 Luna",
      price: { input: 0.1, output: 0.5, long: { over: 272_000, input: 0.2, output: 0.75 } },
    },
  ],
  claude: [
    { id: "claude-opus-5-6", label: "Opus 5.6", price: { input: 4, output: 20, cacheRead: 0.2 } },
    {
      id: "claude-sonnet-5-6",
      label: "Sonnet 5.6",
      price: { input: 2, output: 10, cacheRead: 0.1 },
    },
    {
      id: "claude-haiku-5-5",
      label: "Haiku 5.5",
      price: { input: 0.1, output: 0.5, long: { over: 100_000, input: 0.5, output: 2.5 } },
    },
  ],
};

const findModel = (provider: Provider, id: string) => MODELS[provider].find((m) => m.id === id);

export const isKnownModel = (provider: Provider, id: string) => !!findModel(provider, id);

export const modelLabel = (provider: Provider, id: string) => findModel(provider, id)?.label ?? id;

export type Tokens = { input: number; output: number; cacheRead?: number; cacheWrite?: number };

/** 답 하나의 요금을 달러로 추정합니다. */
export function estimateCost(provider: Provider, id: string, t: Tokens): number {
  const price = findModel(provider, id)?.price;
  if (!price) return 0;
  const { cacheRead = 0, cacheWrite = 0 } = t;
  const isLong = price.long && t.input + cacheRead + cacheWrite > price.long.over;
  const rate = isLong ? price.long! : price;
  const readRate = isLong ? rate.input : (price.cacheRead ?? rate.input);
  return (
    (t.input * rate.input +
      cacheWrite * rate.input * 1.25 +
      cacheRead * readRate +
      t.output * rate.output) /
    1_000_000
  );
}
