import { askPerson } from "./approve";
import type { ChatEvent, Run } from "./chat";
import type { Job } from "./cli";

export const REFUSED =
  "사용자가 허락하지 않았습니다. 다시 시도하지 말고 다른 방법을 찾거나 이유를 설명하세요.";

/** 답 하나를 받는 동안 사용자에게 허락을 구하고, 웹을 읽었는지 기억합니다. */
export function webGate({ sawWeb, signal }: Pick<Job, "sawWeb" | "signal">) {
  let web = sawWeb;
  let always = false;
  return {
    async *ask(run: Run): AsyncGenerator<ChatEvent, boolean> {
      let allowed = run.kind === "web" && always;
      if (!allowed) {
        yield { type: "activity", text: "확인을 기다리는 중" };
        yield { type: "run", run: { ...run, state: "asking", sawWeb: web || undefined } };
        const decision = await askPerson(run.id, signal);
        allowed = decision !== "no";
        // 명령은 하나하나 물어야 하므로 계속 허용은 웹에만 씁니다.
        if (decision === "all" && run.kind === "web") always = true;
      }
      yield { type: "run", run: { ...run, state: allowed ? "running" : "denied" } };
      return allowed;
    },
    watch(event: ChatEvent) {
      if (event.type === "run" && event.run.kind === "web") web = true;
    },
  };
}
