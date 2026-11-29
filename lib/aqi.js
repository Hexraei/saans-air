// US AQI categories (EPA/AirNow breakpoints) and helpers for hourly series.

export const CATEGORIES = [
  { max: 50, key: "good", label: "Good", advice: "Air is fine for normal activity." },
  { max: 100, key: "moderate", label: "Moderate", advice: "Very sensitive people should watch for symptoms." },
  { max: 150, key: "usg", label: "Unhealthy for sensitive groups", advice: "Children, older adults and people with lung or heart conditions should cut back on long outdoor exertion." },
  { max: 200, key: "unhealthy", label: "Unhealthy", advice: "Everyone should reduce prolonged outdoor exertion." },
  { max: 300, key: "very-unhealthy", label: "Very unhealthy", advice: "Avoid outdoor exertion. Keep windows closed and run a purifier if you have one." },
  { max: Infinity, key: "hazardous", label: "Hazardous", advice: "Stay indoors with the cleanest air you can get." },
];

export function categorize(aqi) {
  if (typeof aqi !== "number" || !Number.isFinite(aqi) || aqi < 0) return null;
  return CATEGORIES.find((c) => aqi <= c.max);
}

/** WHO 2021 24-hour guideline for PM2.5, in ug/m3. */
export const WHO_PM25_24H = 15;

/**
 * Pick the cleanest `span`-hour window among hours between startHour and endHour (local).
 * hourly: [{ time: "2026-11-29T16:00", pm2_5: number|null, us_aqi: number|null }]
 */
export function bestWindow(hourly, { span = 2, startHour = 5, endHour = 22 } = {}) {
  let best = null;
  for (let i = 0; i + span <= hourly.length; i++) {
    const slice = hourly.slice(i, i + span);
    const hours = slice.map((h) => Number(h.time.slice(11, 13)));
    if (hours[0] < startHour || hours[span - 1] > endHour || hours[0] > hours[span - 1]) continue;
    const vals = slice.map((h) => h.pm2_5);
    if (vals.some((v) => typeof v !== "number")) continue;
    const mean = vals.reduce((a, b) => a + b, 0) / span;
    if (!best || mean < best.meanPm25) {
      best = { start: slice[0].time, end: slice[span - 1].time, meanPm25: round1(mean) };
    }
  }
  return best;
}

export function worstWindow(hourly, opts = {}) {
  const inverted = hourly.map((h) => ({ ...h, pm2_5: typeof h.pm2_5 === "number" ? -h.pm2_5 : null }));
  const w = bestWindow(inverted, opts);
  return w ? { ...w, meanPm25: round1(-w.meanPm25) } : null;
}

export const round1 = (n) => Math.round(n * 10) / 10;
