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
}: {
  label: string;
  icon?: ReactNode;
  children: (close: () => void) => ReactNode;
  className?: string;
  placement?: "above" | "below";
  /** 버튼 끝에 화살표를 보여 줍니다. */
  arrow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      isOpen={open}
      onOpenChange={setOpen}
      placement={placement}
      label={label}
      width={264}
      padding={1}
      className="panel"
      content={children(() => setOpen(false))}
    >
      <Button
        className={className}
        variant={arrow ? "secondary" : "ghost"}
        size="lg"
        label={label}
        icon={icon}
        endContent={arrow && <ChevronDown size={16} aria-hidden />}
      />
    </Popover>
  );
}
