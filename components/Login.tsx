"use client";

import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useState, type FormEvent } from "react";

export function Login({
  message,
  onLogin,
}: {
  message?: string;
  onLogin: (password: string) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onLogin(value);
    setBusy(false);
  }

  return (
    <main className="login">
      <p className="brand">
        <img src="/icon-192.png" alt="" width={24} height={24} />
        all ai
      </p>
      <h1>
        한 번 묻고
        <br />두 답을 나란히 봅니다
      </h1>
      <form onSubmit={submit}>
        <TextInput
          label="비밀번호"
          type="password"
          size="lg"
          autoComplete="current-password"
          value={value}
          onChange={setValue}
          status={!busy && message ? { type: "error", message } : undefined}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          label="열기"
          isLoading={busy}
          isDisabled={!value}
        />
      </form>
    </main>
  );
}
