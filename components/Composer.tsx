"use client";

import { Paperclip, SendHorizontal, Square, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { MAX_ATTACHMENTS, readAttachment } from "@/lib/attach";
import type { Attachment } from "@/lib/chat";
import { MODELS, PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { ProviderIcon } from "./ProviderIcon";

export function Composer({
  busy,
  collaborate,
  models,
  onModel,
  onSend,
  onStop,
}: {
  busy: boolean;
  collaborate: boolean;
  models: Record<Provider, string>;
  onModel: (provider: Provider, id: string) => void;
  onSend: (prompt: string, targets: Provider[], attachments: Attachment[]) => void;
  onStop: () => void;
}) {
  const [value, setValue] = useState("");
  const [picked, setPicked] = useState<Provider[]>(PROVIDERS);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  // 협업에는 두 모델이 모두 필요합니다.
  const targets = collaborate ? PROVIDERS : picked;

  function submit() {
    const prompt = value.trim();
    if (!prompt || busy) return;
    onSend(prompt, targets, files);
    setValue("");
    setFiles([]);
    setError(undefined);
  }

  function onKeyDown(e: KeyboardEvent) {
    // 한글을 조합하는 중의 Enter는 보내기로 보지 않습니다.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // 휴대폰에서는 Enter로 줄을 바꿉니다.
    if (matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    submit();
  }

  async function attach(list: File[]) {
    setError(undefined);
    const results = await Promise.allSettled(list.map(readAttachment));
    const added = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) setError((failed.reason as Error).message);
    if (files.length + added.length > MAX_ATTACHMENTS) {
      setError(`파일은 한 번에 ${MAX_ATTACHMENTS}개까지 넣을 수 있습니다.`);
    }
    setFiles((now) => [...now, ...added].slice(0, MAX_ATTACHMENTS));
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {(files.length > 0 || error) && (
        <div className="files">
          {files.map((f, i) => (
            <span key={i} className="file">
              <span className="clip">{f.name}</span>
              <button
                type="button"
                aria-label={`${f.name} 빼기`}
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          ))}
          {error && (
            <span className="note error" role="alert">
              {error}
            </span>
          )}
        </div>
      )}
      <textarea
        aria-label="질문"
        placeholder={
          collaborate
            ? "두 AI가 답한 뒤 ChatGPT가 정리합니다"
            : targets.length === 2
              ? "두 AI에게 함께 묻기"
              : `${PROVIDER_NAME[targets[0]]}에게 묻기`
        }
        rows={1}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="composer-row">
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            void attach([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="btn plain"
          aria-label="파일 첨부"
          onClick={() => input.current?.click()}
        >
          <Paperclip size={18} aria-hidden />
        </button>
        {PROVIDERS.map((p) => {
          const on = targets.includes(p);
          return (
            <span key={p} className={on ? "chip" : "chip off"}>
              <button
                type="button"
                aria-pressed={on}
                title={on ? `${PROVIDER_NAME[p]} 빼기` : `${PROVIDER_NAME[p]}에게도 묻기`}
                // 적어도 한 모델에는 물어야 합니다.
                disabled={collaborate || (on && targets.length === 1)}
                onClick={() =>
                  setPicked(PROVIDERS.filter((x) => (x === p ? !on : picked.includes(x))))
                }
              >
                <ProviderIcon provider={p} size={18} />
                {PROVIDER_NAME[p]}
              </button>
              <select
                aria-label={`${PROVIDER_NAME[p]} 모델`}
                value={models[p]}
                onChange={(e) => onModel(p, e.target.value)}
              >
                {MODELS[p].map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </span>
          );
        })}
        {busy ? (
          <button type="button" className="btn primary send" aria-label="멈추기" onClick={onStop}>
            <Square size={18} aria-hidden />
          </button>
        ) : (
          <button className="btn primary send" aria-label="보내기" disabled={!value.trim()}>
            <SendHorizontal size={20} aria-hidden />
          </button>
        )}
      </div>
    </form>
  );
}
