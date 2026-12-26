"use client";

import { useCallback, useEffect, useState } from "react";
import { PROVIDER_NAME, type Provider } from "@/lib/models";
import { sampleWorkspace } from "@/lib/sample";
import { restoreTheme } from "@/lib/theme";
import { emptyWorkspace, loadWorkspace, type Workspace } from "@/lib/workspace";
import { Chat } from "./Chat";
import { Login } from "./Login";

const KEY = "all-ai:password";

type State =
  | { view: "loading" }
  | { view: "login"; message?: string }
  | { view: "chat"; password: string; preview: boolean; workspace: Workspace; notice?: string };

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
    const { missing } = (await res.json()) as { missing: Provider[] };
    const workspace = await loadWorkspace().catch(emptyWorkspace);
    setState({
      view: "chat",
      password,
      preview: false,
      workspace,
      notice: missing.length
        ? `${missing.map((p) => PROVIDER_NAME[p]).join(", ")} API 키가 아직 없습니다.`
        : undefined,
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
      access={{ password: state.password, preview: state.preview }}
      notice={state.notice}
      onUnauthorized={() => {
        localStorage.removeItem(KEY);
        setState({ view: "login", message: "비밀번호가 바뀌었습니다. 다시 입력해 주세요." });
      }}
    />
  );
}
