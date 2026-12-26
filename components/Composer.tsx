"use client";

import { Button } from "@astryxdesign/core/Button";
import { ChatComposer, ChatSendButton } from "@astryxdesign/core/Chat";
import { Selector } from "@astryxdesign/core/Selector";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import { Paperclip } from "lucide-react";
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
    <ChatComposer
      className="composer"
      elevation="none"
      value={value}
      onChange={setValue}
      onSubmit={submit}
      status={error ? { type: "error", message: error } : undefined}
      headerActions={
        files.length > 0 &&
        files.map((f, i) => (
          <Token
            key={i}
            label={f.name}
            onRemove={() => setFiles(files.filter((_, j) => j !== i))}
          />
        ))
      }
      input={
        <textarea
          aria-label="질문"
          placeholder={
            collaborate
              ? "ChatGPT가 쓰고 Claude가 검토합니다"
              : targets.length === 2
                ? "두 AI에게 함께 묻기"
                : `${PROVIDER_NAME[targets[0]]}에게 묻기`
          }
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
        />
      }
      footerActions={
        <>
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
          <Button
            variant="ghost"
            size="lg"
            label="파일 첨부"
            icon={<Paperclip size={18} aria-hidden />}
            onClick={() => input.current?.click()}
          />
          {PROVIDERS.map((p) => {
            const on = targets.includes(p);
            // 적어도 한 AI에는 물어야 합니다.
            const fixed = collaborate || (on && targets.length === 1);
            return (
              <span key={p} className="chip">
                <ToggleButton
                  size="lg"
                  label={PROVIDER_NAME[p]}
                  tooltip={
                    collaborate
                      ? "협업에는 두 AI가 모두 필요합니다"
                      : fixed
                        ? "적어도 한 AI에게는 물어야 합니다"
                        : on
                          ? `${PROVIDER_NAME[p]} 빼기`
                          : `${PROVIDER_NAME[p]}에게도 묻기`
                  }
                  icon={<ProviderIcon provider={p} size={18} />}
                  isPressed={on}
                  onPressedChange={() =>
                    !fixed &&
                    setPicked(PROVIDERS.filter((x) => (x === p ? !on : picked.includes(x))))
                  }
                />
                {on && (
                  <Selector
                    label={`${PROVIDER_NAME[p]} 모델`}
                    isLabelHidden
                    size="lg"
                    variant="ghost"
                    placement="above"
                    options={MODELS[p].map((m) => ({ value: m.id, label: m.label }))}
                    value={models[p]}
                    onChange={(id) => onModel(p, id)}
                  />
                )}
              </span>
            );
          })}
        </>
      }
      sendButton={
        <ChatSendButton
          isStopShown={busy}
          isDisabled={!busy && !value.trim()}
          onSend={submit}
          onStop={onStop}
        />
      }
    />
  );
}
