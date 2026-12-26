"use client";

import { Button } from "@astryxdesign/core/Button";
import { Download, Eye } from "lucide-react";
import { useState } from "react";
import type { Edit, OutputFile } from "@/lib/chat";

async function download({ name, mediaType, data }: OutputFile) {
  const blob = await (await fetch(`data:${mediaType};base64,${data}`)).blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

const PREVIEW = /\.(html?|svg)$/i;

/** 만든 화면을 앱과 떼어 놓은 칸에서 보여 줍니다. 인터넷에는 연결되지 않습니다. */
function Preview({ file }: { file: OutputFile }) {
  const [open, setOpen] = useState(false);
  const page = () => {
    const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
    const rule =
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:";
    return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${rule}">${new TextDecoder().decode(bytes)}`;
  };
  return (
    <>
      <Button
        label={open ? "미리보기 닫기" : "미리보기"}
        icon={<Eye size={16} aria-hidden />}
        onClick={() => setOpen(!open)}
      />
      {open && <iframe title={`${file.name} 미리보기`} sandbox="allow-scripts" srcDoc={page()} />}
    </>
  );
}

/** AI가 만든 그림과 파일입니다. */
export function Files({ files }: { files: OutputFile[] }) {
  return (
    <div className="files">
      {files.map((file, i) => (
        <div key={i}>
          {file.mediaType.startsWith("image/") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:${file.mediaType};base64,${file.data}`} alt={file.name} />
          )}
          <Button
            label={`${file.name} 내려받기`}
            icon={<Download size={16} aria-hidden />}
            onClick={() => download(file)}
          />
          {PREVIEW.test(file.name) && <Preview file={file} />}
        </div>
      ))}
    </div>
  );
}

function Diff({ line, lines }: Edit) {
  let next = line;
  return (
    <div className="diff">
      {lines.map((text, i) => {
        const sign = text[0];
        const kind = sign === "+" ? "added" : sign === "-" ? "removed" : undefined;
        return (
          <div key={i} className={kind}>
            <span>{sign === "-" ? "" : next++}</span>
            <code>{text}</code>
          </div>
        );
      })}
    </div>
  );
}

/** 고친 파일과 줄입니다. 가장 최근에 고친 곳이 펼쳐집니다. */
export function Edits({ edits }: { edits: Edit[] }) {
  const lineOf = ({ line, lines }: Edit) =>
    line +
    Math.max(
      0,
      lines.findIndex((l) => l[0] !== " "),
    );
  const count = (edit: Edit, sign: string) => edit.lines.filter((l) => l[0] === sign).length;
  return (
    <div className="edits">
      <h4>고친 곳 {edits.length}</h4>
      {edits.map((edit, i) => (
        <details key={i} open={i === edits.length - 1}>
          <summary>
            <b>{edit.path}</b>
            <span>{edit.created ? "새 파일" : `${lineOf(edit)}번째 줄`}</span>
            <span className="added">+{count(edit, "+")}</span>
            <span className="removed">-{count(edit, "-")}</span>
          </summary>
          <Diff {...edit} />
        </details>
      ))}
    </div>
  );
}
