import { tmpdir } from "node:os";
import { relative, sep } from "node:path";
import type { ChatEvent, Limit, Run } from "./chat";
import { describeToolError, instructions, openTool, type Job, type Line } from "./cli";
import { diffLines } from "./folder";
import { REFUSED, webGate } from "./gate";
import { MAX_OUTPUT } from "./run";

const READ = ["Read", "Glob", "Grep"];
const WRITE = ["Edit", "Write"];
/** Windows에서는 Claude Code가 둘 가운데 쓸 수 있는 것만 켭니다. */
const SHELL = ["Bash", "PowerShell"];
const WEB = ["WebSearch", "WebFetch"];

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
type Allowed = Pick<Job, "coding" | "readOnly" | "web">;
const toolsFor = ({ coding, readOnly, web }: Allowed) => [
  ...(coding ? READ : []),
  ...(readOnly ? [] : coding ? [...WRITE, ...SHELL] : ["Write"]),
  ...(web ? WEB : []),
];

/**
 * 명령은 늘 사용자에게 묻습니다. 웹은 코드 폴더를 연결했을 때만 묻습니다.
 * 코드 내용이 주소나 검색어에 섞여 나가지 않게 하려는 것입니다.
 */
const rules = ({ coding }: Allowed) =>
  JSON.stringify({
    permissions: { ask: coding ? [...SHELL, ...WEB] : SHELL, allow: coding ? [] : WEB },
  });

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
  ...["--permission-prompt-tool", "stdio"],
  ...["--settings", rules(job)],
];

const limit = (minutes: number, used?: number | null, resetsAt?: number): Limit[] =>
  typeof used === "number" ? [{ minutes, used, resetsAt }] : [];

/** 읽고 쓴 토큰을 모두 더합니다. */
const tokensIn = (u: Record<string, number>) =>
  (u.input_tokens ?? 0) +
  (u.output_tokens ?? 0) +
  (u.cache_read_input_tokens ?? 0) +
  (u.cache_creation_input_tokens ?? 0);

function runOf(name: string, input: Record<string, string>, id: string): Run | undefined {
  if (SHELL.includes(name)) return { id, kind: "command", text: input.command, state: "running" };
  if (!WEB.includes(name)) return undefined;
  return { id, kind: "web", text: input.url ?? input.query, state: "running" };
}

/** Claude Code가 보내는 줄을 차례로 읽는 함수를 만듭니다. */
export function claudeReader(job: Allowed & Pick<Job, "dir">) {
  const { dir, coding } = job;
  /** 결과를 기다리는 명령과 웹 열기입니다. */
  const runs = new Map<string, Run>();
  const short = (path = "") => relative(dir, path).split(sep).join("/");
  const seen = { text: false, thinking: false };

  const read = (line: Line): ChatEvent[] => {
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
        const run = runOf(block.name, block.input ?? {}, block.id);
        if (run) {
          const activity: ChatEvent = {
            type: "activity",
            text: run.kind === "web" ? "웹에서 찾는 중" : "명령 실행 중",
          };
          // 폴더를 연결했을 때와 명령은 사용자에게 물을 때 기록합니다.
          if (run.kind === "command" || coding) return [activity];
          runs.set(block.id, run);
          return [activity, { type: "run", run }];
        }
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
      const done = (Array.isArray(line.message?.content) ? line.message.content : []).flatMap(
        (block: Line): ChatEvent[] => {
          const run = runs.get(block.tool_use_id);
          if (!run || run.state === "denied") return [];
          const text = Array.isArray(block.content)
            ? block.content.map((c: Line) => c.text ?? "").join("\n")
            : String(block.content ?? "");
          return [
            {
              type: "run",
              run: {
                ...run,
                state: block.is_error ? "failed" : "done",
                // 웹 글은 길어서 화면에 남기지 않습니다.
                output: run.kind === "command" ? text.slice(-MAX_OUTPUT) : undefined,
              },
            },
          ];
        },
      );
      if (done.length) return done;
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
  return { read, runs };
}

export async function* runClaude(job: Job): AsyncGenerator<ChatEvent> {
  const content = [
    ...job.images.map((i) => ({
      type: "image",
      source: { type: "base64", media_type: i.mediaType, data: i.data },
    })),
    { type: "text", text: job.prompt },
  ];
  const { read, runs } = claudeReader(job);
  let send: (line: Line) => void = () => {};
  const lines = openTool("claude", claudeArgs(job), job.dir, job.signal, (s) => {
    send = s;
    s({ type: "user", message: { role: "user", content } });
  });
  const gate = webGate(job);
  for (;;) {
    const { value, done } = await lines.next();
    if (done) {
      if (!job.signal.aborted) yield { type: "error", message: describeToolError("claude", value) };
      return;
    }
    if (value.type === "control_request") {
      const { request_id, request } = value;
      const run =
        request.subtype === "can_use_tool" &&
        runOf(request.tool_name, request.input, request.tool_use_id);
      // 명령과 웹 말고 허락을 구하는 일은 폴더 밖이나 .git을 건드리는 일이라 모두 거절합니다.
      const allowed = run ? yield* gate.ask(run) : false;
      if (run) runs.set(run.id, { ...run, state: allowed ? "running" : "denied" });
      // 화면에서 확인한 명령만 넘깁니다. 뒤에서 계속 켜 두는 선택 등은 뺍니다.
      const input = run && run.kind === "command" ? { command: run.text } : request.input;
      send({
        type: "control_response",
        response: {
          subtype: "success",
          request_id,
          response: allowed
            ? { behavior: "allow", updatedInput: input }
            : { behavior: "deny", message: REFUSED },
        },
      });
      continue;
    }
    for (const event of read(value)) {
      gate.watch(event);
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
