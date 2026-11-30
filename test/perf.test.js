import test from "node:test";
import assert from "node:assert/strict";
import { makeAirCache } from "../lib/handlers.js";
import { bestWindow, worstWindow } from "../lib/aqi.js";
import { run } from "../functions/_adapt.js";

test("air cache shares one upstream call per place and expires", async () => {
  let t = 0;
  let calls = 0;
  const load = makeAirCache(async (loc) => { calls++; return { loc }; }, null, { now: () => t, ttlMs: 1000 });
  const [a, b] = await Promise.all([load({ city: "Delhi" }), load({ city: " delhi " })]);
  assert.equal(a, b);
  assert.equal(calls, 1);
  await load({ lat: 28.61, lon: 77.2 });
  await load({ lat: 28.612, lon: 77.201 });
  assert.equal(calls, 2); // nearby coordinates share an entry
  t = 1500;
  await load({ city: "Delhi" });
  assert.equal(calls, 3);
});

test("air cache does not keep failed lookups", async () => {
  let calls = 0;
  const load = makeAirCache(async () => { calls++; if (calls === 1) throw new Error("down"); return { ok: true }; }, null);
  await assert.rejects(load({ city: "Pune" }));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(await load({ city: "Pune" }), { ok: true });
  assert.equal(calls, 2);
});

test("best and worst windows pick opposite ends and skip gaps", () => {
  const hourly = [8, 9, 10, 11, 12, 13].map((h, i) => ({ time: `2026-11-30T${String(h).padStart(2, "0")}:00`, pm2_5: [50, 20, 10, null, 90, 80][i] }));
  assert.deepEqual(bestWindow(hourly), { start: "2026-11-30T09:00", end: "2026-11-30T10:00", meanPm25: 15 });
  assert.deepEqual(worstWindow(hourly), { start: "2026-11-30T12:00", end: "2026-11-30T13:00", meanPm25: 85 });
  assert.equal(bestWindow([]), null);
});

test("adapter answers 500 when a handler throws instead of hanging", async () => {
  const res = await run(async () => { throw new Error("boom"); }, new Request("http://x/api/air"), {});
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "Something went wrong." });
});
