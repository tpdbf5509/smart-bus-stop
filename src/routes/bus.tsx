import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Search } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { routeApi, stationApi } from "@/lib/mock/api";
import { ArrivalBadge, EmptyState, ErrorState, ListSkeleton, RouteChip, Segmented } from "@/components/kit";

export const Route = createFileRoute("/bus")({
  head: () => ({
    meta: [
      { title: "노선 검색 · 실시간 버스 — BUS STOP" },
      { name: "description", content: "노선을 검색하고 지금 운행 중인 버스를 실시간으로 확인하세요." },
      { property: "og:title", content: "노선 검색 · 실시간 버스 — BUS STOP" },
      { property: "og:description", content: "노선을 검색하고 지금 운행 중인 버스를 실시간으로 확인하세요." },
    ],
  }),
  component: BusPage,
});

function BusPage() {
  const [tab, setTab] = useState<"routes" | "live">("routes");
  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-xl font-extrabold">버스</h1>
      <Link
        to="/search"
        className="flex w-full items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-sm text-muted-foreground"
      >
        <Search className="size-4" /> 정류장 · 노선 검색
      </Link>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "routes", label: "노선검색" },
          { value: "live", label: "실시간버스" },
        ]}
      />
      {tab === "routes" ? <RouteList /> : <LiveList />}
    </div>
  );
}

function RouteList() {
  const routes = useAsync(() => routeApi.list(), []);
  if (routes.loading) return <ListSkeleton rows={4} />;
  if (routes.error) return <ErrorState message={routes.error} onRetry={() => routes.reload()} />;
  if (!routes.data?.length) return <EmptyState title="노선이 없어요" />;
  return (
    <ul className="space-y-2">
      {routes.data.map((r) => (
        <li key={r.id}>
          <Link
            to="/route/$routeId"
            params={{ routeId: r.id }}
            search={{ station: "" }}
            className="card-surface flex items-center gap-3 p-3.5"
          >
            <RouteChip no={r.no} type={r.type} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{r.headsign}</p>
              <p className="tabular text-[11px] text-muted-foreground">
                {r.type} · 배차 {r.interval} · {r.first}~{r.last}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LiveList() {
  const nearby = useAsync(async () => {
    const stations = await stationApi.nearby();
    const first = stations[0]!;
    const arrivals = await stationApi.arrivals(first.id);
    return { station: first, arrivals };
  }, []);

  if (nearby.loading) return <ListSkeleton rows={4} />;
  if (nearby.error) return <ErrorState message={nearby.error} onRetry={() => nearby.reload()} />;
  if (!nearby.data) return null;

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">
        {nearby.data.station.name} · {nearby.data.station.arsId} 기준
      </p>
      {nearby.data.arrivals.map((a, i) => (
        <Link
          key={`${a.routeId}-${i}`}
          to="/route/$routeId"
          params={{ routeId: a.routeId }}
          search={{ station: nearby.data!.station.name }}
          className="card-surface flex items-center gap-3 p-3.5"
        >
          <RouteChip no={a.routeNo} type={a.routeType} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{a.headsign}</p>
            <p className="tabular text-[11px] text-muted-foreground">{a.plate}</p>
          </div>
          <ArrivalBadge minutes={a.minutes} stopsAway={a.stopsAway} />
        </Link>
      ))}
    </div>
  );
}