// Server-side Gemini call. The API key is read from the environment and never sent to the browser.
import { SYSTEM_PROMPT, RESPONSE_SCHEMA } from "./prompt.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";

export class GeminiError extends Error {}

export async function callGemini(userContent, { fetchImpl = fetch, env = process.env, timeoutMs = 20000 } = {}) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not configured");
  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: userContent }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  };
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${BASE}/${model}:generateContent`, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new GeminiError(`gemini ${res.status}`);
        continue;
      }
      if (!res.ok) throw new GeminiError(`gemini ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      if (!text) throw new GeminiError("empty model response");
      return { text, model };
    } catch (e) {
      lastErr = e instanceof GeminiError ? e : new GeminiError(e.name === "AbortError" ? "gemini timeout" : "gemini unreachable");
      if (lastErr.message.startsWith("gemini 4")) break;
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr ?? new GeminiError("gemini failed");
}
