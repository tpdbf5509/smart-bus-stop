import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, Star, Accessibility, Bus } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { routeApi } from "@/lib/mock/api";
import { CONGESTION_LABEL } from "@/lib/mock/data";
import { CongestionDot, ErrorState, ListSkeleton } from "@/components/kit";
import { AlightSheet } from "@/components/AlightSheet";
import { useApp } from "@/lib/app-state";
import { cn } from "@/lib/utils";

type SearchParams = { station: string };

export const Route = createFileRoute("/route/$routeId")({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    station: typeof search["station"] === "string" ? search["station"] : "",
  }),
  head: () => ({
    meta: [
      { title: "실시간 버스 위치 — BUS STOP" },
      {
        name: "description",
        content: "노선 타임라인에서 버스의 현재 위치, 혼잡도, 저상버스 여부를 확인하세요.",
      },
      { property: "og:title", content: "실시간 버스 위치 — BUS STOP" },
      {
        property: "og:description",
        content: "노선 타임라인에서 버스의 현재 위치, 혼잡도, 저상버스 여부를 확인하세요.",
      },
    ],
  }),
  component: RouteDetailPage,
});

function RouteDetailPage() {
  const { routeId } = Route.useParams();
  const { station } = Route.useSearch();
  const { state, dispatch, toast } = useApp();
  const [tick, setTick] = useState(0);
  const [ago, setAgo] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  const detail = useAsync(() => routeApi.realtimeDetail(routeId, station), [routeId, station, tick]);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 15000);
    const a = setInterval(() => setAgo((v) => v + 1), 1000);
    return () => {
      clearInterval(t);
      clearInterval(a);
    };
  }, []);

  useEffect(() => setAgo(0), [tick]);

  const isFav = state.favoriteRouteIds.includes(routeId);

  return (
    <div className="pb-6">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-card/95 px-3 py-3 backdrop-blur">
        <Link to="/bus" aria-label="뒤로" className="rounded-full p-1.5">
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold">
            {detail.data ? `${detail.data.route.no}번` : "노선"}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {detail.data?.route.headsign ?? ""}
          </p>
        </div>
        <button
          aria-label="노선 즐겨찾기"
          onClick={() => {
            dispatch({ type: "toggleFavoriteRoute", routeId });
            toast(isFav ? "즐겨찾기에서 제거했습니다." : "즐겨찾기에 추가했습니다.");
          }}
          className="rounded-full p-2"
        >
          <Star className={cn("size-5", isFav ? "fill-warn text-warn" : "text-muted-foreground")} />
        </button>
      </header>

      <div className="px-4 pt-4">
        {detail.loading ? (
          <ListSkeleton rows={5} />
        ) : detail.error ? (
          <ErrorState message={detail.error} onRetry={() => detail.reload()} />
        ) : detail.data ? (
          <>
            <dl className="mb-3 grid grid-cols-3 gap-2 rounded-2xl bg-card p-4 text-center shadow-[var(--shadow-card)]">
              {[
                ["첫차", detail.data.route.first],
                ["막차", detail.data.route.last],
                ["배차", detail.data.route.interval],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="tabular mt-0.5 text-sm font-bold">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mb-4 flex items-center justify-between rounded-full bg-ok-soft px-4 py-2">
              <span className="text-xs font-bold text-ok">
                현재 {detail.data.runningCount}대 운행 중
              </span>
              <span className="text-[11px] text-muted-foreground">
                {ago < 3 ? "방금 업데이트" : `${ago}초 전`}
              </span>
            </div>

            <ol className="relative pl-1">
              {detail.data.route.stops.map((stop, i) => {
                const bus = detail.data!.vehicles.find((v) => v.index === i);
                const mine = i === detail.data!.myStopIndex;
                const passed = i < (detail.data!.vehicles[0]?.index ?? 0);
                return (
                  <li key={`${stop}-${i}`} className="relative flex gap-3 pb-1">
                    <div className="relative flex w-6 flex-col items-center">
                      <span
                        className={cn(
                          "z-10 mt-3 size-3 rounded-full border-2",
                          mine
                            ? "border-brand bg-brand"
                            : passed
                              ? "border-line bg-background"
                              : "border-primary bg-card",
                        )}
                      />
                      {i < detail.data!.route.stops.length - 1 ? (
                        <span className="absolute top-4 h-full w-0.5 bg-line" />
                      ) : null}
                    </div>
                    <div className="flex-1 pb-3">
                      <div
                        className={cn(
                          "flex items-center justify-between rounded-xl px-3 py-2",
                          mine ? "bg-brand/10" : "",
                        )}
                      >
                        <div>
                          <p
                            className={cn(
                              "text-sm",
                              mine ? "font-extrabold" : passed ? "text-muted-foreground" : "font-medium",
                            )}
                          >
                            {stop}
                          </p>
                          {mine ? (
                            <p className="text-[11px] font-semibold text-brand">⟵ 내 정류장</p>
                          ) : null}
                        </div>
                        {i === 0 ? (
                          <span className="text-[11px] text-muted-foreground">기점</span>
                        ) : i === detail.data!.route.stops.length - 1 ? (
                          <span className="text-[11px] text-muted-foreground">종점</span>
                        ) : null}
                      </div>

                      {bus ? (
                        <div className="mt-1 ml-1 flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2">
                          <Bus className="size-4 text-brand" />
                          <div>
                            <p className="tabular text-xs font-bold">{bus.plate}</p>
                            <div className="mt-0.5 flex items-center gap-2">
                              <CongestionDot level={bus.congestion} />
                              {bus.lowFloor ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ok">
                                  <Accessibility className="size-3" /> 저상버스
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <span className="ml-auto text-[11px] font-semibold text-brand">
                            {CONGESTION_LABEL[bus.congestion]} 운행 중
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>

            <button
              onClick={() => setSheetOpen(true)}
              className="sticky bottom-4 mt-2 w-full rounded-full bg-primary py-3.5 text-sm font-bold text-primary-foreground shadow-[var(--shadow-float)]"
            >
              하차 알림 설정
            </button>

            <AlightSheet
              open={sheetOpen}
              onClose={() => setSheetOpen(false)}
              route={detail.data.route}
              defaultDestination={
                detail.data.route.stops[
                  Math.min(detail.data.myStopIndex + 2, detail.data.route.stops.length - 1)
                ] ?? detail.data.route.stops[0]!
              }
            />
          </>
        ) : null}
      </div>
    </div>
  );
}