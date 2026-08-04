import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, Clock, MapPin, X, Bus } from "lucide-react";
import { searchApi, type SearchResult } from "@/lib/mock/api";
import { useApp } from "@/lib/app-state";
import { EmptyState, RouteChip, Skeleton } from "@/components/kit";

export const Route = createFileRoute("/search")({
  head: () => ({
    meta: [
      { title: "정류장 · 노선 검색 — BUS STOP" },
      { name: "description", content: "자동완성과 최근 검색으로 정류장과 노선을 빠르게 찾으세요." },
      { property: "og:title", content: "정류장 · 노선 검색 — BUS STOP" },
      { property: "og:description", content: "자동완성과 최근 검색으로 정류장과 노선을 빠르게 찾으세요." },
    ],
  }),
  component: SearchPage,
});

function Highlight({ text, term }: { text: string; term: string }) {
  const i = term ? text.indexOf(term) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <b className="text-brand">{text.slice(i, i + term.length)}</b>
      {text.slice(i + term.length)}
    </>
  );
}

function SearchPage() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);

  useEffect(() => {
    if (!q.trim()) {
      setResult(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      void searchApi.query(q).then((r) => {
        setResult(r);
        setLoading(false);
      });
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const commit = (term: string) => dispatch({ type: "addRecent", term });

  return (
    <div className="pb-6">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-card px-3 py-3">
        <button onClick={() => navigate({ to: "/" })} aria-label="뒤로" className="p-1.5">
          <ChevronLeft className="size-5" />
        </button>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="정류장 · 노선 검색"
          className="flex-1 rounded-xl bg-muted px-3 py-2.5 text-sm outline-none"
        />
        {q ? (
          <button onClick={() => setQ("")} aria-label="지우기" className="p-1.5">
            <X className="size-4 text-muted-foreground" />
          </button>
        ) : null}
      </header>

      <div className="space-y-6 px-4 pt-4">
        {!q.trim() ? (
          <>
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-bold">최근 검색</h2>
                {state.recentSearches.length > 0 ? (
                  <button
                    onClick={() => dispatch({ type: "clearRecent" })}
                    className="text-[11px] text-muted-foreground"
                  >
                    전체삭제
                  </button>
                ) : null}
              </div>
              {state.recentSearches.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  최근 검색 기록이 없어요
                </p>
              ) : (
                <ul className="space-y-1">
                  {state.recentSearches.map((t) => (
                    <li key={t} className="flex items-center gap-2 py-2">
                      <Clock className="size-4 text-muted-foreground" />
                      <button onClick={() => setQ(t)} className="flex-1 text-left text-sm">
                        {t}
                      </button>
                      <button
                        onClick={() => dispatch({ type: "removeRecent", term: t })}
                        aria-label="삭제"
                      >
                        <X className="size-3.5 text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-2 text-sm font-bold">인기 정류장</h2>
              <div className="flex flex-wrap gap-2">
                {searchApi.popular.map((p) => (
                  <button
                    key={p}
                    onClick={() => setQ(p)}
                    className="rounded-full border border-line bg-card px-3.5 py-2 text-sm"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : result && (result.stations.length > 0 || result.routes.length > 0) ? (
          <>
            {result.stations.length > 0 ? (
              <section>
                <h2 className="mb-2 text-sm font-bold">정류장</h2>
                <ul>
                  {result.stations.map((s) => (
                    <li key={s.id}>
                      <button
                        onClick={() => {
                          commit(s.name);
                          navigate({
                            to: "/route/$routeId",
                            params: { routeId: s.routeIds[0]! },
                            search: { station: s.name },
                          });
                        }}
                        className="flex w-full items-center gap-3 border-b border-line py-3 text-left"
                      >
                        <MapPin className="size-4 text-brand" />
                        <span className="flex-1 text-sm">
                          <Highlight text={s.name} term={q.trim()} />
                          <span className="ml-2 text-[11px] text-muted-foreground">{s.district}</span>
                        </span>
                        <span className="tabular text-[11px] text-muted-foreground">{s.distance}m</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {result.routes.length > 0 ? (
              <section>
                <h2 className="mb-2 text-sm font-bold">노선</h2>
                <ul>
                  {result.routes.map((r) => (
                    <li key={r.id}>
                      <Link
                        to="/route/$routeId"
                        params={{ routeId: r.id }}
                        search={{ station: "" }}
                        onClick={() => commit(r.no)}
                        className="flex items-center gap-3 border-b border-line py-3"
                      >
                        <Bus className="size-4 text-brand" />
                        <RouteChip no={r.no} type={r.type} />
                        <span className="text-sm text-muted-foreground">{r.headsign}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : result?.suggestion ? (
          <div className="space-y-3">
            <EmptyState title="검색 결과가 없어요" />
            <button
              onClick={() => setQ(result.suggestion!)}
              className="w-full rounded-2xl border border-accent bg-accent/10 px-4 py-3 text-sm font-medium"
            >
              혹시 <b>‘{result.suggestion}’</b>을(를) 찾으시나요?
            </button>
          </div>
        ) : (
          <EmptyState title="검색 결과가 없어요" hint="정류장 이름이나 노선 번호를 확인해 주세요." />
        )}
      </div>
    </div>
  );
}