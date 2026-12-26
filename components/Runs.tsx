"use client";

import { Button } from "@astryxdesign/core/Button";
import { Globe, Plug, SquareTerminal } from "lucide-react";
import type { Decision } from "@/lib/approve";
import { BLENDER, type Run } from "@/lib/chat";

const STATE: Record<Run["state"], string> = {
  asking: "확인하지 않음",
  running: "하는 중",
  done: "끝남",
  failed: "실패",
  denied: "거절함",
};

function Ask({ run, onDecide }: { run: Run; onDecide: (id: string, answer: Decision) => void }) {
  const { kind, app, title } = run;
  const command = kind === "command";
  const blender = app === BLENDER;
  return (
    <div
      className="ask"
      role="group"
      aria-label={app ? `${app} 사용 확인` : command ? "명령 실행 확인" : "웹 사용 확인"}
    >
      <h4>
        {app
          ? `${app}: ${title}`
          : command
            ? "이 명령을 실행할까요?"
            : "웹에서 이걸 찾거나 열까요?"}
      </h4>
      <pre>{run.text}</pre>
      <p className="note">
        {blender
          ? "이 파이썬 코드를 Blender에서 실행할까요? 내 컴퓨터의 파일에도 손댈 수 있으니 모르는 내용이면 거절하세요."
          : app
            ? "이 앱에 위 내용을 넘겨 실행할까요? 보내기나 지우기는 되돌리지 못할 수 있습니다."
            : command
              ? "내 컴퓨터에서 실제로 실행됩니다. 작업 폴더에서 시작하지만 폴더 밖에도 영향을 줄 수 있습니다. 모르는 명령이면 거절하세요."
              : "이 글이 인터넷으로 나갑니다. 비밀번호나 공개하면 안 되는 코드가 없는지 봐 주세요."}
      </p>
      {(command || app) && run.sawWeb && (
        <p className="note error">
          AI가 이 대화에서 웹이나 다른 앱의 글을 읽었습니다. 거기에 적힌 지시를 따라 하는 일일 수
          있으니 더 살펴봐 주세요.
        </p>
      )}
      <div className="card-actions">
        <Button label="거절" onClick={() => onDecide(run.id, "no")} />
        <Button
          label={command || blender ? "실행" : "허용"}
          variant="primary"
          onClick={() => onDecide(run.id, "yes")}
        />
        {!run.each && (
          <Button
            label={app && !blender ? "이번 답에서 이 기능 계속 허용" : "이번 답에서 계속 허용"}
            variant="ghost"
            onClick={() => onDecide(run.id, "all")}
          />
        )}
      </div>
    </div>
  );
}

/** AI가 실행한 명령과 웹에서 본 것입니다. */
export function Runs({
  runs,
  streaming,
  onDecide,
}: {
  runs: Run[];
  streaming: boolean;
  onDecide: (id: string, answer: Decision) => void;
}) {
  return (
    <div className="runs">
      {runs.map((run) => {
        if (run.state === "asking" && streaming) {
          return <Ask key={run.id} run={run} onDecide={onDecide} />;
        }
        const Icon = { command: SquareTerminal, web: Globe, app: Plug }[run.kind];
        const label = run.app ? `${run.app}: ${run.title}` : run.text;
        const title = (
          <>
            <Icon size={15} aria-hidden />
            {/^https?:\/\/\S+$/.test(run.text) ? (
              <a href={run.text} target="_blank" rel="noreferrer">
                {run.text}
              </a>
            ) : run.kind === "command" ? (
              <code>{run.text}</code>
            ) : (
              <b>{label}</b>
            )}
            <span>{STATE[!streaming && run.state === "running" ? "asking" : run.state]}</span>
          </>
        );
        // 앱에서 한 일은 넘긴 내용도 함께 펼쳐 볼 수 있습니다.
        const detail = [run.app && run.text, run.output].filter(Boolean).join("\n\n");
        return detail ? (
          <details key={run.id}>
            <summary>{title}</summary>
            <pre>{detail}</pre>
          </details>
        ) : (
          <div key={run.id} className="run">
            {title}
          </div>
        );
      })}
    </div>
  );
}
