import { askPerson } from "./approve";
import { BLENDER, fromOutside, type ChatEvent, type Run } from "./chat";
import type { Job } from "./cli";

export const REFUSED =
  "사용자가 허락하지 않았습니다. 다시 시도하지 말고 다른 방법을 찾거나 이유를 설명하세요.";

export type Gate = ReturnType<typeof webGate>;

/** 답 하나를 받는 동안 사용자에게 허락을 구하고, 밖에서 온 글을 읽었는지 기억합니다. */
export function webGate({ sawWeb, signal }: Pick<Job, "sawWeb" | "signal">) {
  let outside = sawWeb;
  const always = new Set<string>();
  return {
    async *ask(run: Run): AsyncGenerator<ChatEvent, boolean> {
      const blender = run.app === BLENDER;
      // 다른 앱은 기능마다 따로 허용합니다. 읽기를 허용했다고 보내기까지 허용하지 않습니다.
      const key = `${run.kind}:${run.app}:${blender ? "" : run.title}`;
      // 명령은 하나하나 묻습니다. Blender 코드도 밖에서 온 글을 읽은 뒤에는 하나하나 묻습니다.
      const each = run.kind === "command" || (blender && outside);
      let allowed = !each && always.has(key);
      if (!allowed) {
        yield { type: "activity", text: "확인을 기다리는 중" };
        yield {
          type: "run",
          run: { ...run, state: "asking", each, sawWeb: outside || undefined },
        };
        const decision = await askPerson(run.id, signal);
        allowed = decision !== "no";
        if (decision === "all" && !each) always.add(key);
      }
      yield { type: "run", run: { ...run, state: allowed ? "running" : "denied" } };
      return allowed;
    },
    watch(event: ChatEvent) {
      if (event.type === "run" && fromOutside(event.run)) outside = true;
    },
  };
}
