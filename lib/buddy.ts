import type { Answer } from "./chat";
import { providerOf, type Provider } from "./models";
import type { Workspace } from "./workspace";

type Found = { key: string; answer: Answer };

function answersOf(ws: Workspace, provider: Provider): Found[] {
  return ws.chats.flatMap((chat) =>
    chat.turns.flatMap((turn) =>
      Object.entries(turn.answers)
        .filter(([, answer]) => providerOf(answer.model) === provider)
        .map(([slot, answer]) => ({ key: `${chat.id}:${turn.id}:${slot}`, answer })),
    ),
  );
}

const isAsking = ({ runs }: Answer) => !!runs?.some((run) => run.state === "asking");

/** 이 AI가 지금 쓰고 있는 답입니다. 여러 개면 사용자를 기다리는 답을 먼저 고릅니다. */
export function busyAnswer(ws: Workspace, provider: Provider): Found | undefined {
  const busy = answersOf(ws, provider).filter(({ answer }) => answer.status === "streaming");
  return busy.find(({ answer }) => isAsking(answer)) ?? busy[0];
}

export const findAnswer = (ws: Workspace, provider: Provider, key: string) =>
  answersOf(ws, provider).find((found) => found.key === key)?.answer;

/** 캐릭터의 말풍선입니다. 성공은 고치거나 만들거나 실행한 일이 모두 잘됐을 때만 씁니다. */
export function lineOf(answer: Answer): string {
  const { status, text, activity, note, runs = [], edits, files } = answer;
  if (status === "error") return "문제가 생겼어요";
  if (status === "stopped") return "멈췄어요";
  if (status === "streaming") {
    if (isAsking(answer)) return "확인해 주세요!";
    if (activity) return "작업 중...";
    return text ? "답을 쓰고 있어요..." : "생각 중이에요...";
  }
  if (runs.some((run) => run.state === "failed")) return "끝났는데 실패한 게 있어요";
  const worked =
    edits?.length ||
    files?.length ||
    runs.some(
      (r) => (r.kind === "command" || (r.kind === "app" && r.app !== "스킬")) && r.state === "done",
    );
  return worked && !note ? "성공이에요!" : "다 했어요!";
}
