import { memo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** AI가 쓴 마크다운입니다. */
export const Text = memo(function Text({ children }: { children: string }) {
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
