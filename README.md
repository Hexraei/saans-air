# Saans

Saans is a GenAI assistant for urban air quality. Pick a city (or use your location), say how you get around and live, and it returns a low-emission daily plan, indoor air actions, greener alternatives, and the direct effect of each choice in numbers.

Built for PromptWars Virtual, Challenge 6: Urban Air Quality Assistant.

## How it works

1. `api/air` geocodes the place and fetches modelled air quality server-side from Open-Meteo (CAMS reanalysis and forecast). The figures are modelled values, not readings from a nearby monitor.
2. `lib/aqi.js` maps PM2.5 and PM10 to a US AQI category. The standard is US EPA breakpoints, stated in the UI.
3. `api/plan` sends the validated profile and the air data to Gemini (`gemini-3.5-flash-lite`) with a structured JSON schema. The model writes the routine, indoor actions and alternatives. It never produces numbers.
4. `lib/impact.js` computes every number shown (for example CO2 avoided by swapping a car trip, exposure windows) with fixed, documented factors.
5. If the model call fails, `lib/fallback.js` returns a rule-based plan and the UI labels it as such.

## Gen AI use

Gemini generates the personalised plan from live air data plus the user's profile. The prompt is in `lib/prompt.js`. Output is validated in `lib/plan.js` before display.

## Security

- The Gemini key lives in the `GEMINI_API_KEY` server environment variable only. It never reaches the client.
- All input is validated and length-limited (`lib/validate.js`). The frontend writes with `textContent`, never `innerHTML`.
- Strict CSP and other headers in `vercel.json`.

## Accessibility

Semantic landmarks, labelled form controls, live regions for results and errors, visible focus, keyboard-only use, colour contrast checked against WCAG AA, reduced-motion respected.

## Limits

Air figures are modelled and can differ from a street-level monitor. Saans gives general guidance, not medical advice.

## Run

```
npm test
GEMINI_API_KEY=... node dev-server.mjs
```

Data: Open-Meteo Air Quality API and Geocoding API (CC BY 4.0).
