"use client";

import { Button } from "@astryxdesign/core/Button";
import { Popover } from "@astryxdesign/core/Popover";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

/** 버튼을 누르면 열리는 목록입니다. 바깥을 누르거나 Esc를 누르면 닫힙니다. */
export function Menu({
  label,
  icon,
  children,
  className,
  placement = "below",
  arrow,
  quiet = !arrow,
  width = 264,
  name = label,
  after,
  onOpen,
}: {
  label: string;
  icon?: ReactNode;
  children: (close: () => void) => ReactNode;
  className?: string;
  placement?: "above" | "below";
  /** 버튼 끝에 화살표를 보여 줍니다. */
  arrow?: boolean;
  /** 버튼에 바탕색을 넣지 않습니다. */
  quiet?: boolean;
  width?: number;
  /** 열린 창의 이름입니다. 없으면 버튼 이름을 씁니다. */
  name?: string;
  /** 버튼 이름 뒤에 붙는 값입니다. */
  after?: ReactNode;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      isOpen={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) onOpen?.();
      }}
      placement={placement}
      label={name}
      width={width}
      padding={1}
      className="panel"
      content={children(() => setOpen(false))}
    >
      <Button
        className={className}
        variant={quiet ? "ghost" : "secondary"}
        size="lg"
        label={label}
        icon={icon}
        endContent={after ?? (arrow && <ChevronDown size={16} aria-hidden />)}
      />
    </Popover>
  );
}
