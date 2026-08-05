import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  fetchRouteList,
  fetchRouteStops,
  fetchStationByKeyword,
  JEONJU_CITY_CODE,
  type TagoRoute,
  type TagoRouteStop,
  type TagoStation,
} from "./tago.server";

function getSupabaseAdmin() {
  return createClient<Database>(
    process.env["SUPABASE_URL"]!,
    process.env["SUPABASE_SERVICE_ROLE_KEY"]!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}

function mapRouteType(routetp: string): "간선" | "지선" | "좌석" | "마을" {
  if (routetp.includes("간선")) return "간선";
  if (routetp.includes("지선")) return "지선";
  if (routetp.includes("좌석") || routetp.includes("광역")) return "좌석";
  if (routetp.includes("마을")) return "마을";
  return "간선";
}

export async function syncAllRoutes() {
  const supabase = getSupabaseAdmin();
  const routes = await fetchRouteList();

  const upserts = routes.map((r: TagoRoute) => ({
    id: r.routeid,
    no: r.routeno,
    type: mapRouteType(r.routetp),
    headsign: `${r.startnodenm ?? ""} ↔ ${r.endnodenm ?? ""}`.replace(/^ ↔ | ↔ $/g, ""),
    first: r.startvehicletime ? String(r.startvehicletime).slice(0, 2) + ":" + String(r.startvehicletime).slice(2, 4) : null,
    last: r.endvehicletime ? String(r.endvehicletime).slice(0, 2) + ":" + String(r.endvehicletime).slice(2, 4) : null,
    interval: r.intervaltime ? `${r.intervaltime}분` : null,
    start_term: r.startnodenm ?? null,
    end_term: r.endnodenm ?? null,
    company_name: r.companynm ?? null,
    city_code: JEONJU_CITY_CODE,
  }));

  const { error } = await supabase.from("routes").upsert(upserts, { onConflict: "id" });
  if (error) throw error;
  return { count: upserts.length };
}

export async function syncAllStations() {
  const supabase = getSupabaseAdmin();
  // 전주시 주요 정류장 키워드 목록으로 검색
  const keywords = ["전주", "덕진", "완산", "효자", "송천", "인후", "객사", "한옥", "역"];
  const seen = new Map<string, TagoStation>();

  for (const keyword of keywords) {
    const stations = await fetchStationByKeyword(keyword);
    for (const s of stations) {
      if (!seen.has(s.nodeid)) seen.set(s.nodeid, s);
    }
  }

  const upserts = Array.from(seen.values()).map((s) => ({
    id: s.nodeid,
    name: s.nodenm,
    ars_id: s.nodeno ? String(s.nodeno) : null,
    district: "전주시",
    direction: null,
    latitude: s.gpslati,
    longitude: s.gpslong,
    city_code: JEONJU_CITY_CODE,
  }));

  const { error } = await supabase.from("stations").upsert(upserts, { onConflict: "id" });
  if (error) throw error;
  return { count: upserts.length };
}

export async function syncRouteStops() {
  const supabase = getSupabaseAdmin();
  const { data: routes, error: routesError } = await supabase.from("routes").select("id");
  if (routesError) throw routesError;
  if (!routes) return { count: 0 };

  let total = 0;
  for (const route of routes) {
    const stops = await fetchRouteStops(route.id);
    if (!stops.length) continue;

    const rows = stops.map((s: TagoRouteStop) => ({
      route_id: route.id,
      station_id: s.nodeid,
      sequence: s.nodeord,
      direction: s.direction ?? null,
    }));

    const { error } = await supabase.from("route_stops").upsert(rows, {
      onConflict: "route_id, sequence",
    });
    if (error) throw error;
    total += rows.length;
  }

  return { count: total };
}

export async function syncAllStaticData() {
  const routeResult = await syncAllRoutes();
  const stationResult = await syncAllStations();
  const stopResult = await syncRouteStops();

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("route_cache_meta").upsert(
    { id: "static", last_synced_at: new Date().toISOString() },
    { onConflict: "id" },
  );
  if (error) throw error;

  return {
    routes: routeResult.count,
    stations: stationResult.count,
    routeStops: stopResult.count,
  };
}
