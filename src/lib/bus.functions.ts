import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { BusRoute, Congestion, Station, Vehicle } from "./mock/data";
import type { Arrival } from "./mock/api";
import {
  fetchRouteBusLocations,
  fetchStationArrivals,
  JEONJU_CITY_CODE,
} from "./tago.server";

const supabasePublic = () =>
  createClient<Database>(
    process.env["SUPABASE_URL"]!,
    process.env["SUPABASE_PUBLISHABLE_KEY"]!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );

function mapRouteType(routetp: string): BusRoute["type"] {
  if (routetp.includes("간선")) return "간선";
  if (routetp.includes("지선")) return "지선";
  if (routetp.includes("좌석") || routetp.includes("광역")) return "좌석";
  if (routetp.includes("마을")) return "마을";
  return "간선";
}

function mapCongestion(level?: number): Congestion {
  if (level === undefined) return "normal";
  if (level <= 2) return "easy";
  if (level >= 4) return "busy";
  return "normal";
}

export const syncAllStaticData = createServerFn({ method: "POST" }).handler(async () => {
  const { syncAllStaticData } = await import("./sync.server");
  return syncAllStaticData();
});

export const getStations = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = supabasePublic();
  const { data, error } = await supabase
    .from("stations")
    .select("id, name, ars_id, district, direction, latitude, longitude")
    .eq("city_code", JEONJU_CITY_CODE)
    .order("name");
  if (error) throw error;

  return (data ?? []).map(
    (s): Station => ({
      id: s.id,
      name: s.name,
      district: s.district ?? "전주시",
      arsId: s.ars_id ?? "",
      distance: 0,
      direction: s.direction ?? "",
      routeIds: [],
    }),
  );
});

export const getRoutes = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = supabasePublic();
  const { data, error } = await supabase
    .from("routes")
    .select("id, no, type, headsign, first, last, interval, start_term, end_term")
    .eq("city_code", JEONJU_CITY_CODE)
    .order("no");
  if (error) throw error;

  return (data ?? []).map(
    (r): BusRoute => ({
      id: r.id,
      no: r.no,
      type: r.type as BusRoute["type"],
      headsign: r.headsign,
      first: r.first ?? "",
      last: r.last ?? "",
      interval: r.interval ?? "",
      stops: [],
    }),
  );
});

export const getRouteDetail = createServerFn({ method: "GET" })
  .inputValidator((data: { routeId: string }) => data)
  .handler(async ({ data }) => {
    const supabase = supabasePublic();
    const { data: route, error } = await supabase
      .from("routes")
      .select("id, no, type, headsign, first, last, interval, start_term, end_term")
      .eq("id", data.routeId)
      .single();
    if (error) throw error;
    if (!route) throw new Error("노선을 찾을 수 없습니다.");

    const { data: stops, error: stopsError } = await supabase
      .from("route_stops")
      .select("sequence, direction, station:station_id (id, name, ars_id)")
      .eq("route_id", data.routeId)
      .order("sequence");
    if (stopsError) throw stopsError;

    const stationRows = (stops ?? []).map((s) => {
      const station = s.station as { id: string; name: string; ars_id: string | null } | null;
      return {
        id: station?.id ?? "",
        name: station?.name ?? "",
        arsId: station?.ars_id ?? "",
      };
    });

    return {
      route: {
        id: route.id,
        no: route.no,
        type: route.type as BusRoute["type"],
        headsign: route.headsign,
        first: route.first ?? "",
        last: route.last ?? "",
        interval: route.interval ?? "",
        stops: stationRows.map((s) => s.name),
      } as BusRoute,
      stopIds: stationRows.map((s) => s.id),
    };
  });

export const getStationArrivals = createServerFn({ method: "GET" })
  .inputValidator((data: { stationId: string }) => data)
  .handler(async ({ data }) => {
    const arrivals = await fetchStationArrivals(data.stationId);
    return arrivals.map(
      (a): Arrival => ({
        routeId: a.routeid,
        routeNo: String(a.routeno),
        routeType: mapRouteType(a.routetp ?? ""),
        headsign: "",
        minutes: Math.max(0, Math.round(a.arrtime / 60)),
        stopsAway: a.arrprevstationcnt,
        congestion: a.vehicletp?.includes("저상") ? "easy" : "normal",
        lowFloor: a.vehicletp?.includes("저상") ?? false,
        plate: "",
      }),
    );
  });

export const getRouteVehicles = createServerFn({ method: "GET" })
  .inputValidator((data: { routeId: string }) => data)
  .handler(async ({ data }) => {
    const locations = await fetchRouteBusLocations(data.routeId);
    const supabase = supabasePublic();

    const { data: routeStops, error } = await supabase
      .from("route_stops")
      .select("sequence, station_id")
      .eq("route_id", data.routeId)
      .order("sequence");
    if (error) throw error;

    const stopIndex = new Map((routeStops ?? []).map((s) => [s.station_id, s.sequence]));

    return locations.map(
      (l): Vehicle => ({
        plate: l.vehicleno ?? "",
        index: Math.max(0, (l.nodeid ? stopIndex.get(l.nodeid) ?? 0 : 0) - 1),
        congestion: mapCongestion(l.congestion),
        lowFloor: l.lowplate === "1" || l.lowplate === "Y" || l.lowplate === "LOW",
      }),
    );
  });

export const searchStations = createServerFn({ method: "GET" })
  .inputValidator((data: { q: string }) => data)
  .handler(async ({ data }) => {
    const supabase = supabasePublic();
    const { data: stations, error } = await supabase
      .from("stations")
      .select("id, name, ars_id, district")
      .ilike("name", `%${data.q}%`)
      .limit(20);
    if (error) throw error;

    return (stations ?? []).map(
      (s): Station => ({
        id: s.id,
        name: s.name,
        district: s.district ?? "전주시",
        arsId: s.ars_id ?? "",
        distance: 0,
        direction: "",
        routeIds: [],
      }),
    );
  });

export const getStationRoutes = createServerFn({ method: "GET" })
  .inputValidator((data: { stationId: string }) => data)
  .handler(async ({ data }) => {
    const supabase = supabasePublic();
    const { data: rows, error } = await supabase
      .from("route_stops")
      .select("route:route_id (id, no, type, headsign)")
      .eq("station_id", data.stationId);
    if (error) throw error;

    return (rows ?? []).map((r) => {
      const route = r.route as { id: string; no: string; type: string; headsign: string } | null;
      return route?.id ?? "";
    });
  });
