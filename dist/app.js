// Browser code. Every piece of server text goes through textContent, never innerHTML.
const $ = (id) => document.getElementById(id);
const form = $("form");
let coords = null; // set when the user picks "Use my location"

const AQI_COLORS = [
  [50, "--aqi-good"], [100, "--aqi-mod"], [150, "--aqi-usg"], [200, "--aqi-bad"], [300, "--aqi-vbad"], [Infinity, "--aqi-haz"],
];
const colorVar = (aqi) => `var(${AQI_COLORS.find(([max]) => aqi <= max)[1]})`;
const hhmm = (iso) => (iso ? iso.slice(11, 16) : "");

function setStatus(msg, isErr = false) {
  const s = $("status");
  s.textContent = msg;
  s.classList.toggle("err", isErr);
}

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function fillList(id, items, build) {
  const list = $(id);
  list.replaceChildren(...items.map(build));
}

function stepItem(lead, action, why) {
  const li = document.createElement("li");
  if (lead) { li.append(el("span", lead + ": ", "tag")); }
  li.append(document.createTextNode(action));
  if (why) li.append(el("span", why, "why"));
  return li;
}

function renderChart(hourly) {
  const vals = hourly.map((h) => h.pm2_5);
  const max = Math.max(1, ...vals.filter((v) => typeof v === "number"));
  const W = 720, H = 150, pad = 18, bw = (W - pad * 2) / hourly.length;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 22}`);
  svg.setAttribute("aria-hidden", "true");
  hourly.forEach((h, i) => {
    if (typeof h.pm2_5 !== "number") return;
    const bh = Math.max(2, (h.pm2_5 / max) * H);
    const r = document.createElementNS(NS, "rect");
    r.setAttribute("x", pad + i * bw + 1);
    r.setAttribute("y", H - bh);
    r.setAttribute("width", Math.max(2, bw - 2));
    r.setAttribute("height", bh);
    r.setAttribute("rx", 2);
    r.setAttribute("fill", typeof h.us_aqi === "number" ? colorVar(h.us_aqi) : "#999");
    svg.append(r);
    if (i % 4 === 0) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", pad + i * bw);
      t.setAttribute("y", H + 16);
      t.setAttribute("font-size", "11");
      t.setAttribute("fill", "#5a6561");
      t.textContent = hhmm(h.time);
      svg.append(t);
    }
  });
  $("chart").replaceChildren(svg);
}

function render({ air, impact, plan, source, model }) {
  const c = air.current;
  $("aqi-num").textContent = c.usAqi;
  $("aqi-badge").style.background = colorVar(c.usAqi);
  $("aqi-place").textContent = air.place.name;
  $("aqi-cat").textContent = `${c.category.label}. ${c.category.advice}`;
  const poll = [["PM2.5", c.pm2_5], ["PM10", c.pm10], ["NO2", c.no2], ["O3", c.o3]]
    .filter(([, v]) => v !== null).map(([k, v]) => `${k} ${v}`).join("   ");
  $("aqi-poll").textContent = `${poll} (ug/m3). Model time ${air.observedAt?.replace("T", " ") ?? "unknown"}.`;
  $("aqi-note").textContent = air.attribution.note;

  renderChart(air.hourly);
  const w = air.cleanestWindow, x = air.worstWindow;
  const text = w ? `Cleanest two hours: ${hhmm(w.start)} to ${hhmm(w.end)} (average PM2.5 ${w.meanPm25}). ` : "";
  const t2 = x ? `Worst two hours: ${hhmm(x.start)} to ${hhmm(x.end)} (average PM2.5 ${x.meanPm25}).` : "";
  $("chart-text").textContent = text + t2;
  $("chart").setAttribute("aria-label", `Hourly PM2.5 for the next 24 hours. ${text}${t2}`);

  const src = $("source");
  src.textContent = source === "ai" ? `Written by Gemini (${model}) from the data above` : "Rule-based plan: the AI service was unavailable";
  src.classList.toggle("rules", source !== "ai");
  $("p-head").textContent = plan.headline;
  $("p-risk").textContent = plan.riskSummary;
  const qa = $("p-qa");
  qa.hidden = !plan.questionAnswer;
  qa.textContent = plan.questionAnswer ? `Your question: ${plan.questionAnswer}` : "";
  fillList("p-routine", plan.routine, (r) => stepItem(r.when, r.action, r.why));
  fillList("p-indoor", plan.indoor, (r) => stepItem(r.cost ? `Cost ${r.cost}` : "", r.action, r.why));
  fillList("p-swaps", plan.swaps, (r) => stepItem("", r.swap, `${r.why} ${r.impactNote}`.trim()));
  fillList("p-watch", plan.watchOuts, (s) => el("li", s));

  const table = $("impact");
  const rows = impact.alternatives;
  table.hidden = !rows.length;
  if (rows.length) {
    const body = table.querySelector("tbody");
    body.replaceChildren(
      rowOf("Now", impact.currentKgPerYear, "-"),
      ...rows.map((a) => rowOf(a.label, a.kgPerYear, `${a.savedKgPerYear} kg (${a.savedPercent}%)`)),
    );
  }
  $("impact-note").textContent = impact.note;
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function rowOf(...cells) {
  const tr = document.createElement("tr");
  cells.forEach((c, i) => tr.append(el(i === 0 ? "th" : "td", String(c)), ));
  tr.firstChild.setAttribute("scope", "row");
  return tr;
}

function buildRequest() {
  const f = new FormData(form);
  const place = String(f.get("place") || "").trim();
  const location = coords && !place ? { lat: coords.lat, lon: coords.lon } : { city: place };
  return {
    location,
    profile: {
      household: { children: f.has("children"), elderly: f.has("elderly"), respiratory: f.has("respiratory") },
      commute: { mode: f.get("mode"), oneWayKm: Number(f.get("km") || 0), daysPerWeek: Number(f.get("days") || 0) },
      home: { cooking: f.get("cooking"), purifier: f.has("purifier"), windows: f.get("windows") },
      budget: f.get("budget"),
      question: String(f.get("question") || "").trim(),
    },
  };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = buildRequest();
  if (!body.location.city && body.location.lat === undefined) {
    setStatus("Enter a city or area first.", true);
    $("place").focus();
    return;
  }
  const btn = $("go");
  btn.disabled = true;
  setStatus("Reading today's air and writing your plan. This takes a few seconds.");
  try {
    const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    setStatus("");
    render(data);
  } catch (err) {
    setStatus(err.message || "Could not make the plan. Try again.", true);
  } finally {
    btn.disabled = false;
  }
});

$("geo").addEventListener("click", () => {
  if (!navigator.geolocation) return setStatus("Your browser cannot share location. Type a city instead.", true);
  setStatus("Asking for your location...");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      $("place").value = "";
      $("place").placeholder = "Using your current location";
      setStatus("Location set. Press Make my plan.");
    },
    () => setStatus("Location was not shared. Type a city instead.", true),
    { timeout: 8000, maximumAge: 600000 },
  );
});

$("place").addEventListener("input", () => { if ($("place").value) coords = null; });
