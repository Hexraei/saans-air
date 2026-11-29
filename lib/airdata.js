// Live air quality from Open-Meteo (CAMS global model, not a ground monitor) and Open-Meteo geocoding.
import { categorize, bestWindow, worstWindow, round1 } from "./aqi.js";

const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const AIR = "https://air-quality-api.open-meteo.com/v1/air-quality";

export const ATTRIBUTION = {
  source: "Open-Meteo Air Quality API (CAMS European/global model data)",
  note: "Modelled estimate on a coarse grid, not a reading from a nearby monitoring station. Local levels can differ.",
  url: "https://open-meteo.com/en/docs/air-quality-api",
};

async function getJson(url, fetchImpl, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new UpstreamError(`upstream ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    throw new UpstreamError(e.name === "AbortError" ? "upstream timeout" : "upstream unreachable");
  } finally {
    clearTimeout(t);
  }
}

export class UpstreamError extends Error {}
export class NotFoundError extends Error {}

export async function geocode(city, fetchImpl = fetch) {
  const url = `${GEO}?name=${encodeURIComponent(city)}&count=5&language=en&format=json`;
  const data = await getJson(url, fetchImpl);
  const results = Array.isArray(data.results) ? data.results : [];
  if (!results.length) throw new NotFoundError(`No place found for "${city}". Try adding a state or country.`);
  // Prefer the most populated match so "Delhi" resolves to the city, not a hamlet.
  const r = [...results].sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
  return {
    name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone,
  };
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function shapeAir(raw, place) {
  const cur = raw?.current ?? {};
  const h = raw?.hourly ?? {};
  const times = Array.isArray(h.time) ? h.time : [];
  const nowIso = cur.time ?? times[0];
  let start = Math.max(0, times.findIndex((t) => t >= (nowIso ?? "").slice(0, 13)));
  const hourly = times.slice(start, start + 24).map((time, i) => ({
    time,
    us_aqi: num(h.us_aqi?.[start + i]),
    pm2_5: num(h.pm2_5?.[start + i]),
  }));
  const usAqi = num(cur.us_aqi);
  return {
    place,
    observedAt: cur.time ?? null,
    current: {
      usAqi,
      category: categorize(usAqi),
      pm2_5: num(cur.pm2_5),
      pm10: num(cur.pm10),
      no2: num(cur.nitrogen_dioxide),
      o3: num(cur.ozone),
      so2: num(cur.sulphur_dioxide),
      co: num(cur.carbon_monoxide),
    },
    hourly,
    cleanestWindow: bestWindow(hourly),
    worstWindow: worstWindow(hourly),
    attribution: ATTRIBUTION,
  };
}

export async function fetchAir({ lat, lon, city }, fetchImpl = fetch) {
  const place = city
    ? await geocode(city, fetchImpl)
    : { name: `${round1(lat)}, ${round1(lon)}`, lat, lon, timezone: "auto" };
  const url =
    `${AIR}?latitude=${place.lat}&longitude=${place.lon}` +
    `&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide` +
    `&hourly=us_aqi,pm2_5&forecast_days=2&timezone=auto`;
  const raw = await getJson(url, fetchImpl);
  const air = shapeAir(raw, place);
  if (air.current.usAqi === null) throw new UpstreamError("air quality data unavailable for this location");
  return air;
}
