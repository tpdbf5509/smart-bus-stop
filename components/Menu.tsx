"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** 버튼을 누르면 열리는 목록입니다. 바깥을 누르거나 Esc를 누르면 닫힙니다. */
export function Menu({
  label,
  children,
  className = "",
  ariaLabel,
  arrow = true,
  align = "left",
  disabled,
}: {
  label: ReactNode;
  children: (close: () => void) => ReactNode;
  className?: string;
  ariaLabel?: string;
  arrow?: boolean;
  align?: "left" | "right";
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        ref={button}
        className={`btn ${className}`}
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {label}
        {arrow && <ChevronDown size={16} aria-hidden />}
      </button>
      {open && <div className={`panel ${align}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
