import {
  POPULAR,
  REGIONS,
  type BusRoute,
  type Congestion,
  type Station,
  type Vehicle,
} from "./data";
import {
  getRouteDetail,
  getRouteVehicles,
  getRoutes,
  getStationArrivals,
  getStations,
  searchStations,
} from "../bus.functions";

/**
 * API layer. Station/route/search now call real TAGO server functions;
 * favorite/card/alert remain mocked until their backend arrives.
 * Namespaces: station / route / favorite / card / alert / search
 */

const delay = (ms = 420) => new Promise((r) => setTimeout(r, ms));

function seeded(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

const CONGESTIONS: Congestion[] = ["easy", "normal", "busy"];

export type Arrival = {
  routeId: string;
  routeNo: string;
  routeType: BusRoute["type"];
  headsign: string;
  minutes: number;
  stopsAway: number;
  congestion: Congestion;
  lowFloor: boolean;
  plate: string;
};

function tickOffset() {
  return Math.floor(Date.now() / 15000);
}

function buildArrival(route: BusRoute, station: Station, nth: number): Arrival {
  const rnd = seeded(route.id + station.id + nth);
  const base = 2 + Math.floor(rnd() * 9) + nth * 8;
  const drift = tickOffset() % 6;
  const minutes = Math.max(0, base - drift);
  return {
    routeId: route.id,
    routeNo: route.no,
    routeType: route.type,
    headsign: route.headsign,
    minutes,
    stopsAway: Math.max(0, Math.round(minutes / 1.6)),
    congestion: CONGESTIONS[Math.floor(rnd() * 3)]!,
    lowFloor: rnd() > 0.45,
    plate: `전북 70자 ${1000 + Math.floor(rnd() * 8999)}`,
  };
}

export const stationApi = {
  async nearby(): Promise<Station[]> {
    await delay();
    const stations = await getStations({ data: undefined });
    return stations.slice(0, 20).map((s) => ({ ...s, distance: 0, routeIds: [] }));
  },
  async nearest(): Promise<Station> {
    await delay(300);
    const stations = await getStations({ data: undefined });
    if (!stations.length) throw new Error("주변 정류장 정보가 없습니다.");
    return { ...stations[0]!, distance: 0, routeIds: [] };
  },
  async detail(id: string): Promise<Station> {
    await delay(300);
    const stations = await getStations({ data: undefined });
    const s = stations.find((x) => x.id === id);
    if (!s) throw new Error("정류장을 찾을 수 없습니다.");
    return { ...s, distance: 0, routeIds: [] };
  },
  async arrivals(stationId: string): Promise<Arrival[]> {
    await delay(360);
    return getStationArrivals({ data: { stationId } });
  },
};

export type RouteDetail = {
  route: BusRoute;
  vehicles: Vehicle[];
  runningCount: number;
  myStopIndex: number;
  updatedAt: number;
};

export const routeApi = {
  async list(): Promise<BusRoute[]> {
    await delay();
    return ROUTES;
  },
  async running(): Promise<Array<BusRoute & { running: number; nearest: number }>> {
    await delay();
    return ROUTES.map((r) => {
      const rnd = seeded(r.id + tickOffset());
      return { ...r, running: 1 + Math.floor(rnd() * 4), nearest: 1 + Math.floor(rnd() * 12) };
    });
  },
  async realtimeDetail(routeId: string, stationName?: string): Promise<RouteDetail> {
    await delay(380);
    const route = routeById(routeId);
    if (!route) throw new Error("노선 정보를 불러오지 못했습니다.");
    const t = tickOffset();
    const rnd = seeded(routeId);
    const count = 2 + Math.floor(rnd() * 2);
    const vehicles: Vehicle[] = Array.from({ length: count }, (_, i) => {
      const r2 = seeded(routeId + i);
      const start = Math.floor(r2() * route.stops.length);
      return {
        plate: `전북 70자 ${1000 + Math.floor(r2() * 8999)}`,
        index: (start + t) % route.stops.length,
        congestion: CONGESTIONS[Math.floor(r2() * 3)]!,
        lowFloor: r2() > 0.4,
      };
    }).sort((a, b) => a.index - b.index);
    const myStopIndex = stationName
      ? Math.max(0, route.stops.indexOf(stationName))
      : Math.floor(route.stops.length / 2);
    return { route, vehicles, runningCount: count, myStopIndex, updatedAt: Date.now() };
  },
};

export type FavoriteItem = {
  id: string;
  stationId: string;
  stationName: string;
  routeId: string;
  routeNo: string;
  label?: string | undefined;
  icon?: "home" | "work" | "school" | "star" | undefined;
};

let favorites: FavoriteItem[] = [
  {
    id: "f1",
    stationId: "s101",
    stationName: "종합경기장",
    routeId: "r119",
    routeNo: "119",
    label: "집",
    icon: "home",
  },
  {
    id: "f2",
    stationId: "s105",
    stationName: "서부신시가지",
    routeId: "r270",
    routeNo: "270",
    label: "회사",
    icon: "work",
  },
  {
    id: "f3",
    stationId: "s102",
    stationName: "전북대학교병원(중앙)",
    routeId: "r119",
    routeNo: "119",
    icon: "star",
  },
];

export const favoriteApi = {
  async list(): Promise<FavoriteItem[]> {
    await delay(280);
    return [...favorites];
  },
  async rename(id: string, label: string, icon: FavoriteItem["icon"]) {
    await delay(200);
    favorites = favorites.map((f) => (f.id === id ? { ...f, label, icon } : f));
    return [...favorites];
  },
  async remove(id: string) {
    await delay(200);
    favorites = favorites.filter((f) => f.id !== id);
    return [...favorites];
  },
  async toggleRoute(routeId: string) {
    await delay(150);
    return favorites.some((f) => f.routeId === routeId);
  },
};

export type CardTx = {
  id: string;
  title: string;
  sub: string;
  amount: number;
  at: string;
};

let balance = 12400;
const txs: CardTx[] = [
  { id: "t1", title: "119번 승차", sub: "종합경기장", amount: -1450, at: "오늘 08:12" },
  { id: "t2", title: "270번 환승", sub: "서부신시가지", amount: 0, at: "오늘 08:41" },
  { id: "t3", title: "충전", sub: "간편결제", amount: 10000, at: "어제 19:02" },
  { id: "t4", title: "385번 승차", sub: "객사", amount: -1450, at: "어제 18:20" },
];

export const cardApi = {
  async summary() {
    await delay(300);
    return { balance, number: "1234 **** **** 9902", txs: [...txs] };
  },
  async charge(amount: number) {
    await delay(500);
    balance += amount;
    txs.unshift({
      id: `t${Date.now()}`,
      title: "충전",
      sub: "간편결제",
      amount,
      at: "방금",
    });
    return balance;
  },
};

export type AlertRule = {
  id: string;
  stationName: string;
  routeNo: string;
  mode: "time" | "stops";
  value: number;
  vibrate: boolean;
  sound: boolean;
  days: number[];
  enabled: boolean;
};

export type AlertLog = {
  id: string;
  kind: "arrival" | "alight" | "card" | "notice";
  title: string;
  sub: string;
  at: string;
  day: "오늘" | "어제";
  read: boolean;
};

let rules: AlertRule[] = [
  {
    id: "a1",
    stationName: "종합경기장",
    routeNo: "119",
    mode: "time",
    value: 3,
    vibrate: true,
    sound: false,
    days: [1, 2, 3, 4, 5],
    enabled: true,
  },
  {
    id: "a2",
    stationName: "서부신시가지",
    routeNo: "270",
    mode: "stops",
    value: 2,
    vibrate: true,
    sound: true,
    days: [],
    enabled: false,
  },
];

let logs: AlertLog[] = [
  {
    id: "l1",
    kind: "arrival",
    title: "119번이 2정거장 전입니다",
    sub: "종합경기장 · 도착 알림",
    at: "08:12",
    day: "오늘",
    read: false,
  },
  {
    id: "l2",
    kind: "alight",
    title: "덕진공원 하차 알림 완료",
    sub: "하차 알림",
    at: "08:24",
    day: "오늘",
    read: false,
  },
  {
    id: "l3",
    kind: "card",
    title: "버스카드 잔액 부족 (2,300원)",
    sub: "카드",
    at: "19:05",
    day: "어제",
    read: true,
  },
  {
    id: "l4",
    kind: "notice",
    title: "270번 임시 우회 안내",
    sub: "공지 · 서부신시가지 구간",
    at: "10:30",
    day: "어제",
    read: true,
  },
];

export const alertApi = {
  async listRules() {
    await delay(260);
    return [...rules];
  },
  async updateRule(id: string, patch: Partial<AlertRule>) {
    await delay(180);
    rules = rules.map((r) => (r.id === id ? { ...r, ...patch } : r));
    return [...rules];
  },
  async history() {
    await delay(300);
    return [...logs];
  },
  async push(log: Omit<AlertLog, "id" | "read" | "day" | "at">) {
    const now = new Date();
    logs = [
      {
        ...log,
        id: `l${Date.now()}`,
        read: false,
        day: "오늘",
        at: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      },
      ...logs,
    ];
    return [...logs];
  },
  async markRead(id: string) {
    logs = logs.map((l) => (l.id === id ? { ...l, read: true } : l));
    return [...logs];
  },
  async markAllRead() {
    logs = logs.map((l) => ({ ...l, read: true }));
    return [...logs];
  },
};

function levenshtein(a: string, b: string) {
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

export type SearchResult = {
  stations: Station[];
  routes: BusRoute[];
  suggestion?: string | undefined;
};

export const searchApi = {
  popular: POPULAR,
  async query(q: string): Promise<SearchResult> {
    await delay(260);
    const term = q.trim();
    if (!term) return { stations: [], routes: [] };
    const stations = STATIONS.filter((s) => s.name.includes(term));
    const routes = ROUTES.filter(
      (r) => r.no.includes(term) || r.headsign.includes(term),
    );
    if (stations.length === 0 && routes.length === 0) {
      const candidate = STATIONS.map((s) => ({
        name: s.name,
        d: Math.min(
          ...Array.from({ length: Math.max(1, s.name.length - term.length + 1) }, (_, i) =>
            levenshtein(term, s.name.slice(i, i + term.length)),
          ),
        ),
      }))
        .filter((c) => c.d <= 2)
        .sort((a, b) => a.d - b.d)[0];
      return { stations: [], routes: [], suggestion: candidate?.name };
    }
    return { stations, routes };
  },
};

export const regionApi = {
  provinces: Object.keys(REGIONS),
  districts: (p: string) => REGIONS[p] ?? [],
};