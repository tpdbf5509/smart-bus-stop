import { z } from "zod";

const TAGO_BASE = "http://apis.data.go.kr/1613000";

const apiKey = () => {
  const key = process.env["PUBLIC_DATA_API_KEY"];
  if (!key) throw new Error("PUBLIC_DATA_API_KEY is not configured");
  return key;
};

export const JEONJU_CITY_CODE = "4513";

async function tagoFetch<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${TAGO_BASE}${path}`);
  const key = apiKey();
  // 공공데이터포털은 "URL 인코딩 인증키"를 제공합니다. 이미 인코딩된 키를
  // URLSearchParams.set에 넣으면 이중 인코딩되어 403이 발생하므로, %가
  // 포함된 키는 먼저 디코딩합니다.
  url.searchParams.set("serviceKey", key.includes("%") ? decodeURIComponent(key) : key);
  url.searchParams.set("_type", "json");
  url.searchParams.set("numOfRows", "1000");
  url.searchParams.set("pageNo", "1");
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`TAGO API error: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as {
    response?: {
      header?: { resultCode?: string; resultMsg?: string };
      body?: { items?: { item?: T | T[] } };
    };
  };

  const header = data.response?.header;
  if (header && header.resultCode !== "00" && header.resultCode !== undefined) {
    throw new Error(`TAGO API error: ${header.resultCode} - ${header.resultMsg ?? "unknown"}`);
  }

  const items = data.response?.body?.items?.item;
  if (!items) return [] as unknown as T;
  return Array.isArray(items) ? (items as T) : ([items] as unknown as T);
}

export const RouteSchema = z.object({
  routeid: z.string(),
  routeno: z.string().or(z.number()).transform((v) => String(v)),
  routetp: z.string(),
  startnodenm: z.string().optional(),
  endnodenm: z.string().optional(),
  startvehicletime: z.string().optional(),
  endvehicletime: z.string().optional(),
  intervaltime: z.string().optional().or(z.number().optional()),
  companynm: z.string().optional(),
});

export const StationSchema = z.object({
  nodeid: z.string(),
  nodenm: z.string(),
  nodeno: z.string().optional().or(z.number().optional()),
  gpslati: z.number().or(z.string()).transform((v) => Number(v)),
  gpslong: z.number().or(z.string()).transform((v) => Number(v)),
});

export const RouteStopSchema = z.object({
  nodeid: z.string(),
  nodenm: z.string(),
  nodeord: z.number().or(z.string()).transform((v) => Number(v)),
  direction: z.string().optional(),
});

export const ArrivalSchema = z.object({
  routeid: z.string(),
  routeno: z.string().or(z.number()).transform((v) => String(v)),
  routetp: z.string().optional(),
  arrprevstationcnt: z.number().or(z.string()).transform((v) => Number(v)),
  arrtime: z.number().or(z.string()).transform((v) => Number(v)),
  vehicletp: z.string().optional(),
});

export const BusLocationSchema = z.object({
  routeid: z.string().optional(),
  vehicleno: z.string().or(z.number()).optional().transform((v) => (v ? String(v) : undefined)),
  nodeid: z.string().optional(),
  nodenm: z.string().optional(),
  gpslati: z.number().or(z.string()).optional().transform((v) => (v !== undefined ? Number(v) : undefined)),
  gpslong: z.number().or(z.string()).optional().transform((v) => (v !== undefined ? Number(v) : undefined)),
  lowplate: z.string().optional(),
  congestion: z.number().or(z.string()).optional().transform((v) => (v !== undefined ? Number(v) : undefined)),
});

export type TagoRoute = z.infer<typeof RouteSchema>;
export type TagoStation = z.infer<typeof StationSchema>;
export type TagoRouteStop = z.infer<typeof RouteStopSchema>;
export type TagoArrival = z.infer<typeof ArrivalSchema>;
export type TagoBusLocation = z.infer<typeof BusLocationSchema>;

export async function fetchCityCodeList() {
  return tagoFetch<{ citycode: string; cityname: string }[]>("/BusRouteInfoInqireService/getCtyCodeList", {});
}

export async function fetchRouteList(cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/BusRouteInfoInqireService/getRouteNoList", { cityCode });
  return rows.map((r) => RouteSchema.parse(r));
}

export async function fetchRouteInfo(routeId: string, cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/BusRouteInfoInqireService/getRouteInfoIem", { cityCode, routeId });
  return rows[0] ? RouteSchema.parse(rows[0]) : null;
}

export async function fetchRouteStops(routeId: string, cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/BusRouteInfoInqireService/getRouteAcctoThrghSttnList", { cityCode, routeId });
  return rows.map((r) => RouteStopSchema.parse(r));
}

export async function fetchStationArrivals(stationId: string, cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList", {
    cityCode,
    nodeId: stationId,
  });
  return rows.map((r) => ArrivalSchema.parse(r));
}

export async function fetchRouteBusLocations(routeId: string, cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/BusLcInfoInqireService/getRouteAcctoBusLcList", {
    cityCode,
    routeId,
  });
  return rows.map((r) => BusLocationSchema.parse(r));
}

export async function fetchStationByKeyword(keyword: string, cityCode = JEONJU_CITY_CODE) {
  const rows = await tagoFetch<unknown[]>("/BusSttnInfoInqireService/getSttnNoList", { cityCode, keyword });
  return rows.map((r) => StationSchema.parse(r));
}
