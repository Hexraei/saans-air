// Small helpers shared by the API handlers: JSON responses, body limits and a best-effort rate limiter.

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export function clientIp(req) {
  const fwd = req.headers?.["x-forwarded-for"];
  return (typeof fwd === "string" ? fwd.split(",")[0].trim() : req.socket?.remoteAddress) || "unknown";
}

/** Fixed-window limiter kept in memory. Best effort on serverless: each warm instance counts separately. */
export function makeLimiter({ limit, windowMs, now = () => Date.now() }) {
  const hits = new Map();
  return function check(key) {
    const t = now();
    const entry = hits.get(key);
    if (!entry || t - entry.start >= windowMs) {
      hits.set(key, { start: t, count: 1 });
      if (hits.size > 5000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k);
      return { ok: true, retryAfterSec: 0 };
    }
    entry.count += 1;
    if (entry.count > limit) return { ok: false, retryAfterSec: Math.ceil((entry.start + windowMs - t) / 1000) };
    return { ok: true, retryAfterSec: 0 };
  };
}

export async function readJson(req, maxBytes = 4096) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object") return req.body;
    if (typeof req.body === "string") return parse(req.body, maxBytes);
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > maxBytes) throw Object.assign(new Error("request too large"), { status: 413 });
    chunks.push(c);
  }
  return parse(Buffer.concat(chunks).toString("utf8"), maxBytes);
}

function parse(text, maxBytes) {
  if (Buffer.byteLength(text) > maxBytes) throw Object.assign(new Error("request too large"), { status: 413 });
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw Object.assign(new Error("invalid JSON"), { status: 400 });
  }
}
