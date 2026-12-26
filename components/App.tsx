"use client";

import { useEffect, useState } from "react";
import { Chat } from "./Chat";
import { Login } from "./Login";

const KEY = "all-ai:password";

export function App() {
  // undefined는 저장된 값을 아직 읽지 않은 상태입니다.
  const [password, setPassword] = useState<string | null>();
  const [message, setMessage] = useState<string>();

  useEffect(() => setPassword(localStorage.getItem(KEY)), []);

  if (password === undefined) return null;
  if (password === null) {
    return (
      <Login
        message={message}
        onLogin={(value) => {
          localStorage.setItem(KEY, value);
          setMessage(undefined);
          setPassword(value);
        }}
      />
    );
  }
  return (
    <Chat
      password={password}
      onUnauthorized={() => {
        localStorage.removeItem(KEY);
        setMessage("비밀번호가 바뀌었습니다. 다시 입력해 주세요.");
        setPassword(null);
      }}
    />
  );
}
