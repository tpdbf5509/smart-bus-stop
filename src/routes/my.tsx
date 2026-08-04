import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Bus, ChevronRight, MapPin } from "lucide-react";
import { useApp } from "@/lib/app-state";
import { Toggle } from "@/components/kit";
import { RegionModal } from "@/components/RegionModal";

export const Route = createFileRoute("/my")({
  head: () => ({
    meta: [
      { title: "마이 — BUS STOP" },
      { name: "description", content: "지역 설정, 알림 권한, 앱 환경설정을 관리하세요." },
      { property: "og:title", content: "마이 — BUS STOP" },
      { property: "og:description", content: "지역 설정, 알림 권한, 앱 환경설정을 관리하세요." },
    ],
  }),
  component: MyPage,
});

function MyPage() {
  const { state, toast } = useApp();
  const [regionOpen, setRegionOpen] = useState(false);
  const [push, setPush] = useState(true);
  const [gps, setGps] = useState(true);
  const [bigText, setBigText] = useState(false);

  return (
    <div className="space-y-5 px-4 pt-4">
      <h1 className="text-xl font-extrabold">마이</h1>

      <div className="card-surface flex items-center gap-3 p-4">
        <div className="flex size-12 items-center justify-center rounded-full bg-brand/12 text-brand">
          <Bus className="size-6" />
        </div>
        <div>
          <p className="text-sm font-bold">전주 시민</p>
          <p className="tabular text-[11px] text-muted-foreground">
            잔액 {state.balance.toLocaleString("ko-KR")}원 · 이번 달 24회 이용
          </p>
        </div>
      </div>

      <section className="card-surface divide-y divide-line">
        <button
          onClick={() => setRegionOpen(true)}
          className="flex w-full items-center gap-3 px-4 py-4 text-left"
        >
          <MapPin className="size-4 text-brand" />
          <span className="flex-1 text-sm font-medium">지역 설정</span>
          <span className="text-xs text-muted-foreground">
            {state.province} {state.district}
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </button>

        {[
          ["푸시 알림", push, setPush] as const,
          ["위치 정보 사용", gps, setGps] as const,
          ["큰 글씨 모드", bigText, setBigText] as const,
        ].map(([label, v, set]) => (
          <div key={label} className="flex items-center gap-3 px-4 py-4">
            <span className="flex-1 text-sm font-medium">{label}</span>
            <Toggle
              checked={v}
              label={label}
              onChange={(next) => {
                set(next);
                toast(`${label}을(를) ${next ? "켰습니다" : "껐습니다"}.`);
              }}
            />
          </div>
        ))}
      </section>

      <p className="pb-4 text-center text-[11px] text-muted-foreground">
        BUS STOP 프로토타입 v0.3 · 데모 데이터로 동작합니다
      </p>

      <RegionModal open={regionOpen} onClose={() => setRegionOpen(false)} />
    </div>
  );
}