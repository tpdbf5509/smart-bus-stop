"use client";

import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { Switch } from "@astryxdesign/core/Switch";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TextInput } from "@astryxdesign/core/TextInput";
import { BookText, Box, MessageSquare, Plug, Plus, Settings, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PROVIDER_NAME, PROVIDERS, type Provider } from "@/lib/models";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import type { Workspace } from "@/lib/workspace";
import { Menu } from "./Menu";

const THEMES: Record<Theme, string> = { dark: "어두운 화면", light: "밝은 화면" };

export function Sidebar({
  ws,
  open,
  onClose,
  onSelectProject,
  onAddProject,
  onRemoveProject,
  onGuide,
  onApps,
  onBuddy,
  onSelectChat,
  onRemoveChat,
  onNewChat,
}: {
  ws: Workspace;
  /** 좁은 화면에서만 씁니다. */
  open: boolean;
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onAddProject: (name: string) => void;
  onRemoveProject: (id: string) => void;
  onGuide: () => void;
  onApps: () => void;
  onBuddy: (provider: Provider, on: boolean) => void;
  onSelectChat: (id: string) => void;
  onRemoveChat: (id: string) => void;
  onNewChat: () => void;
}) {
  const [tab, setTab] = useState("screen");
  const [theme, setTheme] = useState(currentTheme);
  const project = ws.projects.find((p) => p.id === ws.projectId);
  const chats = ws.chats
    .filter((c) => c.projectId === ws.projectId)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      {open && <div className="shade" onClick={onClose} />}
      <SideNav
        className={open ? "sidebar open" : "sidebar"}
        aria-label="대화 목록"
        header={
          <SideNavHeading
            heading="all ai"
            icon={<img src="/icon-192.png" alt="" width={26} height={26} />}
          />
        }
        topContent={
          <div className="top">
            <Menu
              arrow
              className="wide"
              label={project?.name ?? "프로젝트"}
              icon={<Box size={17} aria-hidden />}
            >
              {(close) => (
                <>
                  {ws.projects.map((p) => (
                    <Row
                      key={p.id}
                      label={p.name}
                      current={p.id === ws.projectId}
                      onSelect={() => {
                        onSelectProject(p.id);
                        close();
                      }}
                      onRemove={ws.projects.length > 1 ? () => onRemoveProject(p.id) : undefined}
                    />
                  ))}
                  <AddProject
                    onAdd={(name) => {
                      onAddProject(name);
                      close();
                    }}
                  />
                </>
              )}
            </Menu>
            <Button
              className="wide"
              variant="primary"
              size="lg"
              label="새 대화"
              icon={<Plus size={17} aria-hidden />}
              onClick={onNewChat}
            />
          </div>
        }
        footer={
          <>
            <Button
              className="guide-button"
              variant="ghost"
              size="lg"
              label="지침서"
              icon={<BookText size={17} aria-hidden />}
              onClick={onGuide}
            />
            <Button
              className="guide-button"
              variant="ghost"
              size="lg"
              label="연결"
              icon={<Plug size={17} aria-hidden />}
              onClick={onApps}
            />
            <Menu placement="above" label="설정" icon={<Settings size={17} aria-hidden />}>
              {() => (
                <div className="settings">
                  <TabList
                    role="tablist"
                    aria-label="설정"
                    layout="fill"
                    value={tab}
                    onChange={setTab}
                  >
                    <Tab value="screen" label="화면" />
                    <Tab value="buddies" label="캐릭터" />
                  </TabList>
                  {tab === "screen" ? (
                    <SegmentedControl
                      label="화면 색"
                      layout="fill"
                      value={theme}
                      onChange={(t) => {
                        applyTheme(t as Theme);
                        setTheme(t as Theme);
                      }}
                    >
                      {(Object.keys(THEMES) as Theme[]).map((t) => (
                        <SegmentedControlItem key={t} value={t} label={THEMES[t]} />
                      ))}
                    </SegmentedControl>
                  ) : (
                    <>
                      {PROVIDERS.map((p) => (
                        <div key={p} className="buddy-row">
                          <i style={{ backgroundImage: `url(/buddies/${p}-walk.webp)` }} />
                          <Switch
                            label={PROVIDER_NAME[p]}
                            labelPosition="start"
                            labelSpacing="spread"
                            width="100%"
                            value={ws.buddies[p]}
                            onChange={(on) => onBuddy(p, on)}
                          />
                        </div>
                      ))}
                      <p className="note">
                        캐릭터를 1.5초 동안 누르고 있으면 들어 올릴 수 있습니다.
                      </p>
                    </>
                  )}
                </div>
              )}
            </Menu>
          </>
        }
      >
        <SideNavSection title="최근 대화">
          {chats.map((c) => (
            <Row
              key={c.id}
              label={c.title || "제목 없음"}
              icon={<MessageSquare size={16} aria-hidden />}
              current={c.id === ws.chatId}
              onSelect={() => onSelectChat(c.id)}
              onRemove={() => onRemoveChat(c.id)}
            />
          ))}
          {chats.length === 0 && <p className="hint">아직 대화가 없습니다</p>}
        </SideNavSection>
      </SideNav>
    </>
  );
}

function Row({
  label,
  icon,
  current,
  onSelect,
  onRemove,
}: {
  label: string;
  icon?: ReactNode;
  current?: boolean;
  onSelect: () => void;
  onRemove?: () => void;
}) {
  // 삭제는 두 번 눌러야 합니다.
  const [asking, setAsking] = useState(false);
  return (
    <SideNavItem
      className="row"
      label={label}
      icon={icon}
      isSelected={current}
      onClick={onSelect}
      actions={
        onRemove && (
          <Button
            variant={asking ? "destructive" : "ghost"}
            size="sm"
            isIconOnly={!asking}
            label={asking ? "삭제할까요?" : `${label} 삭제`}
            icon={asking ? undefined : <Trash2 size={15} aria-hidden />}
            onClick={() => (asking ? onRemove() : setAsking(true))}
            onBlur={() => setAsking(false)}
          />
        )
      }
    />
  );
}

function AddProject({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  const add = () => name.trim() && onAdd(name.trim().slice(0, 40));
  return (
    <div className="add">
      <TextInput
        label="새 프로젝트 이름"
        isLabelHidden
        placeholder="새 프로젝트 이름"
        value={name}
        onChange={setName}
        onEnter={add}
      />
      <Button label="추가" isDisabled={!name.trim()} onClick={add} />
    </div>
  );
}
