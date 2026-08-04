import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Bell, BellRing, CreditCard, Megaphone } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { alertApi, type AlertLog, type AlertRule } from "@/lib/mock/api";
import {
  ChipGroup,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Segmented,
  Sheet,
  Toggle,
} from "@/components/kit";
import { useApp } from "@/lib/app-state";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "알림함 · 알림 설정 — BUS STOP" },
      { name: "description", content: "받은 도착·하차 알림 기록을 확인하고 알림 조건을 설정하세요." },
      { property: "og:title", content: "알림함 · 알림 설정 — BUS STOP" },
      { property: "og:description", content: "받은 도착·하차 알림 기록을 확인하고 알림 조건을 설정하세요." },
    ],
  }),
  component: AlertsPage,
});

const KIND_ICON = {
  arrival: BellRing,
  alight: Bell,
  card: CreditCard,
  notice: Megaphone,
} as const;

function AlertsPage() {
  const [tab, setTab] = useState<"inbox" | "settings">("inbox");
  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-xl font-extrabold">알림</h1>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "inbox", label: "알림함" },
          { value: "settings", label: "알림 설정" },
        ]}
      />
      {tab === "inbox" ? <Inbox /> : <Settings />}
    </div>
  );
}

function Inbox() {
  const history = useAsync(() => alertApi.history(), []);
  if (history.loading) return <ListSkeleton rows={3} />;
  if (history.error) return <ErrorState message={history.error} onRetry={() => history.reload()} />;
  const logs = history.data ?? [];
  if (logs.length === 0)
    return <EmptyState title="아직 받은 알림이 없어요" hint="정류장에서 도착 알림을 설정해 보세요" />;

  const days: Array<AlertLog["day"]> = ["오늘", "어제"];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={async () => history.setData(await alertApi.markAllRead())}
          className="text-[11px] font-medium text-muted-foreground"
        >
          모두 읽음
        </button>
      </div>
      {days.map((day) => {
        const items = logs.filter((l) => l.day === day);
        if (items.length === 0) return null;
        return (
          <section key={day}>
            <h2 className="mb-2 text-xs font-bold text-muted-foreground">{day}</h2>
            <ul className="space-y-2">
              {items.map((l) => {
                const Icon = KIND_ICON[l.kind];
                return (
                  <li key={l.id}>
                    <button
                      onClick={async () => history.setData(await alertApi.markRead(l.id))}
                      className={cn(
                        "card-surface flex w-full items-start gap-3 p-3.5 text-left",
                        !l.read && "ring-1 ring-brand/25",
                      )}
                    >
                      <span className="mt-0.5 flex size-8 items-center justify-center rounded-xl bg-brand/10 text-brand">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {!l.read ? <span className="size-1.5 rounded-full bg-brand" /> : null}
                          <span className="truncate text-sm font-semibold">{l.title}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {l.sub}
                        </span>
                      </span>
                      <span className="tabular shrink-0 text-[11px] text-muted-foreground">{l.at}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

function Settings() {
  const { toast } = useApp();
  const rules = useAsync(() => alertApi.listRules(), []);
  const [editing, setEditing] = useState<AlertRule | null>(null);

  if (rules.loading) return <ListSkeleton rows={2} />;
  if (rules.error) return <ErrorState message={rules.error} onRetry={() => rules.reload()} />;
  const list = rules.data ?? [];
  if (list.length === 0) return <EmptyState title="등록된 도착 알림이 없어요" />;

  return (
    <>
      <ul className="space-y-2">
        {list.map((r) => (
          <li key={r.id} className="card-surface flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">
                {r.stationName} · {r.routeNo}번
              </p>
              <p className="text-[11px] text-muted-foreground">
                {r.mode === "time" ? `${r.value}분 전 알림` : `${r.value}정거장 전 알림`} ·{" "}
                {r.vibrate ? "진동" : ""}
                {r.vibrate && r.sound ? "·" : ""}
                {r.sound ? "소리" : ""}
                {r.days.length ? ` · ${r.days.map((d) => DAY_LABELS[d]).join("")}` : " · 매일"}
              </p>
            </div>
            <button onClick={() => setEditing(r)} className="text-xs font-semibold text-brand">
              수정
            </button>
            <Toggle
              checked={r.enabled}
              label="알림 사용"
              onChange={async (v) => {
                rules.setData(await alertApi.updateRule(r.id, { enabled: v }));
                toast(v ? "알림을 켰습니다." : "알림을 껐습니다.");
              }}
            />
          </li>
        ))}
      </ul>
      <RuleSheet
        rule={editing}
        onClose={() => setEditing(null)}
        onSaved={(l) => {
          rules.setData(l);
          toast("알림 설정을 저장했습니다.");
        }}
      />
    </>
  );
}

function RuleSheet({
  rule,
  onClose,
  onSaved,
}: {
  rule: AlertRule | null;
  onClose: () => void;
  onSaved: (list: AlertRule[]) => void;
}) {
  const [mode, setMode] = useState<"time" | "stops">("time");
  const [value, setValue] = useState(3);
  const [vibrate, setVibrate] = useState(true);
  const [sound, setSound] = useState(false);
  const [days, setDays] = useState<number[]>([]);
  const [key, setKey] = useState<string | null>(null);

  if (rule && key !== rule.id) {
    setKey(rule.id);
    setMode(rule.mode);
    setValue(rule.value);
    setVibrate(rule.vibrate);
    setSound(rule.sound);
    setDays(rule.days);
  }
  if (!rule) return null;

  return (
    <Sheet open={!!rule} onClose={onClose} title={`${rule.stationName} · ${rule.routeNo}번`}>
      <p className="mb-2 text-sm font-semibold">알려줄 시점</p>
      <div className="mb-3">
        <Segmented
          size="sm"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setValue(m === "time" ? 3 : 2);
          }}
          options={[
            { value: "time", label: "시간 기준" },
            { value: "stops", label: "정거장 기준" },
          ]}
        />
      </div>
      <div className="mb-5">
        <ChipGroup
          value={value}
          onChange={setValue}
          options={
            mode === "time"
              ? [1, 3, 5, 10].map((v) => ({ value: v, label: `${v}분 전` }))
              : [1, 2, 3].map((v) => ({ value: v, label: `${v}정거장 전` }))
          }
        />
      </div>

      <div className="mb-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">진동</span>
          <Toggle checked={vibrate} onChange={setVibrate} label="진동" />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">소리</span>
          <Toggle checked={sound} onChange={setSound} label="소리" />
        </div>
      </div>

      <p className="mb-2 text-sm font-semibold">요일</p>
      <div className="mb-6 flex gap-1.5">
        {DAY_LABELS.map((d, i) => (
          <button
            key={d}
            onClick={() =>
              setDays((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]))
            }
            className={cn(
              "flex size-9 items-center justify-center rounded-full border text-xs font-semibold",
              days.includes(i)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-line text-muted-foreground",
            )}
          >
            {d}
          </button>
        ))}
      </div>
      <p className="mb-4 text-[11px] text-muted-foreground">선택하지 않으면 매일 알림을 받습니다.</p>

      <button
        onClick={async () => {
          const list = await alertApi.updateRule(rule.id, {
            mode,
            value,
            vibrate,
            sound,
            days,
            enabled: true,
          });
          onSaved(list);
          onClose();
        }}
        className="w-full rounded-full bg-primary py-3.5 text-sm font-bold text-primary-foreground"
      >
        저장
      </button>
    </Sheet>
  );
}