import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { ChatEvent, ChatRequest } from "./chat";
import { streamFromTool } from "./cli";
import { baseGuide, withGuide } from "./guide";
import { estimateCost, PROVIDER_NAME, type Provider } from "./models";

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
      input: req.messages.map((m) => ({
        role: m.role,
        content: m.images?.length
          ? [
              ...m.images.map((i) => ({
                type: "input_image" as const,
                detail: "auto" as const,
                image_url: `data:${i.mediaType};base64,${i.data}`,
              })),
              { type: "input_text" as const, text: m.content },
            ]
          : m.content,
      })),
      instructions: withGuide(baseGuide({ readOnly: true }), req.guide),
      reasoning: { effort: req.effort },
      max_output_tokens: MAX_OUTPUT_TOKENS,
      store: false,
      stream: true,
    },
    { signal },
  );
  const cost = (usage?: OpenAI.Responses.ResponseUsage | null) =>
    usage &&
    estimateCost("chatgpt", req.model, { input: usage.input_tokens, output: usage.output_tokens });
  for await (const event of stream) {
    switch (event.type) {
      case "response.output_text.delta":
      case "response.refusal.delta":
        yield { type: "delta", text: event.delta };
        break;
      case "response.completed":
        yield {
          type: "done",
          cost: cost(event.response.usage) ?? undefined,
          tokens: event.response.usage?.total_tokens,
        };
        return;
      case "response.incomplete":
        yield {
          type: "done",
          cost: cost(event.response.usage) ?? undefined,
          tokens: event.response.usage?.total_tokens,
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
      system: withGuide(baseGuide({ readOnly: true }), req.guide),
      output_config: { effort: req.effort },
      cache_control: { type: "ephemeral" },
      messages: req.messages.map((m) => ({
        role: m.role,
        content: [
          ...(m.images ?? []).map((i) => ({
            type: "image" as const,
            source: { type: "base64" as const, media_type: i.mediaType, data: i.data },
          })),
          { type: "text" as const, text: m.content },
        ],
      })),
      ...fallback,
    },
    { signal },
  );
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield { type: "delta", text: event.delta.text };
    }
  }
  const { stop_reason, usage } = await stream.finalMessage();
  yield {
    type: "done",
    note:
      stop_reason === "max_tokens" ? TRUNCATED : stop_reason === "refusal" ? REFUSED : undefined,
    cost: estimateCost("claude", req.model, {
      input: usage.input_tokens,
      output: usage.output_tokens,
      cacheRead: usage.cache_read_input_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0,
    }),
    tokens:
      usage.input_tokens +
      usage.output_tokens +
      (usage.cache_read_input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0),
  };
}

/** 내 컴퓨터에서 구독으로 쓰는 중인지 봅니다. 인터넷에 올린 앱에서는 켜지지 않습니다. */
export const usesSubscription = () =>
  process.env.ALL_AI_LOCAL === "1" && process.env.ALL_AI_SOURCE === "subscription";

export function streamAnswer(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  if (usesSubscription()) return streamFromTool(req, signal);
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
