import { tmpdir } from "node:os";
import { relative, sep } from "node:path";
import type { ChatEvent, Limit } from "./chat";
import { describeToolError, instructions, openTool, type Job, type Line } from "./cli";
import { diffLines } from "./folder";

const READ = ["Read", "Glob", "Grep"];
const WRITE = ["Edit", "Write"];

const COMMON = [
  "-p",
  ...["--input-format", "stream-json"],
  ...["--output-format", "stream-json", "--verbose"],
  "--strict-mcp-config",
  "--safe-mode",
  "--disable-slash-commands",
  "--no-session-persistence",
];

/** 도구 설명도 질문마다 토큰으로 나갑니다. 채팅에는 파일을 만드는 도구 하나만 줍니다. */
type Allowed = Pick<Job, "coding" | "readOnly">;
const toolsFor = ({ coding, readOnly }: Allowed) =>
  coding ? (readOnly ? READ : [...READ, ...WRITE]) : readOnly ? [] : ["Write"];

const claudeArgs = (job: Job) => [
  ...COMMON,
  "--include-partial-messages",
  ...["--thinking-display", "summarized"],
  ...["--model", job.model],
  ...["--effort", job.effort],
  ...["--system-prompt", instructions(job)],
  // 파일 도구만 켜고, 작업 폴더 밖은 읽지도 쓰지도 못하게 합니다.
  ...["--tools", toolsFor(job).join(",")],
  "--restricted",
  ...["--permission-mode", "acceptEdits"],
  ...["--permission-prompts", "none"],
];

const limit = (minutes: number, used?: number | null, resetsAt?: number): Limit[] =>
  typeof used === "number" ? [{ minutes, used, resetsAt }] : [];

/** 읽고 쓴 토큰을 모두 더합니다. */
const tokensIn = (u: Record<string, number>) =>
  (u.input_tokens ?? 0) +
  (u.output_tokens ?? 0) +
  (u.cache_read_input_tokens ?? 0) +
  (u.cache_creation_input_tokens ?? 0);

/** Claude Code가 보내는 줄을 차례로 읽는 함수를 만듭니다. */
export function claudeReader(job: Allowed & Pick<Job, "dir">) {
  const { dir, coding } = job;
  const short = (path = "") => relative(dir, path).split(sep).join("/");
  const seen = { text: false, thinking: false };

  return (line: Line): ChatEvent[] => {
    if (line.type === "system" && line.subtype === "init") {
      const extra = (line.tools ?? []).filter((t: string) => !toolsFor(job).includes(t));
      if (!extra.length) return [];
      return [
        { type: "error", message: "Claude Code의 다른 도구가 꺼지지 않아 답을 받지 않았습니다." },
      ];
    }

    if (line.type === "stream_event") {
      const { type, content_block: block, delta } = line.event ?? {};
      // 도구를 쓴 뒤 이어지는 글은 문단을 나눕니다.
      if (
        type === "content_block_start" &&
        (block?.type === "text" || block?.type === "thinking")
      ) {
        const kind = block.type as "text" | "thinking";
        const again = seen[kind];
        seen[kind] = true;
        return again ? [{ type: kind === "text" ? "delta" : "thinking", text: "\n\n" }] : [];
      }
      if (delta?.type === "text_delta") return [{ type: "delta", text: delta.text }];
      if (delta?.type === "thinking_delta") return [{ type: "thinking", text: delta.thinking }];
      return [];
    }

    if (line.type === "assistant") {
      return (line.message?.content ?? []).flatMap((block: Line): ChatEvent[] => {
        if (block.type !== "tool_use") return [];
        const { file_path, pattern } = block.input ?? {};
        const path = coding
          ? short(file_path)
          : String(file_path ?? "")
              .split(/[\\/]/)
              .pop();
        const text = {
          Read: `${path} 읽는 중`,
          Edit: `${path} 고치는 중`,
          Write: `${path} 쓰는 중`,
        }[block.name as string];
        return [{ type: "activity", text: text ?? `${pattern ?? "파일"} 찾는 중` }];
      });
    }

    if (line.type === "user") {
      const r = line.tool_use_result;
      if (!coding || !r?.filePath || !Array.isArray(r.structuredPatch)) return [];
      const created = r.type === "create";
      const hunks: { line: number; lines: string[] }[] = created
        ? [diffLines("", r.content ?? "")]
        : r.structuredPatch.map((h: Line) => ({ line: h.newStart, lines: h.lines }));
      return hunks.map((h) => ({ type: "edit", edit: { path: short(r.filePath), created, ...h } }));
    }

    if (line.type === "rate_limit_event") {
      const w = line.rate_limit_info?.unifiedWindows ?? {};
      const limits = [
        ...limit(300, w.five_hour && w.five_hour.utilization * 100, w.five_hour?.resetsAt),
        ...limit(10_080, w.seven_day && w.seven_day.utilization * 100, w.seven_day?.resetsAt),
      ];
      return limits.length ? [{ type: "limits", limits }] : [];
    }

    if (line.type !== "result") return [];
    if (line.is_error) {
      const detail = line.result ?? line.errors?.join(" ") ?? "";
      return [{ type: "error", message: describeToolError("claude", String(detail)) }];
    }
    const note =
      line.stop_reason === "max_tokens"
        ? "답이 길어 중간에 끊겼습니다."
        : line.stop_reason === "refusal"
          ? "이 질문에는 답하지 않았습니다."
          : undefined;
    return [{ type: "done", note, tokens: line.usage && tokensIn(line.usage) }];
  };
}

export async function* runClaude(job: Job): AsyncGenerator<ChatEvent> {
  const content = [
    ...job.images.map((i) => ({
      type: "image",
      source: { type: "base64", media_type: i.mediaType, data: i.data },
    })),
    { type: "text", text: job.prompt },
  ];
  const read = claudeReader(job);
  const lines = openTool("claude", claudeArgs(job), job.dir, job.signal, (send) =>
    send({ type: "user", message: { role: "user", content } }),
  );
  for (;;) {
    const { value, done } = await lines.next();
    if (done) {
      if (!job.signal.aborted) yield { type: "error", message: describeToolError("claude", value) };
      return;
    }
    for (const event of read(value)) {
      yield event;
      if (event.type === "done" || event.type === "error") {
        await lines.return("");
        return;
      }
    }
  }
}

/** /usage와 같은 값을 받습니다. Claude Code가 아직 실험 기능으로 둔 요청이라 바뀔 수 있습니다. */
export async function claudeLimits(signal: AbortSignal): Promise<Limit[]> {
  const lines = openTool("claude", [...COMMON, "--tools", ""], tmpdir(), signal, (send) =>
    send({
      type: "control_request",
      request_id: "limits",
      request: { subtype: "get_usage", skip_behaviors: true },
    }),
  );
  for await (const line of lines) {
    if (line.type !== "control_response") continue;
    const w = line.response?.response?.rate_limits ?? {};
    const at = (text?: string | null) => (text ? Date.parse(text) / 1000 : undefined);
    return [
      ...limit(300, w.five_hour?.utilization, at(w.five_hour?.resets_at)),
      ...limit(10_080, w.seven_day?.utilization, at(w.seven_day?.resets_at)),
    ];
  }
  return [];
}
