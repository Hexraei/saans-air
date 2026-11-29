// Strict input validation. Anything outside these enums or ranges is rejected, never coerced.

const COMMUTE = ["car", "two_wheeler", "auto_rickshaw", "bus", "metro", "cycle", "walk", "none"];
const COOKING = ["lpg", "electric", "induction", "biomass", "kerosene", "none"];
const WINDOWS = ["open", "mostly_closed", "ac"];
const BUDGET = ["free", "low", "medium", "high"];
const LANG = ["en", "hi"];

export class ValidationError extends Error {}

function oneOf(value, list, name) {
  if (!list.includes(value)) throw new ValidationError(`${name} must be one of: ${list.join(", ")}`);
  return value;
}
function bool(value, name) {
  if (typeof value !== "boolean") throw new ValidationError(`${name} must be true or false`);
  return value;
}
function num(value, name, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new ValidationError(`${name} must be a number between ${min} and ${max}`);
  }
  return value;
}

export function validateLocation(q) {
  const out = {};
  if (q.lat !== undefined || q.lon !== undefined) {
    out.lat = num(Number(q.lat), "lat", -90, 90);
    out.lon = num(Number(q.lon), "lon", -180, 180);
    return out;
  }
  const city = typeof q.q === "string" ? q.q.trim() : typeof q.city === "string" ? q.city.trim() : "";
  if (city.length < 2 || city.length > 80) throw new ValidationError("Enter a place name between 2 and 80 characters");
  if (/[<>{}\\]/.test(city)) throw new ValidationError("Place name has unsupported characters");
  out.city = city;
  return out;
}

export function validateProfile(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new ValidationError("profile is required");
  const household = p.household ?? {};
  const commute = p.commute ?? {};
  const home = p.home ?? {};
  const out = {
    household: {
      children: bool(household.children ?? false, "household.children"),
      elderly: bool(household.elderly ?? false, "household.elderly"),
      respiratory: bool(household.respiratory ?? false, "household.respiratory"),
    },
    commute: {
      mode: oneOf(commute.mode ?? "none", COMMUTE, "commute.mode"),
      oneWayKm: num(commute.oneWayKm ?? 0, "commute.oneWayKm", 0, 200),
      daysPerWeek: num(commute.daysPerWeek ?? 0, "commute.daysPerWeek", 0, 7),
    },
    home: {
      cooking: oneOf(home.cooking ?? "none", COOKING, "home.cooking"),
      purifier: bool(home.purifier ?? false, "home.purifier"),
      windows: oneOf(home.windows ?? "mostly_closed", WINDOWS, "home.windows"),
    },
    budget: oneOf(p.budget ?? "free", BUDGET, "budget"),
    lang: oneOf(p.lang ?? "en", LANG, "lang"),
    useAi: p.useAi === undefined ? true : bool(p.useAi, "useAi"),
    question: "",
  };
  if (p.question !== undefined && p.question !== null && p.question !== "") {
    if (typeof p.question !== "string") throw new ValidationError("question must be text");
    const q = p.question.trim();
    if (q.length > 300) throw new ValidationError("question must be 300 characters or fewer");
    out.question = q.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  }
  return out;
}
