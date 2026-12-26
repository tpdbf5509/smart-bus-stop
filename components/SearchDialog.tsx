"use client";

import { Dialog } from "@astryxdesign/core/Dialog";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Search } from "lucide-react";
import { useState } from "react";
import { searchChats, type Workspace } from "@/lib/workspace";

export function SearchDialog({
  ws,
  onClose,
  onSelect,
}: {
  ws: Workspace;
  onClose: () => void;
  onSelect: (chatId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const results = searchChats(ws, query);
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      aria-label="대화 검색"
      width={600}
      className="finder"
      position={{ top: "12vh" }}
      padding={3}
    >
      <TextInput
        label="검색어"
        isLabelHidden
        hasAutoFocus
        size="lg"
        startIcon={<Search size={18} aria-hidden />}
        placeholder="모든 프로젝트의 대화 검색"
        value={query}
        onChange={setQuery}
        onEnter={() => results[0] && onSelect(results[0].chat.id)}
      />
      <div className="results">
        <List>
          {results.map(({ chat, excerpt }) => (
            <ListItem
              key={chat.id}
              label={<span className="clip">{chat.title}</span>}
              description={
                <span className="clip">
                  {ws.projects.find((p) => p.id === chat.projectId)?.name}
                  {excerpt && excerpt !== chat.title && ` · ${excerpt}`}
                </span>
              }
              onClick={() => onSelect(chat.id)}
            />
          ))}
        </List>
        {results.length === 0 && <p className="hint">찾는 대화가 없습니다</p>}
      </div>
    </Dialog>
  );
}
