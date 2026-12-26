"use client";

import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Switch } from "@astryxdesign/core/Switch";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Blender = { version: string | null; path: string | null };
type Connection = { id: string; name: string; target: string };
type Skill = { id: string; name: string; description: string };

/** Blender, 다른 앱, 스킬을 켜고 끕니다. */
export function AppsDialog({
  apps,
  folder,
  password,
  onClose,
  onChange,
}: {
  /** 켜 둔 것의 이름입니다. */
  apps: string[];
  folder?: string;
  password: string;
  onClose: () => void;
  onChange: (id: string, on: boolean) => void;
}) {
  const [tab, setTab] = useState("blender");
  const [blender, setBlender] = useState<Blender>();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [path, setPath] = useState("");
  const [adding, setAdding] = useState({ name: "", target: "", secrets: "" });
  const [skill, setSkill] = useState({ name: "", description: "", body: "" });
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const [busy, setBusy] = useState(false);

  const call = useCallback(
    async (url: string, method = "GET", body?: object) => {
      const res = await fetch(`/api/${url}`, {
        method,
        headers: {
          "content-type": "application/json",
          "x-app-password": encodeURIComponent(password),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!res?.ok) throw new Error(data?.message ?? "앱의 서버와 연결하지 못했습니다.");
      return data;
    },
    [password],
  );

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      call("connections"),
      call(`skills${folder ? `?folder=${encodeURIComponent(folder)}` : ""}`),
    ]);
    setConnections(a);
    setSkills(b);
  }, [call, folder]);

  const fail = (e: unknown) => setStatus({ text: (e as Error).message, error: true });

  useEffect(() => void load().catch(fail), [load]);
  useEffect(() => {
    // Blender를 여는 데 시간이 걸리므로 연결될 때까지 다시 봅니다.
    if (tab !== "blender") return;
    const look = () => call("blender").then(setBlender).catch(fail);
    void look();
    const timer = setInterval(look, 3000);
    return () => clearInterval(timer);
  }, [tab, call]);

  async function work(doing: string, job: () => Promise<string>) {
    setBusy(true);
    setStatus({ text: doing });
    try {
      setStatus({ text: await job() });
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  }

  const toggle = (id: string, label: string, description?: string) => (
    <Switch
      label={label}
      description={description}
      labelPosition="start"
      labelSpacing="spread"
      width="100%"
      value={apps.includes(id)}
      onChange={(on) => onChange(id, on)}
    />
  );

  return (
    <Dialog
      isOpen
      onOpenChange={(next) => !next && onClose()}
      aria-label="연결"
      width={640}
      className="finder"
      position={{ top: "8vh" }}
      padding={4}
    >
      <h2 className="dialog-title">연결</h2>
      <p className="note">
        켜 둔 것만 AI가 쓸 수 있습니다. 켤수록 질문마다 토큰을 더 쓰니 필요한 것만 켜 두세요.
      </p>
      <TabList
        role="tablist"
        aria-label="연결 종류"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setStatus(undefined);
        }}
      >
        <Tab value="blender" label="Blender" />
        <Tab value="apps" label="다른 앱" />
        <Tab value="skills" label="스킬" />
      </TabList>

      <div className="app-list">
        {tab === "blender" && (
          <>
            {toggle(
              "blender",
              "Blender 작업",
              "AI가 장면을 보고, 물체를 만들고 고칩니다. 작업 코드는 실행하기 전에 보여주고 묻습니다.",
            )}
            <p className="note" role="status">
              {!blender
                ? "Blender를 찾는 중입니다."
                : blender.version
                  ? `연결됐습니다. Blender ${blender.version}`
                  : blender.path
                    ? "아직 연결되지 않았습니다. 아래 버튼으로 Blender를 열어 주세요. 직접 연 Blender에는 연결되지 않습니다."
                    : "Blender를 찾지 못했습니다. blender.exe의 전체 주소를 넣어 주세요."}
            </p>
            {blender && !blender.path && !blender.version && (
              <TextInput label="Blender 주소" size="lg" value={path} onChange={setPath} />
            )}
            {blender && !blender.version && (
              <Button
                label="Blender 열기"
                variant="primary"
                size="lg"
                isDisabled={busy || (!blender.path && !path.trim())}
                onClick={() =>
                  void work("Blender를 여는 중입니다.", async () => {
                    await call("blender", "POST", { path: path.trim() || undefined });
                    if (!apps.includes("blender")) onChange("blender", true);
                    return "Blender를 열었습니다. 창이 뜨면 자동으로 연결됩니다.";
                  })
                }
              />
            )}
          </>
        )}

        {tab === "apps" && (
          <>
            {toggle(
              "account",
              "내 Claude 계정의 앱",
              "claude.ai에서 연결한 Gmail, Notion 같은 앱을 씁니다. Claude만 쓸 수 있고, 쓸 때마다 묻습니다.",
            )}
            {connections.map((c) => (
              <div key={c.id} className="app-row">
                {toggle(`mcp:${c.id}`, c.name, c.target)}
                <Button
                  variant="ghost"
                  isIconOnly
                  label={`${c.name} 지우기`}
                  icon={<Trash2 size={16} aria-hidden />}
                  onClick={() =>
                    void work("지우는 중입니다.", async () => {
                      await call(`connections?id=${c.id}`, "DELETE");
                      onChange(`mcp:${c.id}`, false);
                      await load();
                      return `${c.name} 연결을 지웠습니다.`;
                    })
                  }
                />
              </div>
            ))}
            <details>
              <summary>앱 더하기</summary>
              <p className="note">
                MCP를 지원하는 앱을 연결합니다. 적은 명령은 내 컴퓨터에서 실행되니, 만든 곳을 믿을
                수 있는 것만 넣으세요.
              </p>
              <TextInput
                label="이름"
                value={adding.name}
                onChange={(name) => setAdding((a) => ({ ...a, name }))}
              />
              <TextInput
                label="명령 또는 주소"
                placeholder="npx -y 패키지 이름, 또는 https://"
                value={adding.target}
                onChange={(target) => setAdding((a) => ({ ...a, target }))}
              />
              <TextArea
                label="열쇠 (필요할 때만)"
                description="이름=값으로 한 줄에 하나씩 적습니다. 이 컴퓨터의 내 사용자 폴더에만 저장됩니다."
                rows={2}
                value={adding.secrets}
                onChange={(secrets) => setAdding((a) => ({ ...a, secrets }))}
              />
              <Button
                label="연결 확인하고 더하기"
                variant="primary"
                isDisabled={busy || !adding.name.trim() || !adding.target.trim()}
                onClick={() =>
                  void work("연결하는 중입니다. 처음에는 1분 넘게 걸릴 수 있습니다.", async () => {
                    const { id, tools } = await call("connections", "POST", adding);
                    onChange(`mcp:${id}`, true);
                    setAdding({ name: "", target: "", secrets: "" });
                    await load();
                    return `연결했습니다. 쓸 수 있는 기능은 ${tools}개입니다.`;
                  })
                }
              />
            </details>
          </>
        )}

        {tab === "skills" && (
          <>
            <p className="note">
              자주 하는 일의 방법을 적어 두면 AI가 그 일을 할 때 읽고 따릅니다. Claude Code와
              Codex에 넣어 둔 스킬도 여기에 나옵니다.
            </p>
            {skills.map((s) => (
              <div key={s.id} className="app-row">
                {toggle(`skill:${s.id}`, s.name, s.description)}
              </div>
            ))}
            {skills.length === 0 && <p className="note">아직 스킬이 없습니다.</p>}
            <details>
              <summary>스킬 만들기</summary>
              <TextInput
                label="이름"
                value={skill.name}
                onChange={(name) => setSkill((s) => ({ ...s, name }))}
              />
              <TextInput
                label="언제 쓰는지"
                placeholder="예: 자기소개서를 쓰거나 고칠 때"
                value={skill.description}
                onChange={(description) => setSkill((s) => ({ ...s, description }))}
              />
              <TextArea
                label="방법"
                rows={6}
                value={skill.body}
                onChange={(body) => setSkill((s) => ({ ...s, body }))}
              />
              <Button
                label="스킬 만들기"
                variant="primary"
                isDisabled={
                  busy || !skill.name.trim() || !skill.description.trim() || !skill.body.trim()
                }
                onClick={() =>
                  void work("만드는 중입니다.", async () => {
                    const { id } = await call("skills", "POST", skill);
                    onChange(`skill:${id}`, true);
                    setSkill({ name: "", description: "", body: "" });
                    await load();
                    return "스킬을 만들고 켰습니다.";
                  })
                }
              />
            </details>
          </>
        )}
      </div>
      {status && (
        <p className={status.error ? "note error" : "note"} role="status">
          {status.text}
        </p>
      )}
      <div className="dialog-actions">
        <Button label="닫기" size="lg" onClick={onClose} />
      </div>
    </Dialog>
  );
}
