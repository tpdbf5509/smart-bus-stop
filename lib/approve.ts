export const DECISIONS = ["yes", "all", "no"] as const;
/** all은 이번 답이 끝날 때까지 웹을 계속 허용한다는 뜻입니다. */
export type Decision = (typeof DECISIONS)[number];

const WAIT_MS = 10 * 60_000;

// Next는 API마다 모듈을 따로 읽으므로 한곳에서 함께 봅니다.
const shared = globalThis as { allAiWaiting?: Map<string, (decision: Decision) => void> };
const waiting = (shared.allAiWaiting ??= new Map());

/** 화면에서 답할 때까지 기다립니다. 10분 동안 답이 없거나 멈추면 거절로 봅니다. */
export function askPerson(id: string, signal: AbortSignal): Promise<Decision> {
  return new Promise((resolve) => {
    const finish = (decision: Decision) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", refuse);
      waiting.delete(id);
      resolve(decision);
    };
    const refuse = () => finish("no");
    const timer = setTimeout(refuse, WAIT_MS);
    signal.addEventListener("abort", refuse);
    waiting.set(id, finish);
    if (signal.aborted) refuse();
  });
}

/** 기다리는 물음이 없으면 false입니다. */
export function decide(id: string, decision: Decision): boolean {
  const finish = waiting.get(id);
  finish?.(decision);
  return !!finish;
}
