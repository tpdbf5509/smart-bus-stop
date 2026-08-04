import { cn } from "@/lib/utils";
import { AlertCircle, Inbox, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { CONGESTION_LABEL, type Congestion } from "@/lib/mock/data";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-muted", className)} />;
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="card-surface flex items-center gap-3 p-4">
          <Skeleton className="h-10 w-14" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-14" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="card-surface flex flex-col items-center gap-3 p-8 text-center">
      <AlertCircle className="size-8 text-destructive" />
      <p className="text-sm font-medium">{message}</p>
      <button
        onClick={() => onRetry()}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
      >
        <RotateCcw className="size-4" /> 다시 시도
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="card-surface flex flex-col items-center gap-2 p-10 text-center">
      <div className="text-muted-foreground">{icon ?? <Inbox className="size-8" />}</div>
      <p className="text-sm font-semibold">{title}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ArrivalBadge({ minutes, stopsAway }: { minutes: number; stopsAway?: number }) {
  const tone =
    minutes <= 1
      ? "bg-busy-soft text-busy"
      : minutes <= 5
        ? "bg-warn-soft text-warn"
        : "bg-ok-soft text-ok";
  return (
    <div className={cn("rounded-xl px-3 py-1.5 text-right", tone)}>
      <div className="tabular text-base font-bold leading-none">
        {minutes <= 1 ? "곧 도착" : `${minutes}분`}
      </div>
      {stopsAway !== undefined && minutes > 1 ? (
        <div className="tabular mt-1 text-[11px] font-medium opacity-80">{stopsAway}정거장 전</div>
      ) : null}
    </div>
  );
}

export function CongestionDot({ level }: { level: Congestion }) {
  const tone =
    level === "easy" ? "bg-ok" : level === "normal" ? "bg-warn" : "bg-busy";
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", tone)} />
      {CONGESTION_LABEL[level]}
    </span>
  );
}

export function RouteChip({ no, type }: { no: string; type?: string }) {
  const tone =
    type === "좌석"
      ? "bg-brand/12 text-brand"
      : type === "마을"
        ? "bg-ok-soft text-ok"
        : type === "지선"
          ? "bg-warn-soft text-warn"
          : "bg-primary/10 text-primary";
  return (
    <span className={cn("tabular rounded-lg px-2.5 py-1 text-sm font-bold", tone)}>{no}</span>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="flex gap-1 rounded-full bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-full font-semibold transition-colors",
            size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm",
            value === o.value
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label ?? "토글"}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors",
        checked ? "bg-accent" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-5 rounded-full bg-card shadow transition-all",
          checked ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div className="animate-slide-up relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card p-5 pb-8 shadow-[var(--shadow-float)]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <h2 className="mb-4 text-lg font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ChipGroup<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
            value === o.value
              ? "border-primary bg-primary text-primary-foreground"
              : "border-line bg-card text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}