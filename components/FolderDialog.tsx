"use client";

import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";
import { CornerLeftUp, Folder } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Listing = {
  path: string;
  parent: string | null;
  folders: string[];
  /** 고를 수 없는 이유입니다. */
  problem: string | null;
};

/** 코드 수정을 맡길 내 컴퓨터의 폴더를 고릅니다. */
export function FolderDialog({
  initial,
  password,
  onClose,
  onPick,
}: {
  initial?: string;
  password: string;
  onClose: () => void;
  /** 값이 없으면 연결한 폴더를 뺍니다. */
  onPick: (folder?: string) => void;
}) {
  const [listing, setListing] = useState<Listing>();
  const [path, setPath] = useState(initial ?? "");
  const [error, setError] = useState<string>();

  const open = useCallback(
    async (next: string) => {
      const res = await fetch(`/api/folder?path=${encodeURIComponent(next)}`, {
        headers: { "x-app-password": encodeURIComponent(password) },
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!res?.ok || !data) return setError(data?.message ?? "폴더를 열지 못했습니다.");
      setError(undefined);
      setListing(data);
      setPath(data.path);
    },
    [password],
  );
  useEffect(() => void open(initial ?? ""), [open, initial]);

  const enter = (name: string) => {
    const { path: now } = listing!;
    const slash = now.includes("\\") ? "\\" : "/";
    void open(now.endsWith(slash) ? now + name : now + slash + name);
  };
  const problem = error ?? listing?.problem;

  return (
    <Dialog
      isOpen
      onOpenChange={(next) => !next && onClose()}
      aria-label="작업 폴더 고르기"
      width={600}
      className="finder"
      position={{ top: "10vh" }}
      padding={4}
    >
      <h2 className="dialog-title">작업 폴더 고르기</h2>
      <p className="note">
        AI는 이 폴더 안의 파일만 읽고 고칩니다. 명령은 물어보고 허락할 때만 실행합니다. 고친 내용을 되돌리는
        기능은 없으니, 중요한 코드는 먼저 복사해 두세요.
      </p>
      <TextInput
        label="폴더 주소"
        size="lg"
        value={path}
        onChange={setPath}
        onEnter={() => void open(path)}
      />
      <div className="results">
        <List>
          {listing?.parent && (
            <ListItem
              label="위 폴더로"
              startContent={<CornerLeftUp size={16} aria-hidden />}
              onClick={() => void open(listing.parent!)}
            />
          )}
          {listing?.folders.map((name) => (
            <ListItem
              key={name}
              label={<span className="clip">{name}</span>}
              startContent={<Folder size={16} aria-hidden />}
              onClick={() => enter(name)}
            />
          ))}
        </List>
      </div>
      {problem && (
        <p className="note" role="status">
          {problem}
        </p>
      )}
      <div className="dialog-actions">
        {initial && (
          <Button
            className="dialog-start"
            label="폴더 빼기"
            variant="ghost"
            size="lg"
            onClick={() => onPick()}
          />
        )}
        <Button label="취소" variant="ghost" size="lg" onClick={onClose} />
        <Button
          label="이 폴더 쓰기"
          variant="primary"
          size="lg"
          // 주소를 고친 뒤에는 Enter로 한 번 열어 봐야 고를 수 있습니다.
          isDisabled={!listing || !!problem || path !== listing.path}
          onClick={() => onPick(listing!.path)}
        />
      </div>
    </Dialog>
  );
}
