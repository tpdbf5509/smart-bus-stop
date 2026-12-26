"use client";

import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { TextArea } from "@astryxdesign/core/TextArea";
import { useEffect, useState } from "react";
import { MAX_GUIDE_CHARS } from "@/lib/chat";
import { baseGuide } from "@/lib/guide";
import type { Project } from "@/lib/workspace";

/** AI에게 늘 함께 보내는 지침서를 보고 고칩니다. */
export function GuideDialog({
  common,
  project,
  folder,
  web,
  password,
  onClose,
  onSave,
}: {
  common: string;
  project: Project;
  /** 연결한 코드 폴더입니다. 있으면 그 안의 지침서 파일도 고칩니다. */
  folder?: string;
  web: boolean;
  password: string;
  onClose: () => void;
  onSave: (common: string, project: string) => void;
}) {
  const [all, setAll] = useState(common);
  const [own, setOwn] = useState(project.guide ?? "");
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const headers = { "x-app-password": encodeURIComponent(password) };

  useEffect(() => {
    if (!folder) return;
    fetch(`/api/guide?folder=${encodeURIComponent(folder)}`, {
      headers: { "x-app-password": encodeURIComponent(password) },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message);
        setSaved(data);
        setFiles(data);
      })
      .catch((e: Error) => setError(e.message || "폴더의 지침서를 읽지 못했습니다."));
  }, [folder, password]);

  async function save() {
    if (all.length + own.length > MAX_GUIDE_CHARS) {
      return setError(
        `지침서는 모두 합쳐 ${MAX_GUIDE_CHARS.toLocaleString("ko-KR")}자까지 됩니다.`,
      );
    }
    for (const [name, text] of Object.entries(files)) {
      if (text === saved[name]) continue;
      const res = await fetch("/api/guide", {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ folder, name, text }),
      }).catch(() => null);
      if (!res?.ok) {
        const data = await res?.json().catch(() => null);
        return setError(data?.message ?? `${name}를 저장하지 못했습니다.`);
      }
      setSaved((now) => ({ ...now, [name]: text }));
    }
    onSave(all, own);
  }

  return (
    <Dialog
      isOpen
      onOpenChange={(next) => !next && onClose()}
      aria-label="지침서"
      width={680}
      className="finder guide"
      position={{ top: "6vh" }}
      padding={4}
    >
      <h2 className="dialog-title">지침서</h2>
      <p className="note">
        AI가 답할 때마다 먼저 읽는 글입니다. 말투, 답의 길이, 꼭 지킬 점을 적으세요. 길수록 토큰을
        더 씁니다.
      </p>
      <div className="guide-fields">
        <TextArea
          label="모든 대화"
          rows={5}
          placeholder="예: 존댓말로 짧게 답하고, 모르면 모른다고 말하기"
          value={all}
          onChange={setAll}
        />
        <TextArea
          label={`이 프로젝트: ${project.name}`}
          rows={4}
          placeholder="이 프로젝트에서만 쓸 지침"
          value={own}
          onChange={setOwn}
        />
        {Object.keys(files).map((name) => (
          <TextArea
            key={name}
            label={`코드 폴더의 ${name}`}
            description={
              name === "CLAUDE.md"
                ? "Claude가 읽습니다. AGENTS.md가 비어 있으면 ChatGPT도 읽습니다."
                : "ChatGPT가 읽습니다. CLAUDE.md가 비어 있으면 Claude도 읽습니다."
            }
            rows={5}
            value={files[name]}
            onChange={(text) => setFiles((now) => ({ ...now, [name]: text }))}
          />
        ))}
        <details>
          <summary>앱이 함께 보내는 안내 보기</summary>
          <p className="note">
            파일, 웹, 명령 기능이 맞게 움직이도록 앱이 붙이는 글이라 고칠 수 없습니다.
          </p>
          <pre>{baseGuide({ web })}</pre>
          <pre>{baseGuide({ web, dir: folder ?? "(고른 폴더)" })}</pre>
        </details>
      </div>
      {error && (
        <p className="note error" role="status">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <Button label="취소" variant="ghost" size="lg" onClick={onClose} />
        <Button label="저장" variant="primary" size="lg" onClick={() => void save()} />
      </div>
    </Dialog>
  );
}
