import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createHandlers } from "../lib/handlers.js";

const geo = { results: [{ name: "Delhi", admin1: "NCT", country: "India", latitude: 28.6, longitude: 77.2, population: 11e6, timezone: "Asia/Kolkata" }, { name: "Delhi", admin1: "Louisiana", country: "United States", latitude: 32.4, longitude: -91.5, population: 2900 }] };
const times = Array.from({ length: 48 }, (_, i) => `2026-11-30T${String(i % 24).padStart(2, "0")}:00`.replace("2026-11-30", i < 24 ? "2026-11-30" : "2026-12-01"));
const airJson = {
  current: { time: "2026-11-30T09:00", us_aqi: 228, pm2_5: 87.3, pm10: 90, nitrogen_dioxide: 60, ozone: 120, sulphur_dioxide: 10, carbon_monoxide: 500 },
  hourly: { time: times, us_aqi: times.map(() => 200), pm2_5: times.map((_, i) => 60 + (i % 24)) },
};
const goodModel = JSON.stringify({
  headline: "Very unhealthy air today", summary: "Keep it indoors where you can.",
  picks: [{ id: "i-clean-room", note: "Use the room your children sleep in." }],
});

function fakeFetch(calls) {
  return async (url) => {
    calls.push(String(url));
    const body = String(url).includes("geocoding") ? geo : airJson;
    return { ok: true, status: 200, json: async () => body };
  };
}

async function run(handler, { method = "GET", url = "/", body } = {}) {
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, r));
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
    method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  server.close();
  return { status: res.status, json, headers: res.headers };
}

const profile = { commute: { mode: "car", oneWayKm: 10, daysPerWeek: 5 }, budget: "low" };

test("air picks the most populated match and returns the cleanest window", async () => {
  const calls = [];
  const { air } = createHandlers({ fetchImpl: fakeFetch(calls) });
  const r = await run(air, { url: "/api/air?q=Delhi" });
  assert.equal(r.status, 200);
  assert.match(r.json.place.name, /NCT/);
  assert.equal(r.json.current.category.key, "very-unhealthy");
  assert.ok(r.json.cleanestWindow);
  assert.equal(r.json.attribution.source.includes("Open-Meteo"), true);
});

test("air rejects bad input and wrong methods", async () => {
  const { air } = createHandlers({ fetchImpl: fakeFetch([]) });
  assert.equal((await run(air, { url: "/api/air?q=x" })).status, 400);
  assert.equal((await run(air, { url: "/api/air", method: "POST" })).status, 405);
});

test("plan returns the AI plan, and the model sees server-fetched air data", async () => {
  let seen = "";
  const { plan } = createHandlers({
    fetchImpl: fakeFetch([]),
    gemini: async (content) => { seen = content; return { text: goodModel, model: "test-model" }; },
  });
  const r = await run(plan, { method: "POST", url: "/api/plan", body: { location: { city: "Delhi" }, profile, air: { current: { usAqi: 1 } } } });
  assert.equal(r.status, 200);
  assert.equal(r.json.source, "ai");
  assert.match(seen, /"us_aqi":228/);
  assert.doesNotMatch(seen, /"us_aqi":1,/);
});

test("plan falls back to rules when the model fails or returns junk", async () => {
  for (const gemini of [async () => { throw new Error("down"); }, async () => ({ text: "junk", model: "m" })]) {
    const { plan } = createHandlers({ fetchImpl: fakeFetch([]), gemini });
    const r = await run(plan, { method: "POST", url: "/api/plan", body: { location: { city: "Delhi" }, profile } });
    assert.equal(r.status, 200);
    assert.equal(r.json.source, "rules");
    assert.ok(r.json.plan.routine.length >= 3);
  }
});

test("plan validates input and returns 400 before calling upstream services", async () => {
  const calls = [];
  const { plan } = createHandlers({ fetchImpl: fakeFetch(calls), gemini: async () => { throw new Error("must not run"); } });
  const r = await run(plan, { method: "POST", url: "/api/plan", body: { location: { city: "Delhi" }, profile: { ...profile, budget: "x" } } });
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0); // invalid input never reaches geocoding or air services
});

test("upstream outage becomes a clear 502 without leaking details", async () => {
  const { air } = createHandlers({ fetchImpl: async () => { throw new Error("secret internal detail"); } });
  const r = await run(air, { url: "/api/air?q=Delhi" });
  assert.equal(r.status, 502);
  assert.doesNotMatch(JSON.stringify(r.json), /secret/);
});

test("plan is rate limited per client", async () => {
  const { plan } = createHandlers({ fetchImpl: fakeFetch([]), gemini: async () => ({ text: goodModel, model: "m" }), now: () => 1000 });
  const server = http.createServer(plan);
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}/api/plan`;
  const send = () => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ location: { city: "Delhi" }, profile }) });
  const statuses = [];
  for (let i = 0; i < 10; i++) statuses.push((await send()).status);
  server.close();
  assert.equal(statuses.filter((s) => s === 200).length, 8);
  assert.equal(statuses.filter((s) => s === 429).length, 2);
});

test("oversized request bodies are rejected", async () => {
  const { plan } = createHandlers({ fetchImpl: fakeFetch([]) });
  const big = { location: { city: "Delhi" }, profile: { ...profile, question: "a".repeat(9000) } };
  const r = await run(plan, { method: "POST", url: "/api/plan", body: big });
  assert.equal(r.status, 413);
});

test("useAi=false never calls Gemini and returns the rules plan", async () => {
  let called = 0;
  const { plan } = createHandlers({ fetchImpl: fakeFetch([]), gemini: async () => { called++; return { text: goodModel, model: "m" }; } });
  const r = await run(plan, { method: "POST", url: "/api/plan", body: { location: { city: "Delhi" }, profile: { ...profile, useAi: false } } });
  assert.equal(r.status, 200);
  assert.equal(called, 0);
  assert.equal(r.json.source, "rules");
  assert.equal(r.json.model, null);
});
