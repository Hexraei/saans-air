import test from "node:test";
import assert from "node:assert/strict";
import { annualKg, commuteAlternatives } from "../lib/impact.js";

test("annualKg is factor x km x 2 trips x days x 50 weeks", () => {
  assert.equal(annualKg("car", 10, 5), 0.17 * 10 * 2 * 5 * 50);
  assert.equal(annualKg("walk", 2, 5), 0);
});

test("annualKg rejects unknown modes", () => {
  assert.throws(() => annualKg("rocket", 1, 1), RangeError);
});

test("alternatives only include lower-emission modes, sorted by saving", () => {
  const r = commuteAlternatives({ mode: "car", oneWayKm: 12, daysPerWeek: 5 });
  assert.equal(r.currentKgPerYear, 1020);
  assert.ok(r.alternatives.length > 0);
  for (const a of r.alternatives) assert.ok(a.savedKgPerYear > 0);
  const saved = r.alternatives.map((a) => a.savedKgPerYear);
  assert.deepEqual(saved, [...saved].sort((a, b) => b - a));
});

test("walking and cycling are not suggested for long trips", () => {
  const r = commuteAlternatives({ mode: "car", oneWayKm: 25, daysPerWeek: 5 });
  assert.ok(!r.alternatives.some((a) => ["walk", "cycle"].includes(a.mode)));
});

test("someone who already walks gets no alternatives and no negative savings", () => {
  const r = commuteAlternatives({ mode: "walk", oneWayKm: 2, daysPerWeek: 5 });
  assert.deepEqual(r.alternatives, []);
});

test("zero distance or zero days gives an empty result", () => {
  assert.deepEqual(commuteAlternatives({ mode: "car", oneWayKm: 0, daysPerWeek: 5 }).alternatives, []);
  assert.deepEqual(commuteAlternatives({ mode: "car", oneWayKm: 5, daysPerWeek: 0 }).alternatives, []);
});
