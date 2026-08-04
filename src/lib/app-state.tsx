import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { alertApi } from "./mock/api";

export type AlightSession = {
  routeNo: string;
  routeId: string;
  destination: string;
  stopsLeft: number;
  totalStops: number;
  notifyBefore: number;
  vibrate: boolean;
  sound: boolean;
  arrived: boolean;
};

type State = {
  province: string;
  district: string;
  balance: number;
  favoriteRouteIds: string[];
  alight: AlightSession | null;
  recentSearches: string[];
};

type Action =
  | { type: "setRegion"; province: string; district: string }
  | { type: "setBalance"; balance: number }
  | { type: "toggleFavoriteRoute"; routeId: string }
  | { type: "startAlight"; session: AlightSession }
  | { type: "tickAlight" }
  | { type: "extendAlight" }
  | { type: "endAlight" }
  | { type: "addRecent"; term: string }
  | { type: "removeRecent"; term: string }
  | { type: "clearRecent" };

const initialState: State = {
  province: "전북특별자치도",
  district: "전주시",
  balance: 12400,
  favoriteRouteIds: ["r119", "r270"],
  alight: null,
  recentSearches: ["전북대학교병원(중앙)", "119"],
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "setRegion":
      return { ...state, province: action.province, district: action.district };
    case "setBalance":
      return { ...state, balance: action.balance };
    case "toggleFavoriteRoute":
      return {
        ...state,
        favoriteRouteIds: state.favoriteRouteIds.includes(action.routeId)
          ? state.favoriteRouteIds.filter((id) => id !== action.routeId)
          : [...state.favoriteRouteIds, action.routeId],
      };
    case "startAlight":
      return { ...state, alight: action.session };
    case "tickAlight": {
      if (!state.alight || state.alight.arrived) return state;
      const stopsLeft = Math.max(0, state.alight.stopsLeft - 1);
      return { ...state, alight: { ...state.alight, stopsLeft, arrived: stopsLeft === 0 } };
    }
    case "extendAlight":
      return state.alight
        ? { ...state, alight: { ...state.alight, stopsLeft: 1, arrived: false } }
        : state;
    case "endAlight":
      return { ...state, alight: null };
    case "addRecent":
      return {
        ...state,
        recentSearches: [action.term, ...state.recentSearches.filter((t) => t !== action.term)].slice(0, 8),
      };
    case "removeRecent":
      return { ...state, recentSearches: state.recentSearches.filter((t) => t !== action.term) };
    case "clearRecent":
      return { ...state, recentSearches: [] };
    default:
      return state;
  }
}

type Toast = { id: number; message: string };

type Ctx = {
  state: State;
  dispatch: React.Dispatch<Action>;
  toast: (message: string) => void;
  toasts: Toast[];
};

const AppContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const toast = useCallback((message: string) => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
  }, []);

  // 하차 알림 시뮬레이션: 10초마다 한 정거장 감소
  const active = state.alight && !state.alight.arrived;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => dispatch({ type: "tickAlight" }), 10000);
    return () => clearInterval(timer);
  }, [active]);

  const arrived = state.alight?.arrived;
  const dest = state.alight?.destination;
  useEffect(() => {
    if (!arrived || !dest) return;
    void alertApi.push({
      kind: "alight",
      title: `${dest} 하차 알림 완료`,
      sub: "하차 알림",
    });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate?.(400);
      } catch {
        /* 시뮬레이션 환경에서는 무시 */
      }
    }
  }, [arrived, dest]);

  const value = useMemo(() => ({ state, dispatch, toast, toasts }), [state, toast, toasts]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppStateProvider");
  return ctx;
}