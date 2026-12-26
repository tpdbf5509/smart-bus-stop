import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { ChatEvent, ChatRequest } from "./chat";
import { PROVIDER_NAME, type Provider } from "./models";

const MAX_OUTPUT_TOKENS = 32_000;
const TRUNCATED = "답이 길어 중간에 끊겼습니다.";
const REFUSED = "이 질문에는 답하지 않았습니다.";

export const API_KEY_ENV: Record<Provider, string> = {
  chatgpt: "OPENAI_API_KEY",
  claude: "ANTHROPIC_API_KEY",
};

async function* streamChatGPT(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  const client = new OpenAI();
  const stream = await client.responses.create(
    {
      model: req.model,
      input: req.messages,
      max_output_tokens: MAX_OUTPUT_TOKENS,
      store: false,
      stream: true,
    },
    { signal },
  );
  for await (const event of stream) {
    switch (event.type) {
      case "response.output_text.delta":
      case "response.refusal.delta":
        yield { type: "delta", text: event.delta };
        break;
      case "response.completed":
        yield { type: "done" };
        return;
      case "response.incomplete":
        yield {
          type: "done",
          note:
            event.response.incomplete_details?.reason === "max_output_tokens" ? TRUNCATED : REFUSED,
        };
        return;
      case "response.failed":
      case "error":
        console.error("OpenAI stream failed", event);
        yield { type: "error", message: "ChatGPT가 답을 끝내지 못했습니다. 다시 시도해 주세요." };
        return;
    }
  }
}

async function* streamClaude(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  const client = new Anthropic();
  // Haiku는 서버 쪽 대체 모델을 지원하지 않습니다.
  const fallback = req.model.startsWith("claude-haiku")
    ? {}
    : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
  const stream = client.beta.messages.stream(
    {
      model: req.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      cache_control: { type: "ephemeral" },
      messages: req.messages,
      ...fallback,
    },
    { signal },
  );
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield { type: "delta", text: event.delta.text };
    }
  }
  const { stop_reason } = await stream.finalMessage();
  if (stop_reason === "max_tokens") yield { type: "done", note: TRUNCATED };
  else if (stop_reason === "refusal") yield { type: "done", note: REFUSED };
  else yield { type: "done" };
}

export function streamAnswer(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  return req.provider === "chatgpt" ? streamChatGPT(req, signal) : streamClaude(req, signal);
}

/** SDK 오류를 사용자가 바로 조치할 수 있는 문장으로 바꿉니다. */
export function describeError(provider: Provider, error: unknown): string {
  const name = PROVIDER_NAME[provider];
  if (error instanceof OpenAI.APIError && error.code === "insufficient_quota") {
    return "OpenAI API 잔액이 부족합니다. OpenAI 결제 설정을 확인해 주세요.";
  }
  const status =
    error instanceof OpenAI.APIError || error instanceof Anthropic.APIError
      ? error.status
      : undefined;
  switch (status) {
    case 401:
      return `${name} API 키가 올바르지 않습니다. ${API_KEY_ENV[provider]} 값을 확인해 주세요.`;
    case 402:
      return `${name} API 결제 상태를 확인해 주세요.`;
    case 403:
    case 404:
      return `이 API 키로는 선택한 ${name} 모델을 쓸 수 없습니다.`;
    case 400:
      return `${name}에서 요청을 받지 않았습니다. API 잔액과 모델 설정을 확인해 주세요.`;
    case 429:
      return `${name} 사용 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.`;
    default:
      return `${name}에 연결하지 못했습니다. 다시 시도해 주세요.`;
  }
}
