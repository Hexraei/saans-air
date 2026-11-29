// Assembles the plan. Advice text comes from the vetted catalog; the model only selects, orders and personalises.
// Every number shown is computed in code or copied from the air data. Model notes are checked for invented numbers.
import { eligible, BY_ID, SOURCES } from "./catalog.js";
import { MODES, commuteAlternatives, carpoolSaving, modeTable, withRange, FACTOR_NOTE, RANGE } from "./impact.js";
import { buildData, buildUserContent } from "./prompt.js";

const CAPS = { routine: 4, indoor: 4, swap: 3 };
const RAW_FIELD = /[a-z]+_[a-z0-9_]+|\b[a-z]+[A-Z][A-Za-z]*\b/;
const BANNED = /ozone generator|ionizer|ionizing|burn (incense|wood|coal)|safe to (play|go|be) outside|guarantee/i;
const HI_CAT = { good: "अच्छी", moderate: "मध्यम", usg: "संवेदनशील समूहों के लिए अस्वस्थ", unhealthy: "अस्वस्थ", "very-unhealthy": "बहुत अस्वस्थ", hazardous: "ख़तरनाक" };
const MODEL_NOTE_MAX = 220;

export function buildContext(air, profile) {
  const hh = profile.household;
  const w = air.cleanestWindow;
  const impact = commuteAlternatives(profile.commute);
  // The cleaner window is ranked by PM2.5. Only call it cleaner overall if the AQI there is also lower.
  const inWin = w ? air.hourly.filter((h) => h.time >= w.start && h.time <= w.end && typeof h.us_aqi === "number") : [];
  const windowAqi = inWin.length ? Math.round(inWin.reduce((a, h) => a + h.us_aqi, 0) / inWin.length) : null;
  return {
    windowLower: windowAqi !== null && windowAqi < air.current.usAqi - 10,
    aqi: air.current.usAqi,
    sensitive: hh.children || hh.elderly || hh.respiratory,
    commute: profile.commute,
    cooking: profile.home.cooking,
    purifier: profile.home.purifier,
    windows: profile.home.windows,
    budget: profile.budget,
    window: w ? { start: w.start.slice(11, 16), end: w.end.slice(11, 16) } : null,
    altModes: impact.alternatives,
  };
}

const digits = (s) => String(s).replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
const numberTokens = (s) => new Set((digits(s).match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))));

/** True when every number in `text` also appears in the data the model was given. */
export function numbersAllowed(text, allowedSource) {
  const allowed = numberTokens(allowedSource);
  for (const n of numberTokens(text)) if (!allowed.has(n)) return false;
  return true;
}

function impactFor(action, profile, impact) {
  if (action.impact === "commute") {
    return {
      type: "commute",
      assumption: FACTOR_NOTE,
      rangeNote: `Shown with a ${Math.round((1 - RANGE.low) * 100)}% band either way.`,
      current: withRange(impact.currentKgPerYear),
      options: impact.alternatives.map((a) => ({ mode: a.mode, label: a.label, ...withRange(a.kgPerYear), saved: withRange(a.savedKgPerYear), savedPercent: a.savedPercent })),
    };
  }
  if (action.impact === "carpool") {
    return { type: "carpool", assumption: "Two people share one vehicle, so per-person emissions halve. " + FACTOR_NOTE, saved: carpoolSaving(profile.commute) };
  }
  return null;
}

export function render(action, lang, note, profile, impact) {
  const t = action[lang] ?? action.en;
  return {
    id: action.id,
    kind: action.kind,
    title: t.title,
    how: t.how,
    cost: action.cost,
    note: note || "",
    evidence: action.source ? SOURCES[action.source] : null,
    assumption: action.source ? null : true,
    impact: impactFor(action, profile, impact),
  };
}

function headlineFor(air, lang) {
  const c = air.current.category;
  const label = lang === "hi" ? HI_CAT[c.key] ?? c.label : c.label;
  return lang === "hi"
    ? `${air.place.name}: हवा ${label} (US AQI ${air.current.usAqi})`
    : `${air.place.name}: ${label} air today (US AQI ${air.current.usAqi})`;
}

/** Choose actions: model order first (valid ids only), then fill from the eligible list. */
export function select(candidates, picks) {
  const byKind = { routine: [], indoor: [], swap: [] };
  const used = new Set();
  const notes = new Map();
  for (const p of picks) {
    const a = BY_ID.get(p?.id);
    if (!a || !candidates.includes(a) || used.has(a.id)) continue;
    if (byKind[a.kind].length >= CAPS[a.kind]) continue;
    used.add(a.id);
    byKind[a.kind].push(a);
    if (typeof p.note === "string") notes.set(a.id, p.note);
  }
  for (const a of candidates) {
    if (used.has(a.id) || byKind[a.kind].length >= CAPS[a.kind]) continue;
    byKind[a.kind].push(a);
    used.add(a.id);
  }
  return { byKind, notes };
}

export function cleanNote(note, dataText) {
  const n = typeof note === "string" ? note.trim().slice(0, MODEL_NOTE_MAX) : "";
  if (!n || BANNED.test(n) || RAW_FIELD.test(n) || !numbersAllowed(n, dataText)) return "";
  return n;
}

export function assemble({ air, profile, impact, model }) {
  const ctx = buildContext(air, profile);
  const candidates = eligible(ctx);
  const picks = model?.picks ?? [];
  const { byKind, notes } = select(candidates, Array.isArray(picks) ? picks : []);
  const dataText = model?.dataText ?? "";
  const lang = profile.lang;
  const mk = (a) => render(a, lang, model ? cleanNote(notes.get(a.id), dataText) : "", profile, impact);
  const headline = model && typeof model.headline === "string" && model.headline.trim() && !BANNED.test(model.headline) && !RAW_FIELD.test(model.headline) && numbersAllowed(model.headline, dataText)
    ? model.headline.trim().slice(0, 140) : headlineFor(air, lang);
  const summary = model && typeof model.summary === "string" && model.summary.trim() && !BANNED.test(model.summary) && !RAW_FIELD.test(model.summary) && numbersAllowed(model.summary, dataText)
    ? model.summary.trim().slice(0, 400) : air.current.category.advice;
  const qa = model && typeof model.question_answer === "string" && !BANNED.test(model.question_answer) && !RAW_FIELD.test(model.question_answer) && numbersAllowed(model.question_answer, dataText)
    ? model.question_answer.trim().slice(0, 600) : "";
  return {
    headline,
    summary,
    advice: air.current.category.advice,
    routine: byKind.routine.map(mk),
    indoor: byKind.indoor.map(mk),
    swaps: byKind.swap.map(mk),
    questionAnswer: qa,
    cleanerWindow: ctx.window,
    modeTable: profile.commute.mode === "none" ? [] : modeTable(profile.commute),
  };
}

export function prepareModelInput({ air, profile, impact }) {
  const ctx = buildContext(air, profile);
  const candidates = eligible(ctx);
  const impactFacts = { commute_kg_co2e_per_year: impact.currentKgPerYear, alternatives: impact.alternatives.map((a) => ({ mode: a.label, kg_per_year: a.kgPerYear, saved_kg_per_year: a.savedKgPerYear, saved_percent: a.savedPercent })) };
  const data = buildData({ air, profile, candidates, impactFacts });
  const dataText = JSON.stringify(data);
  return { userContent: buildUserContent(data), dataText };
}

export function parseModel(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error("model returned invalid JSON"); }
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.picks)) throw new Error("model output missing picks");
  return raw;
}
