import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, BellRing, Bus, CreditCard, Home, MapPin, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "@/lib/app-state";
import type { ReactNode } from "react";

const TABS = [
  { to: "/", label: "홈", icon: Home },
  { to: "/bus", label: "버스", icon: Bus },
  { to: "/card", label: "카드", icon: CreditCard },
  { to: "/alerts", label: "알림", icon: Bell },
  { to: "/my", label: "마이", icon: User },
] as const;

function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="sticky bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md">
        {TABS.map((t) => {
          const active = t.to === "/" ? pathname === "/" : pathname.startsWith(t.to);
          const Icon = t.icon;
          return (
            <li key={t.to} className="flex-1">
              <Link
                to={t.to}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                  active ? "text-brand" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "stroke-[2.4]")} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function AlightBanner() {
  const { state, dispatch, toast } = useApp();
  const s = state.alight;
  if (!s) return null;
  const progress = ((s.totalStops - s.stopsLeft) / s.totalStops) * 100;
  const imminent = s.stopsLeft <= s.notifyBefore;

  return (
    <div
      key={s.stopsLeft}
      className={cn(
        "animate-flash sticky top-0 z-40 px-4 py-3 text-brand-foreground",
        imminent ? "bg-busy" : "bg-brand",
      )}
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <BellRing className="animate-live-dot size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">
            {imminent
              ? `곧 내리세요 — 다음 정류장이 ${s.destination}입니다`
              : `${s.destination}까지 ${s.stopsLeft}정거장 · 약 ${s.stopsLeft * 2}분`}
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-foreground/25">
            <div
              className="h-full rounded-full bg-brand-foreground transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <button
          onClick={() => {
            dispatch({ type: "endAlight" });
            toast("하차 알림을 종료했습니다.");
          }}
          className="shrink-0 rounded-full bg-brand-foreground/20 px-3 py-1.5 text-xs font-semibold"
        >
          종료
        </button>
      </div>
    </div>
  );
}

function AlightArrivedModal() {
  const { state, dispatch, toast } = useApp();
  const s = state.alight;
  if (!s || !s.arrived) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 px-6">
      <div className="animate-slide-up w-full max-w-xs rounded-3xl bg-card p-7 text-center shadow-[var(--shadow-float)]">
        <MapPin className="mx-auto size-10 text-brand" />
        <p className="mt-3 text-sm font-medium text-muted-foreground">곧 도착합니다</p>
        <h2 className="mt-1 text-2xl font-extrabold">{s.destination}</h2>
        <p className="mt-1 text-sm text-muted-foreground">하차 준비하세요</p>
        <div className="mt-6 flex gap-2">
          <button
            onClick={() => {
              dispatch({ type: "endAlight" });
              toast("하차 알림을 종료했습니다.");
            }}
            className="flex-1 rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground"
          >
            확인
          </button>
          <button
            onClick={() => {
              dispatch({ type: "extendAlight" });
              toast("다음 정류장까지 알림을 연장했습니다.");
            }}
            className="flex-1 rounded-full border border-line py-3 text-sm font-bold"
          >
            5분 더
          </button>
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="animate-slide-up rounded-full bg-foreground px-4 py-2.5 text-xs font-semibold text-background shadow-[var(--shadow-float)]"
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background shadow-[var(--shadow-card)]">
      <AlightBanner />
      <main className="flex-1 pb-4">{children}</main>
      <BottomNav />
      <AlightArrivedModal />
      <Toasts />
    </div>
  );
}