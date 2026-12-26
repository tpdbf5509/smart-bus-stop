"use client";

import { useCallback, useEffect, useState } from "react";
import { sampleWorkspace } from "@/lib/sample";
import { restoreTheme } from "@/lib/theme";
import { emptyWorkspace, loadWorkspace, type Workspace } from "@/lib/workspace";
import { Chat } from "./Chat";
import { Login } from "./Login";

const KEY = "all-ai:password";

type State =
  | { view: "loading" }
  | { view: "login"; message?: string }
  | {
      view: "chat";
      password: string;
      preview: boolean;
      canSave: boolean;
      subscription: boolean;
      workspace: Workspace;
      notice?: string;
    };

export function App() {
  const [state, setState] = useState<State>({ view: "loading" });

  /** 서버 상태를 보고 어떤 화면을 열지 정합니다. */
  const enter = useCallback(async (password: string, typed: boolean) => {
    let res: Response;
    try {
      res = await fetch("/api/status", {
        headers: { "x-app-password": encodeURIComponent(password) },
      });
    } catch {
      setState({ view: "login", message: "서버에 연결하지 못했습니다. 다시 시도해 주세요." });
      return;
    }
    if (res.status === 503) {
      setState({
        view: "chat",
        password: "",
        preview: true,
        canSave: false,
        subscription: false,
        workspace: sampleWorkspace(),
        notice: "미리보기입니다. 대화와 사용량은 예시이고, API 키를 연결하면 실제로 답합니다.",
      });
      return;
    }
    if (!res.ok) {
      localStorage.removeItem(KEY);
      setState({ view: "login", message: typed ? "비밀번호가 맞지 않습니다." : undefined });
      return;
    }
    localStorage.setItem(KEY, password);
    const { subscription, notice } = (await res.json()) as {
      subscription: boolean;
      notice?: string;
    };
    // 열지 못한 대화를 빈 화면으로 덮어쓰지 않도록 이때는 저장하지 않습니다.
    const saved = await loadWorkspace().catch(() => null);
    // 코드 수정은 구독으로 켰을 때만 됩니다.
    if (saved?.mode === "code" && !subscription) saved.mode = "talk";
    setState({
      view: "chat",
      password,
      preview: false,
      canSave: saved !== null,
      subscription,
      workspace: saved ?? emptyWorkspace(),
      notice: saved
        ? notice
        : "저장된 대화를 열지 못했습니다. 새로고침해 주세요. 지금 나누는 대화는 저장되지 않습니다.",
    });
  }, []);

  useEffect(restoreTheme, []);
  useEffect(() => void enter(localStorage.getItem(KEY) ?? "", false), [enter]);

  if (state.view === "loading") return null;
  if (state.view === "login") {
    return <Login message={state.message} onLogin={(password) => enter(password, true)} />;
  }
  return (
    <Chat
      initial={state.workspace}
      access={{ password: state.password, preview: state.preview, canSave: state.canSave }}
      subscription={state.subscription}
      notice={state.notice}
      onUnauthorized={() => {
        localStorage.removeItem(KEY);
        setState({ view: "login", message: "비밀번호가 바뀌었습니다. 다시 입력해 주세요." });
      }}
    />
  );
}
