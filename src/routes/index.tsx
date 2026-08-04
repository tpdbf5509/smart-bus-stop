import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronDown, MapPin, Search, Navigation, Home as HomeIcon, Building2, GraduationCap, Star, Pencil } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { favoriteApi, stationApi, type FavoriteItem } from "@/lib/mock/api";
import { useApp } from "@/lib/app-state";
import {
  ArrivalBadge,
  CongestionDot,
  EmptyState,
  ErrorState,
  ListSkeleton,
  RouteChip,
  Sheet,
  Skeleton,
  ChipGroup,
} from "@/components/kit";
import { RegionModal } from "@/components/RegionModal";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BUS STOP — 내 주변 버스 실시간 도착" },
      {
        name: "description",
        content: "가장 가까운 정류장의 실시간 도착 정보와 즐겨찾기를 한 화면에서 확인하세요.",
      },
      { property: "og:title", content: "BUS STOP — 내 주변 버스 실시간 도착" },
      {
        property: "og:description",
        content: "가장 가까운 정류장의 실시간 도착 정보와 즐겨찾기를 한 화면에서 확인하세요.",
      },
    ],
  }),
  component: HomePage,
});

const ICONS = {
  home: HomeIcon,
  work: Building2,
  school: GraduationCap,
  star: Star,
} as const;

