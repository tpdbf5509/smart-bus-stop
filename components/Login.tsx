"use client";

import { useState, type FormEvent } from "react";

export function Login({
  message,
  onLogin,
}: {
  message?: string;
  onLogin: (password: string) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch("/api/status", {
        headers: { "x-app-password": encodeURIComponent(value) },
      });
      if (res.ok) return onLogin(value);
      setError((await res.json()).message);
    } catch {
      setError("서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <p className="brand">all ai</p>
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
          <button className="primary" disabled={busy || !value}>
            {busy ? "확인 중" : "열기"}
          </button>
        </div>
        <p id="login-error" className="error" role="alert">
          {error}
        </p>
      </form>
    </main>
  );
}
