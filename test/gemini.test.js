import test from "node:test";
import assert from "node:assert/strict";
import { callGemini, GeminiError } from "../lib/gemini.js";

const ok = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });

test("refuses to run without a key, and never puts the key in the URL or body", async () => {
  await assert.rejects(callGemini("x", { env: {}, fetchImpl: async () => ok("{}") }), GeminiError);
  let captured;
  await callGemini("hello", { env: { GEMINI_API_KEY: "SECRET123" }, fetchImpl: async (url, init) => { captured = { url, init }; return ok("{}"); } });
  assert.doesNotMatch(captured.url, /SECRET123/);
  assert.doesNotMatch(captured.init.body, /SECRET123/);
  assert.equal(captured.init.headers["x-goog-api-key"], "SECRET123");
});

test("retries once on 503 then succeeds", async () => {
  let n = 0;
  const r = await callGemini("x", { env: { GEMINI_API_KEY: "k" }, fetchImpl: async () => (++n === 1 ? { ok: false, status: 503 } : ok('{"a":1}')) });
  assert.equal(n, 2);
  assert.equal(r.text, '{"a":1}');
});

test("does not retry on a client error", async () => {
  let n = 0;
  await assert.rejects(callGemini("x", { env: { GEMINI_API_KEY: "k" }, fetchImpl: async () => { n++; return { ok: false, status: 400 }; } }));
  assert.equal(n, 1);
});

test("empty model output is an error", async () => {
  await assert.rejects(callGemini("x", { env: { GEMINI_API_KEY: "k" }, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) }) }));
});
