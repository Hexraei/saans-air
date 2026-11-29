import test from "node:test";
import assert from "node:assert/strict";
import { categorize, bestWindow, worstWindow } from "../lib/aqi.js";

test("categorize uses US AQI breakpoints at the edges", () => {
  assert.equal(categorize(0).key, "good");
  assert.equal(categorize(50).key, "good");
  assert.equal(categorize(51).key, "moderate");
  assert.equal(categorize(150).key, "usg");
  assert.equal(categorize(151).key, "unhealthy");
  assert.equal(categorize(300).key, "very-unhealthy");
  assert.equal(categorize(301).key, "hazardous");
});

test("categorize rejects missing or invalid values instead of guessing", () => {
  for (const bad of [null, undefined, NaN, -1, "50"]) assert.equal(categorize(bad), null);
});

const hours = (vals, startHour = 5) =>
  vals.map((v, i) => ({ time: `2026-11-30T${String(startHour + i).padStart(2, "0")}:00`, pm2_5: v, us_aqi: 100 }));

test("bestWindow finds the lowest two-hour average within daytime hours", () => {
  const w = bestWindow(hours([90, 80, 20, 30, 70, 95]));
  assert.equal(w.start, "2026-11-30T07:00");
  assert.equal(w.end, "2026-11-30T08:00");
  assert.equal(w.meanPm25, 25);
});

test("bestWindow ignores night hours and windows with missing data", () => {
  const night = hours([5, 5, 5], 1); // 01:00 to 03:00 are outside 05:00-22:00
  assert.equal(bestWindow(night), null);
  assert.equal(bestWindow(hours([10, null, 10])), null);
});

test("worstWindow is the highest average", () => {
  const w = worstWindow(hours([10, 20, 90, 100, 30]));
  assert.equal(w.start, "2026-11-30T07:00");
  assert.equal(w.meanPm25, 95);
});
