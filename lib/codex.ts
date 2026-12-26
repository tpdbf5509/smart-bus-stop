import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { ChatEvent, Limit } from "./chat";
import { describeToolError, instructions, openTool, type Job, type Line } from "./cli";
import { FOLDER_TOOLS, mediaTypeOf, runFolderTool } from "./folder";

/**
 * Codex에서 끄는 기능입니다. 이름이 바뀌면 Codex가 실행을 거부하므로,
 * 업데이트 뒤에 도구가 몰래 켜지는 일은 없습니다.
 */
const OFF = [
  "shell_tool",
  "unified_exec",
  "view_image",
  "browser_use",
  "computer_use",
  "apps",
  "plugins",
  "hooks",
  "goals",
  "multi_agent",
];

const ARGS = [
  "app-server",
  ...["-c", "mcp_servers={}"],
  ...["-c", 'web_search="disabled"'],
  ...["-c", "project_doc_max_bytes=0"],
  ...OFF.flatMap((name) => ["--disable", name]),
];

/** Codex가 허락하지 않은 일을 하려 할 때 나오는 항목입니다. 보이면 바로 멈춥니다. */
const ACTIONS = [
  "commandExecution",
  "fileChange",
  "mcpToolCall",
  "webSearch",
  "collabAgentToolCall",
];

const IMAGE_TOOL = {
  name: "make_image",
  description:
    "Draw or edit a picture and show it to the user. Images the user attached are passed along. Use only when the user asks for a picture or photo.",
  inputSchema: {
    type: "object",
    properties: { prompt: { type: "string", description: "What to draw, in detail" } },
    required: ["prompt"],
    additionalProperties: false,
  },
};

const hello = {
  id: 1,
  method: "initialize",
  params: {
    clientInfo: { name: "all_ai", title: "all ai", version: "0.1.0" },
    capabilities: { experimentalApi: true, requestAttestation: false },
  },
};

const windowsOf = (r?: Line): Limit[] =>
  [r?.primary, r?.secondary].flatMap((w) =>
    w
      ? [
          {
            minutes: w.windowDurationMins ?? 0,
            used: w.usedPercent,
            resetsAt: w.resetsAt ?? undefined,
          },
        ]
      : [],
  );

const doing = (name: string, args: Record<string, string>) =>
  ({
    list_files: "파일 목록 보는 중",
    search_text: `"${args.text}" 찾는 중`,
    read_file: `${args.path} 읽는 중`,
    edit_file: `${args.path} 고치는 중`,
    write_file: `${args.path} 쓰는 중`,
    make_image: "이미지 그리는 중",
  })[name] ?? "작업 중";

/**
 * 답은 Codex의 앱 연결 방식(app-server)으로 받습니다. 글자가 바로 나오고 사고 과정도 옵니다.
 * 평소에는 Codex의 도구를 모두 빼고 이 앱이 만든 도구만 줍니다. drawing일 때만 이미지 도구가 켜집니다.
 */
