import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { home } from "./blender";
import { BLENDER } from "./chat";

/** 사용자가 직접 더한 MCP 연결입니다. target은 켤 명령이나 인터넷 주소입니다. */
export type Connection = {
  id: string;
  name: string;
  target: string;
  /** 명령에는 환경 변수, 주소에는 헤더로 넘깁니다. */
  secrets: Record<string, string>;
};

const isUrl = (target: string) => /^https?:\/\//i.test(target);

export async function readConnections(): Promise<Connection[]> {
  try {
    return JSON.parse(await readFile(/* turbopackIgnore: true */ home("connections.json"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new Error("저장한 연결을 읽지 못했습니다.");
  }
}

/** 열쇠가 들어 있을 수 있어 나만 읽을 수 있는 파일에 둡니다. */
async function save(list: Connection[]) {
  await mkdir(/* turbopackIgnore: true */ home(), { recursive: true, mode: 0o700 });
  const temp = home(`connections.${randomUUID()}.json`);
  await writeFile(/* turbopackIgnore: true */ temp, JSON.stringify(list, null, 2), { mode: 0o600 });
  await rename(/* turbopackIgnore: true */ temp, home("connections.json"));
}

/** "KEY=값"을 한 줄에 하나씩 적은 글을 읽습니다. */
export function parseSecrets(text: string): Record<string, string> {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  return Object.fromEntries(
    lines.map((line) => {
      const [, name, value] = line.match(/^\s*([\w-]+)\s*=\s*(.*?)\s*$/) ?? [];
      if (!name) throw new Error("이름=값 모양으로 한 줄에 하나씩 적어 주세요.");
      return [name, value];
    }),
  );
}

/** 명령을 셸 없이 켤 수 있게 나눕니다. 띄어쓰기가 든 주소는 따옴표로 묶습니다. */
export const splitCommand = (text: string) =>
  [...text.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, plain]) => quoted ?? plain);

function checkTarget(target: string) {
  if (!isUrl(target)) {
    if (!splitCommand(target).length) throw new Error("명령이나 주소를 넣어 주세요.");
    return;
  }
  const { protocol, hostname } = new URL(target);
  if (protocol !== "https:" && !["localhost", "127.0.0.1"].includes(hostname)) {
    throw new Error("인터넷 주소는 https로 시작해야 합니다.");
  }
}

export async function addConnection(name: string, target: string, secrets: string) {
  if (!name.trim() || name.length > 40) throw new Error("이름을 40자 안으로 적어 주세요.");
  if ([BLENDER, "스킬"].includes(name.trim())) throw new Error("다른 이름을 적어 주세요.");
  checkTarget(target.trim());
  const added: Connection = {
    id: randomUUID().slice(0, 8),
    name: name.trim(),
    target: target.trim(),
    secrets: parseSecrets(secrets),
  };
  // 켜지지 않는 연결은 저장하지 않습니다.
  const { tools } = await connect(added);
  await save([...(await readConnections()), added]);
  return { id: added.id, tools: tools.length };
}

export async function removeConnection(id: string) {
  const live = open.get(id);
  open.delete(id);
  await save((await readConnections()).filter((c) => c.id !== id));
  await live?.then(({ client }: Live) => client.close()).catch(() => {});
}

type Live = { client: Client; tools: Awaited<ReturnType<Client["listTools"]>>["tools"] };

// Next는 API마다 모듈을 따로 읽으므로 한곳에서 함께 봅니다. 연결은 앱이 켜진 동안 다시 씁니다.
const shared = globalThis as { allAiConnections?: Map<string, Promise<Live>> };
const open = (shared.allAiConnections ??= new Map());

export function connect(connection: Connection): Promise<Live> {
  const ready = open.get(connection.id);
  if (ready) return ready;
  const live = start(connection);
  open.set(connection.id, live);
  live.catch(() => open.delete(connection.id));
  return live;
}

async function start({ id, name, target, secrets }: Connection): Promise<Live> {
  const client = new Client({ name: "all-ai", version: "0.1.0" });
  const [command, ...args] = splitCommand(target);
  const transport = isUrl(target)
    ? new StreamableHTTPClientTransport(new URL(target), { requestInit: { headers: secrets } })
    : new StdioClientTransport({
        command,
        args,
        // 이 앱의 환경 변수는 넘기지 않고 꼭 필요한 것과 적어 준 것만 넘깁니다.
        env: { ...getDefaultEnvironment(), ...secrets },
        stderr: "ignore",
      });
  client.onclose = () => open.delete(id);
  try {
    // uvx나 npx는 처음 한 번 내려받느라 오래 걸립니다.
    await client.connect(transport, { timeout: 90_000 });
    const { tools } = await client.listTools();
    return { client, tools };
  } catch (error) {
    await client.close().catch(() => {});
    throw new Error(`${name}에 연결하지 못했습니다. (${(error as Error).message.slice(0, 200)})`);
  }
}
