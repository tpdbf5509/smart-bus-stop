"use client";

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
        <label htmlFor="password">비밀번호</label>
        <div className="login-row">
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby="login-error"
          />
          <button className="btn primary" disabled={busy || !value}>
            {busy ? "확인 중" : "열기"}
          </button>
        </div>
        <p id="login-error" className="note error" role="alert">
          {!busy && message}
        </p>
      </form>
    </main>
  );
}
