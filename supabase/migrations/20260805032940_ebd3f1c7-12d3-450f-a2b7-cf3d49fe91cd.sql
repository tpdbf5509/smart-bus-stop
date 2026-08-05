CREATE TABLE public.routes (
  id TEXT PRIMARY KEY,
  no TEXT NOT NULL,
  type TEXT NOT NULL,
  headsign TEXT NOT NULL,
  first TEXT,
  last TEXT,
  interval TEXT,
  start_term TEXT,
  end_term TEXT,
  company_name TEXT,
  city_code TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  ars_id TEXT,
  district TEXT,
  direction TEXT,
  latitude NUMERIC,
  longitude NUMERIC,
  city_code TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.route_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id TEXT NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  station_id TEXT NOT NULL REFERENCES public.stations(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  direction TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(route_id, sequence)
);

CREATE TABLE public.route_cache_meta (
  id TEXT PRIMARY KEY,
  last_synced_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.routes TO anon;
GRANT SELECT ON public.routes TO authenticated;
GRANT ALL ON public.routes TO service_role;

GRANT SELECT ON public.stations TO anon;
GRANT SELECT ON public.stations TO authenticated;
GRANT ALL ON public.stations TO service_role;

GRANT SELECT ON public.route_stops TO anon;
GRANT SELECT ON public.route_stops TO authenticated;
GRANT ALL ON public.route_stops TO service_role;

GRANT ALL ON public.route_cache_meta TO service_role;

ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_cache_meta ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read routes" ON public.routes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read stations" ON public.stations FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read route stops" ON public.route_stops FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Service role can manage route cache meta" ON public.route_cache_meta FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_routes_updated_at BEFORE UPDATE ON public.routes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stations_updated_at BEFORE UPDATE ON public.stations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_route_stops_updated_at BEFORE UPDATE ON public.route_stops
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_route_cache_meta_updated_at BEFORE UPDATE ON public.route_cache_meta
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();