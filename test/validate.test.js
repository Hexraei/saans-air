import test from "node:test";
import assert from "node:assert/strict";
import { validateLocation, validateProfile, ValidationError } from "../lib/validate.js";

test("location accepts a city or coordinates, rejects junk", () => {
  assert.deepEqual(validateLocation({ q: "  Delhi " }), { city: "Delhi" });
  assert.deepEqual(validateLocation({ lat: "28.6", lon: "77.2" }), { lat: 28.6, lon: 77.2 });
  assert.throws(() => validateLocation({ q: "x" }), ValidationError);
  assert.throws(() => validateLocation({ q: "a".repeat(81) }), ValidationError);
  assert.throws(() => validateLocation({ q: "<script>" }), ValidationError);
  assert.throws(() => validateLocation({ lat: 120, lon: 0 }), ValidationError);
  assert.throws(() => validateLocation({ lat: "abc", lon: 0 }), ValidationError);
});

const ok = { commute: { mode: "car", oneWayKm: 10, daysPerWeek: 5 }, budget: "low" };

test("profile fills safe defaults and keeps valid values", () => {
  const p = validateProfile(ok);
  assert.equal(p.household.children, false);
  assert.equal(p.home.windows, "mostly_closed");
  assert.equal(p.commute.mode, "car");
  assert.equal(p.question, "");
});

test("profile rejects unknown enums, out-of-range numbers and wrong types", () => {
  assert.throws(() => validateProfile({ ...ok, budget: "unlimited" }), ValidationError);
  assert.throws(() => validateProfile({ ...ok, commute: { mode: "car", oneWayKm: 500, daysPerWeek: 5 } }), ValidationError);
  assert.throws(() => validateProfile({ ...ok, commute: { mode: "car", oneWayKm: "10", daysPerWeek: 5 } }), ValidationError);
  assert.throws(() => validateProfile({ ...ok, household: { children: "yes" } }), ValidationError);
  assert.throws(() => validateProfile(null), ValidationError);
  assert.throws(() => validateProfile([]), ValidationError);
});

test("question is trimmed, length-limited and stripped of control characters", () => {
  assert.equal(validateProfile({ ...ok, question: "  hi\u0007 there " }).question, "hi there");
  assert.throws(() => validateProfile({ ...ok, question: "a".repeat(301) }), ValidationError);
  assert.throws(() => validateProfile({ ...ok, question: 5 }), ValidationError);
});
