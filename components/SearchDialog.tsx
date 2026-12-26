"use client";

import { useEffect, useRef, useState } from "react";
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  const results = searchChats(ws, query);
  return (
    <dialog
      ref={dialog}
      aria-label="대화 검색"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (results[0]) onSelect(results[0].chat.id);
        }}
      >
        <input
          autoFocus
          aria-label="검색어"
          placeholder="모든 프로젝트의 대화 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </form>
      <div className="results">
        {results.map(({ chat, excerpt }) => (
          <button key={chat.id} type="button" className="item" onClick={() => onSelect(chat.id)}>
            <span className="result">
              <span>{chat.title}</span>
              <small>
                {ws.projects.find((p) => p.id === chat.projectId)?.name}
                {excerpt && excerpt !== chat.title && ` · ${excerpt}`}
              </small>
            </span>
          </button>
        ))}
        {results.length === 0 && <p className="hint">찾는 대화가 없습니다</p>}
      </div>
    </dialog>
  );
}
