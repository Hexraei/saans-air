# Saans

Saans turns today's air quality for a place into a plan for a household: a daily routine, indoor air actions and lower-emission commute swaps, with the effect of the commute choice shown as a range.

Built for PromptWars Virtual, Challenge 6 (urban air quality assistant). Live demo: https://saans-air.pages.dev

## Challenge 6 requirements

| Requirement in the brief | Where it is |
| --- | --- |
| GenAI-powered assistant | Optional Gemini step in `lib/gemini.js` and `lib/planner.js` |
| Families and communities | Household options (children, older adults, lung or heart condition) and a plan per household |
| Low-emission daily routines | "Your day" actions and the commute what-if in `lib/impact.js` |
| Indoor air quality hacks | "Cleaner air at home" actions in `lib/catalog.js`, 11 of 15 linked to US EPA, AirNow or WHO pages |
| Sustainable alternatives | "Swaps that cut emissions" with a CO2 range for every commute mode |
| Location and lifestyle | City or device location, commute, cooking fuel, windows, budget |
| Direct impact of choices | Per-year CO2 comparison and the hourly PM2.5 chart with the lowest window marked |

## How it works

1. `/api/air` geocodes the place and fetches modelled air quality from Open-Meteo (CAMS data). The values are modelled on a coarse grid, and local readings can differ.
2. `lib/aqi.js` maps PM2.5 and PM10 to a US AQI category.
3. `lib/catalog.js` holds 15 actions in English and Hindi. 11 point to a source page (US EPA, AirNow, WHO) whose text was read. 4 have no source and are labelled "assumption-based" in the UI.
4. `lib/planner.js` picks the eligible actions for the household. With Gemini on, `gemini-3.5-flash-lite` only chooses catalog ids and writes a short note per action, a headline, a summary and an answer to the optional question. Anything containing a number not present in the input, a health-certainty phrase or a code-style field name is dropped and the catalog text is used instead.
5. `lib/impact.js` computes the commute figures with fixed rounded factors. The -30% to +30% band is an illustrative assumption with no measured basis.

## Gemini use and data

Gemini is optional and off by default. When ticked, these are sent to Google's Gemini API: the city, one broad yes/no for sensitive household members (never which one), commute, cooking, windows, budget and the question text. On Google's free tier prompts may be used to improve Google products, and the UI says so. With the box unticked, nothing is sent and you get the standard plan.

## Security

- `GEMINI_API_KEY` is a server-side secret on the host. It stays on the server.
- Input is validated and length-limited (`lib/validate.js`). The page writes with `textContent`. A strict CSP is set in `public/_headers`.
- Prompt injection stays inside a data block. A test covers it.
- The rate limit is 8 plan requests per minute per IP, best effort and in memory. It does not cap spend.

## Limits

- Air data is modelled and can differ from a street-level monitor.
- The lowest-PM2.5 window is a comparison of fine particles only. AQI can stay high in that window, so check it for the same hours.
- Only the plan text is in Hindi. Form labels and the AQI card stay in English.
- General guidance for households. Medical questions go to a clinician.
- Accessibility: automated axe-core checks show no violations on the results view, and the page works by keyboard and at 375px width. It has not been tested with a screen reader or on real phones.

## Run

`npm run build` writes `dist/` (static files plus the Cloudflare Pages worker). `dist/` is not tracked.

```
npm test
GEMINI_API_KEY=... node dev-server.mjs
```

The Cloudflare Pages build is `dist/` (static files plus `_worker.js`, bundled from `worker-src.js` with esbuild).

Data: Open-Meteo Air Quality and Geocoding APIs (CC BY 4.0).
