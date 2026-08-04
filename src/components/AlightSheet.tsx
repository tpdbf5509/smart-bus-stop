import { useState } from "react";
import { Sheet, ChipGroup, Toggle } from "@/components/kit";
import { useApp } from "@/lib/app-state";
import type { BusRoute } from "@/lib/mock/data";

export function AlightSheet({
  open,
  onClose,
  route,
  defaultDestination,
}: {
  open: boolean;
  onClose: () => void;
  route: BusRoute;
  defaultDestination: string;
}) {
  const { dispatch, toast } = useApp();
  const [destination, setDestination] = useState(defaultDestination);
  const [notifyBefore, setNotifyBefore] = useState(1);
  const [vibrate, setVibrate] = useState(true);
  const [sound, setSound] = useState(false);

  return (
    <Sheet open={open} onClose={onClose} title="하차 알림 설정">
      <dl className="mb-5 space-y-2 rounded-2xl bg-muted p-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">노선</dt>
          <dd className="font-semibold">{route.no}번</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">하차 정류장</dt>
          <dd className="font-semibold">{destination}</dd>
        </div>
      </dl>

      <p className="mb-2 text-sm font-semibold">하차 정류장 선택</p>
      <div className="mb-5 max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-line p-2">
        {route.stops.map((s) => (
          <button
            key={s}
            onClick={() => setDestination(s)}
            className={`block w-full rounded-xl px-3 py-2 text-left text-sm ${
              destination === s ? "bg-primary font-semibold text-primary-foreground" : ""
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <p className="mb-2 text-sm font-semibold">알려줄 시점</p>
      <div className="mb-5">
        <ChipGroup
          value={notifyBefore}
          onChange={setNotifyBefore}
          options={[
            { value: 0, label: "도착 시" },
            { value: 1, label: "1정거장 전" },
            { value: 2, label: "2정거장 전" },
          ]}
        />
      </div>

      <div className="mb-6 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">진동</span>
          <Toggle checked={vibrate} onChange={setVibrate} label="진동" />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">소리</span>
          <Toggle checked={sound} onChange={setSound} label="소리" />
        </div>
      </div>

      <button
        onClick={() => {
          const idx = route.stops.indexOf(destination);
          const total = Math.max(3, idx >= 0 ? idx : 4);
          dispatch({
            type: "startAlight",
            session: {
              routeNo: route.no,
              routeId: route.id,
              destination,
              stopsLeft: Math.min(4, total),
              totalStops: Math.min(4, total),
              notifyBefore,
              vibrate,
              sound,
              arrived: false,
            },
          });
          toast(`${destination} 하차 알림을 시작했습니다.`);
          onClose();
        }}
        className="w-full rounded-full bg-primary py-3.5 text-sm font-bold text-primary-foreground"
      >
        하차 알림 시작
      </button>
    </Sheet>
  );
}