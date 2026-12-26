import { randomUUID } from "node:crypto";
import { askBlender } from "./blender";
import { BLENDER, type ChatEvent, type Run } from "./chat";
import type { Job } from "./cli";
import { connect, readConnections } from "./connections";
import { REFUSED, type Gate } from "./gate";
import { listSkills, readSkill } from "./skills";

/** Claude 계정에 연결해 둔 앱을 켜는 이름입니다. */
export const ACCOUNT = "account";

const MAX_RESULT = 60_000;

type Picture = { mediaType: string; data: string };
type Args = Record<string, any>;
export type AppResult = { text: string; images?: Picture[]; ok?: boolean };

/** 두 AI에 똑같이 주는 앱 도구입니다. */
export type AppTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** 화면에 보일 앱 이름입니다. */
  app: string;
  title: (args: Args) => string;
  /** 허락을 구할 때 보여 줄 글입니다. 없으면 묻지 않고 실행합니다. */
  ask?: (args: Args) => string;
  run: (args: Args, signal: AbortSignal) => Promise<AppResult>;
};

const text = (description: string) => ({ type: "string", description });
const schema = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const LOOK: AppTool = {
  name: "blender_look",
  description:
    "See the open Blender scene: objects, materials, settings and a picture of the 3D viewport. Use it before changing a scene and again afterwards to check the result.",
  inputSchema: schema({}),
  app: BLENDER,
  title: () => "장면 보기",
  run: async (_, signal) => {
    const { ok, text, image } = await askBlender({ op: "look" }, signal);
    return { ok, text, images: image ? [{ mediaType: "image/png", data: image }] : [] };
  },
};

const WORK: AppTool = {
  name: "blender_run",
  description:
    "Run Python (bpy) in the open Blender to model, edit, animate, render, open or save. The user must approve the code, so do one meaningful step per call and keep the code readable. print() what you need to know. Only touch files the user asked for. Do not start modal operators or endless loops.",
  inputSchema: schema({
    title: text("What this step does, in the user's language, under 40 characters"),
    code: text("Python code"),
  }),
  app: BLENDER,
  title: ({ title }) => String(title).slice(0, 80),
  ask: ({ code }) => String(code),
  run: async ({ code, title }, signal) =>
    askBlender({ op: "run", code: String(code), title: String(title) }, signal),
};

async function skillTool(ids: string[], folder?: string): Promise<AppTool[]> {
  const skills = (await listSkills(folder)).filter((s) => ids.includes(s.id));
  if (!skills.length) return [];
  return [
    {
      name: "use_skill",
      description: `Read a skill: instructions the user saved for a kind of task. When one fits the request, read it first and follow it. Skills:\n${skills
        .map((s) => `- ${s.id}: ${s.description}`)
        .join("\n")}`,
      inputSchema: schema(
        {
          id: { type: "string", enum: skills.map((s) => s.id) },
          file: text("Another file of the skill to read. Leave out for the instructions."),
        },
        ["id"],
      ),
      app: "스킬",
      title: ({ id, file }) =>
        [skills.find((s) => s.id === id)?.name ?? id, file].filter(Boolean).join(" / "),
      run: async ({ id, file }) => {
        if (!skills.some((s) => s.id === id)) throw new Error("없는 스킬입니다.");
        return { text: await readSkill(id, file || undefined, folder) };
      },
    },
  ];
}

async function connectionTools(ids: string[]): Promise<AppTool[]> {
  const chosen = (await readConnections()).filter((c) => ids.includes(c.id));
  const all = await Promise.all(
    chosen.map(async (connection) => {
      const { tools } = await connect(connection);
      return tools.map((tool): AppTool => ({
        name: `c${connection.id}_${tool.name}`.replace(/[^\w-]/g, "_").slice(0, 60),
        description: `[${connection.name}] ${tool.description ?? tool.name}`.slice(0, 2000),
        inputSchema: tool.inputSchema,
        app: connection.name,
        title: () => tool.title ?? tool.name,
        // 읽기만 한다는 표시는 연결한 프로그램이 스스로 단 것이라 믿지 않고 모두 묻습니다.
        ask: (args) => JSON.stringify(args, null, 2),
        run: async (args, signal) => {
          const { client } = await connect(connection);
          const result = await client.callTool({ name: tool.name, arguments: args }, undefined, {
            signal,
            timeout: 10 * 60_000,
          });
          const content = (result.content ?? []) as Record<string, string>[];
          return {
            ok: !result.isError,
            text: content
              .map((c) => (c.type === "text" ? c.text : c.type === "image" ? "" : `[${c.type}]`))
              .join("\n"),
            images: content
              .filter((c) => c.type === "image")
              .map((c) => ({ mediaType: c.mimeType, data: c.data })),
          };
        },
      }));
    }),
  );
  return all.flat();
}

/** 고른 앱의 도구를 모읍니다. 지시만 하는 AI에게는 보는 도구만 줍니다. */
export async function appTools(
  apps: string[],
  { folder, readOnly }: { folder?: string; readOnly: boolean },
): Promise<AppTool[]> {
  const after = (kind: string) =>
    apps.filter((app) => app.startsWith(kind)).map((app) => app.slice(kind.length));
  const [skills, connections] = await Promise.all([
    skillTool(after("skill:"), folder),
    readOnly ? [] : connectionTools(after("mcp:")),
  ]);
  return [
    ...(apps.includes("blender") ? (readOnly ? [LOOK] : [LOOK, WORK]) : []),
    ...skills,
    ...connections,
  ];
}

/** 필요하면 허락을 구하고 도구를 실행합니다. 화면에 한 일을 남깁니다. */
export async function* useAppTool(
  tools: AppTool[],
  name: string,
  args: Args,
  gate: Gate,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent, AppResult & { ok: boolean }> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { ok: false, text: "없는 도구입니다." };
  const run: Run = {
    id: randomUUID(),
    kind: "app",
    app: tool.app,
    title: tool.title(args),
    text: tool.ask?.(args) ?? "",
    state: "running",
  };
  if (tool.ask) {
    if (!(yield* gate.ask(run))) return { ok: false, text: REFUSED };
  } else {
    yield { type: "run", run };
  }
  yield { type: "activity", text: `${tool.app} 작업 중` };
  let result: AppResult;
  try {
    result = await tool.run(args, signal);
  } catch (error) {
    result = { ok: false, text: (error as Error).message };
  }
  const { ok = true, images } = result;
  const output = result.text.slice(0, MAX_RESULT);
  const event: ChatEvent = {
    type: "run",
    run: { ...run, state: ok ? "done" : "failed", output: output.slice(0, 8000) || undefined },
  };
  gate.watch(event);
  yield event;
  return { ok, images, text: output || "끝났습니다." };
}