export async function* runCodex(job: Job, drawing = false): AsyncGenerator<ChatEvent> {
  const { model, effort, dir, coding, readOnly, temp, signal } = job;
  const allowed = [
    ...(coding ? ["list_files", "search_text", "read_file"] : []),
    ...(readOnly ? [] : ["write_file", "make_image"]),
    ...(coding && !readOnly ? ["edit_file"] : []),
  ];
  const tools = [...FOLDER_TOOLS, IMAGE_TOOL].filter((t) => allowed.includes(t.name));
  let send: (line: Line) => void = () => {};
  const lines = openTool("chatgpt", ARGS, dir, signal, (s) => {
    send = s;
    s(hello);
  });
  let tokens = 0;
  let drawingTokens = 0;
  let drawn = 0;
  const seen = { text: false, thinking: false };

  try {
    for (;;) {
      const { value: line, done } = await lines.next();
      if (done) {
        if (!signal.aborted) yield { type: "error", message: describeToolError("chatgpt", line) };
        return;
      }
      const { id, method, params: p, error } = line;

      if (method && id !== undefined) {
        if (method !== "item/tool/call") {
          send({ id, error: { code: -32601, message: "지원하지 않습니다." } });
          continue;
        }
        const args = p.arguments as Record<string, string>;
        yield { type: "activity", text: doing(p.tool, args) };
        let output: string;
        let success = true;
        try {
          if (!tools.some((t) => t.name === p.tool)) throw new Error("없는 도구입니다.");
          if (p.tool === "make_image") {
            output = "이미지를 만들지 못했습니다.";
            success = false;
            for await (const e of runCodex(
              { ...job, dir: temp, coding: false, prompt: args.prompt },
              true,
            )) {
              if (e.type === "file") {
                output = "이미지를 만들어 사용자에게 보여 줬습니다.";
                success = true;
              }
              if (e.type === "error") output = e.message;
              if (e.type === "done") drawingTokens += e.tokens ?? 0;
              if (e.type === "file" || e.type === "limits") yield e;
            }
          } else {
            const result = await runFolderTool(dir, p.tool, args);
            output = result.output;
            if (coding && result.edit) yield { type: "edit", edit: result.edit };
          }
        } catch (e) {
          output = (e as Error).message;
          success = false;
        }
        send({ id, result: { contentItems: [{ type: "inputText", text: output }], success } });
        continue;
      }

      if (!method) {
        if (error) {
          yield { type: "error", message: describeToolError("chatgpt", String(error.message)) };
          return;
        }
        if (id === 1) {
          send({ method: "initialized" });
          send({
            id: 2,
            method: "thread/start",
            params: {
              model,
              cwd: dir,
              ephemeral: true,
              sandbox: "read-only",
              approvalPolicy: "never",
              environments: [],
              baseInstructions: instructions(job),
              developerInstructions: drawing
                ? "이미지 만들기 도구로 이미지를 한 장만 만드세요. 다른 도구는 쓰지 말고, 만들 수 없으면 이유만 짧게 쓰세요."
                : "주어진 도구만 쓰세요.",
              ...(drawing
                ? {}
                : {
                    isolatedDynamicTools: true,
                    dynamicTools: tools.map((t) => ({ type: "function", ...t })),
                  }),
            },
          });
        }
        if (id === 2) {
          send({
            id: 3,
            method: "turn/start",
            params: {
              threadId: line.result.thread.id,
              effort,
              summary: "detailed",
              input: [
                ...job.images.map((i) => ({ type: "localImage", path: i.path })),
                { type: "text", text: job.prompt, text_elements: [] },
              ],
            },
          });
        }
        continue;
      }

      if (ACTIONS.includes(p?.item?.type)) {
        yield { type: "error", message: "Codex가 답 대신 다른 작업을 하려고 해서 멈췄습니다." };
        return;
      }
      switch (method) {
        case "item/started": {
          const kind = { agentMessage: "text", reasoning: "thinking" }[p.item.type as string] as
            "text" | "thinking" | undefined;
          if (!kind) break;
          if (seen[kind]) yield { type: kind === "text" ? "delta" : "thinking", text: "\n\n" };
          seen[kind] = true;
          break;
        }
        case "item/agentMessage/delta":
          yield { type: "delta", text: p.delta };
          break;
        case "item/reasoning/summaryPartAdded":
          if (p.summaryIndex > 0) yield { type: "thinking", text: "\n\n" };
          break;
        case "item/reasoning/summaryTextDelta":
          yield { type: "thinking", text: p.delta };
          break;
        case "item/completed": {
          const { type, result, savedPath, failure } = p.item;
          if (type !== "imageGeneration") break;
          const data =
            result || (savedPath && (await readFile(savedPath, "base64").catch(() => "")));
          if (!data) {
            yield {
              type: "error",
              message: describeToolError("chatgpt", failure?.message ?? "이미지 만들기 실패"),
            };
            return;
          }
          drawn += 1;
          const name = `이미지${drawn > 1 ? ` ${drawn}` : ""}.${savedPath?.split(".").pop() ?? "png"}`;
          yield { type: "file", file: { name, mediaType: mediaTypeOf(name), data } };
          break;
        }
        case "thread/tokenUsage/updated":
          tokens = p.tokenUsage.total.totalTokens;
          break;
        case "account/rateLimits/updated": {
          const limits = windowsOf(p.rateLimits);
          if (limits.length) yield { type: "limits", limits };
          break;
        }
        case "turn/completed":
          yield p.turn.status === "completed"
            ? { type: "done", tokens: tokens + drawingTokens }
            : { type: "error", message: describeToolError("chatgpt", p.turn.error?.message ?? "") };
          return;
      }
    }
  } finally {
    await lines.return("");
  }
}

export async function codexLimits(signal: AbortSignal): Promise<Limit[]> {
  let send: (line: Line) => void = () => {};
  const lines = openTool("chatgpt", ARGS, tmpdir(), signal, (s) => {
    send = s;
    s(hello);
  });
  for await (const line of lines) {
    if (line.id === 1) {
      send({ method: "initialized" });
      send({ id: 2, method: "account/rateLimits/read" });
    }
    if (line.id === 2) return windowsOf(line.result?.rateLimits);
  }
  return [];
}