function HomePage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [regionOpen, setRegionOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const nearest = useAsync(() => stationApi.nearest(), []);
  const arrivals = useAsync(
    async () => {
      const s = await stationApi.nearest();
      return stationApi.arrivals(s.id);
    },
    [tick],
  );

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 15000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-5 px-4 pb-6 pt-4">
      <header className="flex items-center justify-between">
        <button
          onClick={() => setRegionOpen(true)}
          className="flex items-center gap-1 text-lg font-extrabold"
        >
          <MapPin className="size-5 text-brand" />
          {state.district}
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
        <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-black tracking-widest text-primary-foreground">
          BUS STOP
        </span>
      </header>

      <button
        onClick={() => navigate({ to: "/search" })}
        className="flex w-full items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3.5 text-sm text-muted-foreground shadow-[var(--shadow-card)]"
      >
        <Search className="size-4" />
        정류장 · 노선 검색
      </button>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h1 className="text-base font-bold">가장 가까운 정류장</h1>
          <span className="flex items-center gap-1 text-[11px] font-medium text-ok">
            <span className="animate-live-dot size-1.5 rounded-full bg-ok" /> 실시간
          </span>
        </div>

        {nearest.loading ? (
          <Skeleton className="mb-3 h-14 w-full" />
        ) : nearest.data ? (
          <div className="mb-3 flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
            <Navigation className="size-4 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{nearest.data.name}</p>
              <p className="text-[11px] opacity-75">
                {nearest.data.arsId} · {nearest.data.direction} · {nearest.data.distance}m
              </p>
            </div>
          </div>
        ) : null}

        {arrivals.loading ? (
          <ListSkeleton rows={3} />
        ) : arrivals.error ? (
          <ErrorState message={arrivals.error} onRetry={() => arrivals.reload()} />
        ) : arrivals.data && arrivals.data.length > 0 ? (
          <ul className="space-y-2">
            {arrivals.data.slice(0, 5).map((a, i) => (
              <li key={`${a.routeId}-${i}`}>
                <Link
                  to="/route/$routeId"
                  params={{ routeId: a.routeId }}
                  search={{ station: nearest.data?.name ?? "" }}
                  className="card-surface flex items-center gap-3 p-3.5"
                >
                  <RouteChip no={a.routeNo} type={a.routeType} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{a.headsign}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <CongestionDot level={a.congestion} />
                      {a.lowFloor ? (
                        <span className="rounded bg-ok-soft px-1.5 py-0.5 text-[10px] font-semibold text-ok">
                          저상버스
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <ArrivalBadge minutes={a.minutes} stopsAway={a.stopsAway} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="도착 예정 버스가 없어요" hint="운행 시간이 아닐 수 있습니다." />
        )}
      </section>

      <FavoriteSection />

      <RegionModal open={regionOpen} onClose={() => setRegionOpen(false)} />
    </div>
  );
}

function FavoriteSection() {
  const { toast } = useApp();
  const favorites = useAsync(() => favoriteApi.list(), []);
  const [editing, setEditing] = useState<FavoriteItem | null>(null);

  return (
    <section>
      <div className="mb-2 flex items-end justify-between">
        <h2 className="text-base font-bold">즐겨찾기</h2>
        <span className="text-[11px] text-muted-foreground">항목을 눌러 이름을 바꿀 수 있어요</span>
      </div>

      {favorites.loading ? (
        <ListSkeleton rows={2} />
      ) : favorites.error ? (
        <ErrorState message={favorites.error} onRetry={() => favorites.reload()} />
      ) : favorites.data && favorites.data.length > 0 ? (
        <ul className="space-y-2">
          {favorites.data.map((f) => {
            const Icon = ICONS[f.icon ?? "star"];
            return (
              <li key={f.id} className="card-surface flex items-center gap-3 p-3.5">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    f.label ? "bg-brand/12 text-brand" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <Link
                  to="/route/$routeId"
                  params={{ routeId: f.routeId }}
                  search={{ station: f.stationName }}
                  className="min-w-0 flex-1"
                >
                  <p className="truncate text-sm font-bold">{f.label ?? f.stationName}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {f.label ? `${f.stationName} · ` : ""}
                    {f.routeNo}번
                  </p>
                </Link>
                <button
                  onClick={() => setEditing(f)}
                  aria-label="이름 변경"
                  className="rounded-full p-2 text-muted-foreground"
                >
                  <Pencil className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="즐겨찾기가 비어 있어요" hint="자주 타는 노선을 추가해 보세요." />
      )}

      <RenameSheet
        item={editing}
        onClose={() => setEditing(null)}
        onSaved={(list) => {
          favorites.setData(list);
          toast("즐겨찾기 이름을 변경했습니다.");
        }}
      />
    </section>
  );
}

function RenameSheet({
  item,
  onClose,
  onSaved,
}: {
  item: FavoriteItem | null;
  onClose: () => void;
  onSaved: (list: FavoriteItem[]) => void;
}) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<NonNullable<FavoriteItem["icon"]>>("star");

  useEffect(() => {
    if (item) {
      setName(item.label ?? "");
      setIcon(item.icon ?? "star");
    }
  }, [item]);

  if (!item) return null;

  return (
    <Sheet open={!!item} onClose={onClose} title="이름 변경">
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 8))}
        placeholder={item.stationName}
        className="mb-4 w-full rounded-2xl border border-line bg-card px-4 py-3 text-sm outline-none focus:border-accent"
      />
      <p className="mb-2 text-sm font-semibold">빠른 선택</p>
      <div className="mb-6">
        <ChipGroup
          value={icon}
          onChange={(v) => {
            setIcon(v);
            setName(v === "home" ? "집" : v === "work" ? "회사" : v === "school" ? "학교" : name);
          }}
          options={[
            { value: "home", label: "🏠 집" },
            { value: "work", label: "🏢 회사" },
            { value: "school", label: "🎓 학교" },
            { value: "star", label: "＋ 직접입력" },
          ]}
        />
      </div>
      <div className="flex gap-2">
        <button onClick={onClose} className="flex-1 rounded-full border border-line py-3 text-sm font-bold">
          취소
        </button>
        <button
          onClick={async () => {
            const list = await favoriteApi.rename(item.id, name.trim(), icon);
            onSaved(list);
            onClose();
          }}
          className="flex-1 rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground"
        >
          저장
        </button>
      </div>
    </Sheet>
  );
}