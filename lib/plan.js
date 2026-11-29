// Parse and sanity-check the model output. Anything that fails goes to the rule-based plan instead.

const MAX = { short: 280, long: 600, items: 6 };
const BANNED = /ozone generator|ionizer|ionizing|burn (incense|wood|coal)|houseplants? (will|can) (clean|purify)/i;

export class PlanError extends Error {}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v) => (Array.isArray(v) ? v.slice(0, MAX.items) : []);

export function parsePlan(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new PlanError("model returned invalid JSON");
  }
  if (!raw || typeof raw !== "object") throw new PlanError("model returned no object");
  const plan = {
    headline: str(raw.headline, MAX.short),
    riskSummary: str(raw.risk_summary, MAX.long),
    routine: list(raw.routine).map((r) => ({ when: str(r?.when, 60), action: str(r?.action, MAX.short), why: str(r?.why, MAX.short) })),
    indoor: list(raw.indoor).map((r) => ({ action: str(r?.action, MAX.short), cost: str(r?.cost, 60), why: str(r?.why, MAX.short) })),
    swaps: list(raw.swaps).map((r) => ({ swap: str(r?.swap, MAX.short), why: str(r?.why, MAX.short), impactNote: str(r?.impact_note, MAX.short) })),
    watchOuts: list(raw.watch_outs).map((s) => str(s, MAX.short)).filter(Boolean),
    questionAnswer: str(raw.question_answer, MAX.long),
  };
  if (!plan.headline || !plan.routine.length || !plan.indoor.length) throw new PlanError("plan is incomplete");
  if (plan.routine.some((r) => !r.action || !r.why)) throw new PlanError("plan has empty steps");
  if (BANNED.test(JSON.stringify(plan))) throw new PlanError("plan contains disallowed advice");
  return plan;
}
