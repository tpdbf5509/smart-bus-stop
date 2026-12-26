"use client";

import { Button } from "@astryxdesign/core/Button";
import { ChatComposer, ChatSendButton } from "@astryxdesign/core/Chat";
import { IconButton } from "@astryxdesign/core/IconButton";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import { ArrowRightLeft, FolderOpen, Globe, Paperclip, Pause } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { MAX_ATTACHMENTS, readAttachment } from "@/lib/attach";
import type { Attachment } from "@/lib/chat";
import { PROVIDER_NAME, PROVIDERS, type Effort, type Efforts, type Provider } from "@/lib/models";
import type { Mode, Roles } from "@/lib/workspace";
import { ModelMenu } from "./ModelMenu";
import { ProviderIcon } from "./ProviderIcon";

export function Composer({
  busy,
  mode,
  roles,
  onRoles,
  web,
  onWeb,
  canFolder,
  folder,
  onFolder,
  models,
  onModel,
  efforts,
  onEffort,
  onSend,
  onStop,
  onPause,
  pausing,
}: {
  busy: boolean;
  mode: Mode;
  roles: Roles;
  onRoles: (roles: Roles) => void;
  /** 웹 검색과 링크 열기를 켰는지 나타냅니다. */
  web: boolean;
  onWeb: (on: boolean) => void;
  /** 내 컴퓨터의 폴더와 웹을 쓸 수 있는지 나타냅니다. */
  canFolder: boolean;
  /** 코드 수정을 맡길 폴더입니다. */
  folder?: string;
  onFolder: () => void;
  models: Record<Provider, string>;
  onModel: (provider: Provider, id: string) => void;
  efforts: Efforts;
  onEffort: (model: string, effort: Effort) => void;
  onSend: (prompt: string, targets: Provider[], attachments: Attachment[]) => void;
  onStop: () => void;
  /** 두 AI가 이야기하는 중에만 있습니다. */
  onPause?: () => void;
  pausing: boolean;
}) {
  const [value, setValue] = useState("");
  const [picked, setPicked] = useState<Provider[]>(PROVIDERS);
  const [coder, setCoder] = useState<Provider>("claude");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  // 대화와 검토에는 두 AI가 모두 필요하고, 코드는 한 AI가 맡습니다.
  const both = mode === "talk" || mode === "check";
  const targets = both ? PROVIDERS : mode === "code" ? [coder] : picked;

  function submit() {
    const prompt = value.trim();
    if (!prompt || busy) return;
    if (mode === "code" && !folder) return onFolder();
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

  const roleMenu = (role: keyof Roles) => (
    <ModelMenu
      role={role === "lead" ? "지시할" : "작업할"}
      providers={PROVIDERS}
      model={roles[role]}
      efforts={efforts}
      onModel={(id) => onRoles({ ...roles, [role]: id })}
      onEffort={onEffort}
    />
  );

  return (
    <ChatComposer
      className="composer"
      elevation="none"
      value={value}
      onChange={setValue}
      onSubmit={submit}
      status={error ? { type: "error", message: error } : undefined}
      headerActions={
        (mode === "direct" || files.length > 0) && (
          <>
            {mode === "direct" && (
              <div className="roles">
                <span>지시할 모델</span>
                {roleMenu("lead")}
                <IconButton
                  variant="ghost"
                  size="lg"
                  label="지시와 작업 모델 서로 바꾸기"
                  tooltip="서로 바꾸기"
                  icon={<ArrowRightLeft size={16} aria-hidden />}
                  onClick={() => onRoles({ lead: roles.work, work: roles.lead })}
                />
                <span>작업할 모델</span>
                {roleMenu("work")}
              </div>
            )}
            {files.map((f, i) => (
              <Token
                key={i}
                label={f.name}
                onRemove={() => setFiles(files.filter((_, j) => j !== i))}
              />
            ))}
          </>
        )
      }
      input={
        <textarea
          aria-label="질문"
          placeholder={
            mode === "talk"
              ? "두 AI가 이야기할 주제"
              : mode === "direct"
                ? "맡길 일"
                : mode === "check"
                  ? "ChatGPT가 초안을 쓰고 Claude가 검토해 최종안을 씁니다"
                  : mode === "code"
                    ? `${PROVIDER_NAME[coder]}에게 맡길 코드 수정`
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
          {onPause && (
            <Button
              size="lg"
              label={pausing ? "이번 말이 끝나면 멈춥니다" : "다음 대화에서 멈추기"}
              icon={<Pause size={17} aria-hidden />}
              isDisabled={pausing}
              onClick={onPause}
            />
          )}
          {canFolder && !onPause && ["talk", "direct", "code"].includes(mode) && (
            <Button
              variant="ghost"
              size="lg"
              label={
                folder
                  ? `폴더 ${folder.split(/[\\/]/).pop()}`
                  : mode === "code"
                    ? "폴더 고르기"
                    : "코드 폴더"
              }
              tooltip={folder}
              icon={<FolderOpen size={18} aria-hidden />}
              onClick={onFolder}
            />
          )}
          {canFolder && !onPause && (
            <ToggleButton
              size="lg"
              label="웹 검색"
              tooltip={web ? "웹 검색과 링크 열기 끄기" : "웹 검색과 링크 열기 켜기"}
              icon={<Globe size={18} aria-hidden />}
              isPressed={web}
              onPressedChange={() => onWeb(!web)}
            />
          )}
          {(mode === "direct" ? [] : PROVIDERS).map((p) => {
            const on = targets.includes(p);
            // 적어도 한 AI에는 물어야 합니다.
            const fixed = on && targets.length === 1;
            return (
              <span key={p} className="chip">
                {!both && (
                  <ToggleButton
                    size="lg"
                    label={PROVIDER_NAME[p]}
                    tooltip={
                      fixed
                        ? "적어도 한 AI에게는 물어야 합니다"
                        : on
                          ? `${PROVIDER_NAME[p]} 빼기`
                          : `${PROVIDER_NAME[p]}에게도 묻기`
                    }
                    icon={<ProviderIcon provider={p} size={18} />}
                    isPressed={on}
                    onPressedChange={() =>
                      !fixed &&
                      (mode === "code"
                        ? setCoder(p)
                        : setPicked(PROVIDERS.filter((x) => (x === p ? !on : picked.includes(x)))))
                    }
                  />
                )}
                {on && (
                  <ModelMenu
                    providers={[p]}
                    icon={both}
                    model={models[p]}
                    efforts={efforts}
                    onModel={(id) => onModel(p, id)}
                    onEffort={onEffort}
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
