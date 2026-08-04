import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAsync } from "@/hooks/useAsync";
import { cardApi } from "@/lib/mock/api";
import { ChipGroup, ErrorState, ListSkeleton, Sheet, Toggle } from "@/components/kit";
import { useApp } from "@/lib/app-state";

export const Route = createFileRoute("/card")({
  head: () => ({
    meta: [
      { title: "모바일 버스카드 — BUS STOP" },
      { name: "description", content: "버스카드 잔액을 확인하고 간편하게 충전하세요." },
      { property: "og:title", content: "모바일 버스카드 — BUS STOP" },
      { property: "og:description", content: "버스카드 잔액을 확인하고 간편하게 충전하세요." },
    ],
  }),
  component: CardPage,
});

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

function CardPage() {
  const { dispatch, toast } = useApp();
  const summary = useAsync(() => cardApi.summary(), []);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(10000);
  const [auto, setAuto] = useState(false);
  const [charging, setCharging] = useState(false);

  return (
    <div className="space-y-5 px-4 pt-4">
      <h1 className="text-xl font-extrabold">버스카드</h1>

      {summary.loading ? (
        <ListSkeleton rows={3} />
      ) : summary.error ? (
        <ErrorState message={summary.error} onRetry={() => summary.reload()} />
      ) : summary.data ? (
        <>
          <div className="rounded-3xl bg-primary p-6 text-primary-foreground shadow-[var(--shadow-float)]">
            <p className="text-xs opacity-70">잔액</p>
            <p className="tabular mt-1 text-3xl font-extrabold">{won(summary.data.balance)}</p>
            <p className="tabular mt-4 text-xs opacity-70">{summary.data.number}</p>
            <button
              onClick={() => setOpen(true)}
              className="mt-4 w-full rounded-full bg-accent py-3 text-sm font-bold text-accent-foreground"
            >
              충전하기
            </button>
          </div>

          <section>
            <h2 className="mb-2 text-base font-bold">이용 내역</h2>
            <ul className="card-surface divide-y divide-line">
              {summary.data.txs.map((t) => (
                <li key={t.id} className="flex items-center justify-between px-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold">{t.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {t.sub} · {t.at}
                    </p>
                  </div>
                  <span
                    className={`tabular text-sm font-bold ${t.amount > 0 ? "text-ok" : t.amount === 0 ? "text-muted-foreground" : ""}`}
                  >
                    {t.amount === 0 ? "무료환승" : `${t.amount > 0 ? "+" : ""}${won(t.amount)}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title="충전 금액 선택">
        <div className="mb-5">
          <ChipGroup
            value={amount}
            onChange={setAmount}
            options={[5000, 10000, 20000, 30000, 50000].map((v) => ({
              value: v,
              label: won(v),
            }))}
          />
        </div>
        <div className="mb-6 flex items-center justify-between rounded-2xl bg-muted px-4 py-3">
          <div>
            <p className="text-sm font-semibold">자동충전</p>
            <p className="text-[11px] text-muted-foreground">잔액 2,000원 미만이면 자동으로 충전</p>
          </div>
          <Toggle checked={auto} onChange={setAuto} label="자동충전" />
        </div>
        <button
          disabled={charging}
          onClick={async () => {
            setCharging(true);
            const balance = await cardApi.charge(amount);
            dispatch({ type: "setBalance", balance });
            await summary.reload(true);
            setCharging(false);
            setOpen(false);
            toast(`${won(amount)} 충전이 완료되었습니다.`);
          }}
          className="w-full rounded-full bg-primary py-3.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          {charging ? "충전 중..." : `${won(amount)} 충전하기`}
        </button>
      </Sheet>
    </div>
  );
}