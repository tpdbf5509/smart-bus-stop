import { memo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Answer } from "@/lib/chat";
import { PROVIDER_NAME, type Provider } from "@/lib/models";

const Text = memo(function Text({ children }: { children: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      // 답 속 이미지는 외부 주소로 요청을 보내므로 불러오지 않습니다.
      disallowedElements={["img"]}
      components={{
        a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      }}
    >
      {children}
    </Markdown>
  );
});

export function AnswerView({
  provider,
  answer,
  onRetry,
}: {
  provider: Provider;
  answer: Answer;
  onRetry?: () => void;
}) {
  const failed = answer.status === "error" || answer.status === "stopped";
  return (
    <article
      className="answer"
      data-provider={provider}
      aria-label={`${PROVIDER_NAME[provider]} 답`}
      aria-busy={answer.status === "streaming"}
    >
      {answer.text && <Text>{answer.text}</Text>}
      {answer.status === "streaming" && !answer.text && <p className="note">생각하는 중입니다</p>}
      {answer.note && (
        <p className={answer.status === "error" ? "note error" : "note"} role="status">
          {answer.note}
        </p>
      )}
      {failed && onRetry && (
        <button className="quiet" onClick={onRetry}>
          다시 받기
        </button>
      )}
    </article>
  );
}
