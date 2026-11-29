// Request handlers with injectable dependencies so they can be tested without the network.
import { send, clientIp, makeLimiter, readJson } from "./http.js";
import { validateLocation, validateProfile, ValidationError } from "./validate.js";
import { fetchAir, NotFoundError, UpstreamError } from "./airdata.js";
import { commuteAlternatives, FACTOR_NOTE } from "./impact.js";
import { callGemini } from "./gemini.js";
import { assemble, prepareModelInput, parseModel } from "./planner.js";

function fail(res, e) {
  if (e instanceof ValidationError) return send(res, 400, { error: e.message });
  if (e instanceof NotFoundError) return send(res, 404, { error: e.message });
  if (e instanceof UpstreamError) return send(res, 502, { error: "The air quality service is unavailable right now. Try again in a minute." });
  if (e?.status) return send(res, e.status, { error: e.message });
  return send(res, 500, { error: "Something went wrong." });
}

export function createHandlers(deps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const env = deps.env ?? process.env;
  const airLimit = makeLimiter({ limit: 60, windowMs: 60_000, now: deps.now });
  const planLimit = makeLimiter({ limit: 8, windowMs: 60_000, now: deps.now });

  async function air(req, res) {
    if (req.method !== "GET") return send(res, 405, { error: "Use GET" }, { allow: "GET" });
    const rl = airLimit(clientIp(req));
    if (!rl.ok) return send(res, 429, { error: "Too many requests" }, { "retry-after": String(rl.retryAfterSec) });
    try {
      const url = new URL(req.url, "http://x");
      const loc = validateLocation(Object.fromEntries(url.searchParams));
      return send(res, 200, await fetchAir(loc, fetchImpl));
    } catch (e) {
      return fail(res, e);
    }
  }

  async function plan(req, res) {
    if (req.method !== "POST") return send(res, 405, { error: "Use POST" }, { allow: "POST" });
    const rl = planLimit(clientIp(req));
    if (!rl.ok) return send(res, 429, { error: "Too many plan requests. Wait a moment." }, { "retry-after": String(rl.retryAfterSec) });
    try {
      const body = await readJson(req);
      const loc = validateLocation(body.location ?? {});
      const profile = validateProfile(body.profile);
      // Air data is fetched here, never taken from the client, so it cannot be spoofed.
      const airData = await fetchAir(loc, fetchImpl);
      const impact = { ...commuteAlternatives(profile.commute), note: FACTOR_NOTE };
      let result;
      let source = "ai";
      let model = null;
      const { userContent, dataText } = prepareModelInput({ air: airData, profile, impact: impact });
      try {
        if (!profile.useAi) throw new Error("AI personalisation switched off by the user");
        const out = await (deps.gemini ?? callGemini)(userContent, { fetchImpl, env });
        model = out.model;
        result = assemble({ air: airData, profile, impact, model: { ...parseModel(out.text), dataText } });
      } catch {
        source = "rules";
        model = null;
        result = assemble({ air: airData, profile, impact, model: null });
      }
      return send(res, 200, { air: airData, impact, plan: result, source, model });
    } catch (e) {
      return fail(res, e);
    }
  }

  return { air, plan };
}
