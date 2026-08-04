import { useState } from "react";
import { Sheet } from "@/components/kit";
import { regionApi } from "@/lib/mock/api";
import { useApp } from "@/lib/app-state";
import { cn } from "@/lib/utils";

export function RegionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch, toast } = useApp();
  const [province, setProvince] = useState(state.province);

  return (
    <Sheet open={open} onClose={onClose} title="지역 선택">
      <div className="grid grid-cols-2 gap-3">
        <div className="max-h-72 overflow-y-auto rounded-2xl bg-muted p-1.5">
          {regionApi.provinces.map((p) => (
            <button
              key={p}
              onClick={() => setProvince(p)}
              className={cn(
                "block w-full rounded-xl px-3 py-2.5 text-left text-sm",
                province === p ? "bg-card font-bold shadow-sm" : "text-muted-foreground",
              )}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="max-h-72 overflow-y-auto rounded-2xl border border-line p-1.5">
          {regionApi.districts(province).map((d) => (
            <button
              key={d}
              onClick={() => {
                dispatch({ type: "setRegion", province, district: d });
                toast(`${province} ${d}(으)로 변경했습니다.`);
                onClose();
              }}
              className={cn(
                "block w-full rounded-xl px-3 py-2.5 text-left text-sm",
                state.province === province && state.district === d
                  ? "bg-primary font-bold text-primary-foreground"
                  : "",
              )}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}