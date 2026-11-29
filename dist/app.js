// Browser code. Every piece of server text goes through textContent, never innerHTML.
const $ = (id) => document.getElementById(id);
const form = $("form");
let coords = null;
let lastLang = "en";
let lastMode = "none";
let lastUseAi = false; // set when the user picks "Use my location"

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

function renderChart(hourly, win) {
  const vals = hourly.map((h) => h.pm2_5);
  const max = Math.max(1, ...vals.filter((v) => typeof v === "number"));
  const W = 720, H = 150, pad = 14, bw = (W - pad * 2) / hourly.length;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 30}`);
  svg.setAttribute("aria-hidden", "true");
  if (win) {
    const i0 = hourly.findIndex((h) => h.time >= win.start), i1 = hourly.findIndex((h) => h.time > win.end);
    if (i0 >= 0) {
      const last = i1 < 0 ? hourly.length : i1;
      const band = document.createElementNS(NS, "rect");
      band.setAttribute("x", pad + i0 * bw - 2); band.setAttribute("y", 0);
      band.setAttribute("width", (last - i0) * bw + 2); band.setAttribute("height", H + 2); band.setAttribute("rx", 6);
      band.setAttribute("fill", "#2d5b4e"); band.setAttribute("fill-opacity", ".16"); band.setAttribute("stroke", "#2d5b4e"); band.setAttribute("stroke-width", "1.5");
      svg.append(band);
    }
  }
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
      t.setAttribute("y", H + 22);
      t.setAttribute("font-size", "15");
      t.setAttribute("font-weight", "600");
      t.setAttribute("fill", "#26231f");
      t.textContent = hhmm(h.time);
      svg.append(t);
    }
  });
  $("chart").replaceChildren(svg);
}

function render({ air, impact, plan, source, model }) {
  plan.lang = lastLang;
  impact.currentMode = lastMode;
  const c = air.current;
  $("aqi-num").textContent = c.usAqi;
  $("aqi-card").style.background = colorVar(c.usAqi);
  $("aqi-place").textContent = air.place.name;
  $("aqi-cat").textContent = `${c.category.label}. ${c.category.advice}`;
  const poll = [["PM2.5", c.pm2_5], ["PM10", c.pm10], ["NO2", c.no2], ["O3", c.o3]]
    .filter(([, v]) => v !== null).map(([k, v]) => `${k} ${v}`).join("   ");
  $("aqi-poll").textContent = `${poll} (ug/m3). Model time ${air.observedAt?.replace("T", " ") ?? "unknown"}.`;
  $("aqi-note").textContent = air.attribution.note;

  renderChart(air.hourly, air.cleanestWindow);
  const w = air.cleanestWindow, x = air.worstWindow;
  const text = w ? `Lowest PM2.5 two hours: ${hhmm(w.start)} to ${hhmm(w.end)} (average PM2.5 ${w.meanPm25}). This compares fine particles only. The AQI can stay high in this window, so check it for the same hours. ` : "";
  const t2 = x ? `Worst two hours: ${hhmm(x.start)} to ${hhmm(x.end)} (average PM2.5 ${x.meanPm25}).` : "";
  $("chart-text").textContent = text + t2;
  $("chart").setAttribute("aria-label", `Hourly PM2.5 for the next 24 hours. ${text}${t2}`);

  const L = UI[plan.lang] ?? UI.en;
  const src = $("source");
  src.textContent = source === "ai" ? L.ai(model) : (lastUseAi ? L.rules : L.noAi);
  src.classList.toggle("rules", source !== "ai");
  $("p-head").textContent = plan.headline;
  $("p-risk").textContent = plan.summary;
  $("p-advice").textContent = plan.advice === plan.summary ? "" : plan.advice;
  const qa = $("p-qa");
  qa.hidden = !plan.questionAnswer;
  qa.textContent = plan.questionAnswer ? `${L.question}: ${plan.questionAnswer}` : "";
  $("h-routine").textContent = L.routine;
  $("h-indoor").textContent = L.indoor;
  $("h-swaps").textContent = L.swaps;
  $("print").textContent = L.print;
  document.documentElement.lang = plan.lang === "hi" ? "hi" : "en";
  fillList("p-routine", plan.routine, (a) => actionItem(a, L));
  fillList("p-indoor", plan.indoor, (a) => actionItem(a, L));
  fillList("p-swaps", plan.swaps, (a) => actionItem(a, L));
  $("p-watch").textContent = L.watch;
  renderHours(air, L);
  renderWhatIf(plan, impact, L);
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

const UI = {
  en: {
    ai: (m) => `Gemini (${m}) chose these actions from a fixed list with sources and wrote the notes from the data above.`,
    rules: "Gemini was unavailable, so this is the standard plan without household notes.",
    noAi: "Gemini is off, so nothing was sent to it. This is the standard plan without household notes.",
    question: "Your question", routine: "Your day", indoor: "Cleaner air at home", swaps: "Swaps that cut emissions",
    print: "Print or save this plan", forYou: "For your household", source: "Source", assumption: "Rough estimate with no source, see the numbers below.",
    whatif: "What if you travelled differently?", commuteBy: "Commute by", hours: "Hour by hour",
    hoursNote: "Modelled values from Open-Meteo (CAMS). Compare hours with each other. Local air and traffic can differ, so use these hours as a comparison.",
    lower: "lower", higher: "higher", similar: "about the same", now: "Now", time: "Time",
    watch: "General guidance for households. For lung or heart conditions, follow your clinician's advice.",
    perYear: "kg CO2e per year", range: "Illustrative range", rangeNote: "This band is an assumption used for illustration and has no measured basis.", vsNow: "versus your current mode", same: "No change from your current mode.", less: "less", more: "more", model: "Modelled estimate",
  },
  hi: {
    ai: (m) => `Gemini (${m}) ने स्रोतों वाली तय सूची से ये क्रियाएं चुनीं और ऊपर के आंकड़ों से टिप्पणियां लिखीं।`,
    rules: "Gemini उपलब्ध नहीं था, इसलिए यह घर की टिप्पणियों के बिना सामान्य योजना है।",
    noAi: "Gemini बंद है, इसलिए उसे कुछ नहीं भेजा गया। यह घर की टिप्पणियों के बिना सामान्य योजना है।",
    question: "आपका प्रश्न", routine: "आपका दिन", indoor: "घर में साफ़ हवा", swaps: "उत्सर्जन घटाने वाले बदलाव",
    print: "यह योजना प्रिंट या सेव करें", forYou: "आपके घर के लिए", source: "स्रोत", assumption: "बिना स्रोत का मोटा अनुमान, नीचे के आंकड़े देखें।",
    whatif: "यात्रा का तरीका बदलें तो?", commuteBy: "आने-जाने का साधन", hours: "घंटे के हिसाब से",
    hoursNote: "Open-Meteo (CAMS) के मॉडल वाले आंकड़े। घंटों की आपस में तुलना करें। स्थानीय हवा और ट्रैफ़िक अलग हो सकते हैं, इसलिए इन घंटों को तुलना के लिए पढ़ें।",
    lower: "कम", higher: "ज़्यादा", similar: "लगभग बराबर", now: "अभी", time: "समय",
    watch: "यह घरों के लिए सामान्य मार्गदर्शन है। फेफड़े या हृदय की समस्या में अपने डॉक्टर की सलाह मानें।",
    perYear: "किग्रा CO2e प्रति वर्ष", range: "उदाहरण दायरा", rangeNote: "यह दायरा उदाहरण के लिए लिया गया एक अनुमान है और इसका कोई मापा आधार नहीं है।", vsNow: "आपके मौजूदा साधन के मुकाबले", same: "मौजूदा साधन से कोई बदलाव नहीं।", less: "कम", more: "ज़्यादा", model: "मॉडल अनुमान",
  },
};

function actionItem(a, L) {
  const li = document.createElement("li");
  li.append(el("strong", a.title));
  li.append(el("span", a.how, "why"));
  if (a.note) li.append(el("span", `${L.forYou}: ${a.note}`, "note"));
  if (a.evidence) {
    const p = el("span", `${L.source}: `, "why");
    const link = document.createElement("a");
    link.href = a.evidence.url;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.textContent = a.evidence.label;
    p.append(link);
    li.append(p);
  } else if (a.assumption) {
    li.append(el("span", L.assumption, "why"));
  }
  return li;
}

function fmtRange(r) { return `${r.kg} (${r.low} to ${r.high})`; }

function renderWhatIf(plan, impact, L) {
  const card = $("whatif-card");
  const table = plan.modeTable;
  card.hidden = !table.length;
  if (!table.length) return;
  $("h-whatif").textContent = L.whatif;
  $("l-whatif").textContent = L.commuteBy;
  const sel = $("whatif");
  const current = impact.currentMode;
  sel.replaceChildren(...table.map((m) => { const o = el("option", m.label); o.value = m.mode; return o; }));
  sel.value = current;
  const nowRow = table.find((m) => m.mode === current);
  const update = () => {
    const row = table.find((m) => m.mode === sel.value);
    const diff = Math.round((nowRow.kg - row.kg) * 10) / 10;
    const lead = `${row.label}: ${fmtRange(row)} ${L.perYear}. `;
    $("whatif-out").textContent = lead + (row.mode === current ? L.same
      : `${Math.abs(diff)} kg ${diff > 0 ? L.less : L.more} ${L.vsNow}.`);
  };
  const bars = $("modebars");
  const maxKg = Math.max(1, ...table.map((m) => m.kg));
  const drawBars = () => bars.replaceChildren(...table.map((m) => {
    const row = el("div", undefined, "mb" + (m.mode === current ? " cur" : "") + (m.mode === sel.value ? " sel" : ""));
    const bar = el("span", undefined, "bar"); const fill = document.createElement("i"); fill.style.width = Math.max(2, (m.kg / maxKg) * 100) + "%"; bar.append(fill);
    row.append(el("span", m.label), bar, el("b", String(m.kg)));
    return row;
  }));
  sel.onchange = () => { update(); drawBars(); };
  update(); drawBars();
  $("impact-note").textContent = `${impact.note} ${L.range}: -30% to +30%. ${L.rangeNote}`;
}

function renderHours(air, L) {
  $("h-hours").textContent = L.hours;
  $("hours-note").textContent = L.hoursNote;
  const now = air.current.pm2_5;
  const rows = air.hourly.filter((h, i) => i % 2 === 0).slice(0, 12).map((h) => {
    let cmp = "";
    if (typeof h.pm2_5 === "number" && typeof now === "number" && now > 0) {
      const r = h.pm2_5 / now;
      cmp = r < 0.8 ? L.lower : r > 1.2 ? L.higher : L.similar;
    }
    return rowOf(hhmm(h.time), h.pm2_5 ?? "-", h.us_aqi ?? "-", cmp);
  });
  $("hours").querySelector("tbody").replaceChildren(...rows);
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
      lang: f.get("lang") === "hi" ? "hi" : "en",
      useAi: f.has("useai"),
      question: String(f.get("question") || "").trim(),
    },
  };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = buildRequest();
  lastLang = body.profile.lang;
  lastUseAi = body.profile.useAi;
  lastMode = body.profile.commute.mode;
  if (!body.location.city && body.location.lat === undefined) {
    setStatus("Enter a city or area first.", true);
    $("place").focus();
    return;
  }
  const btn = $("go");
  btn.disabled = true;
  $("results").hidden = true;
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
    () => setStatus("Location access was declined. Type a city to continue.", true),
    { timeout: 8000, maximumAge: 600000 },
  );
});

$("place").addEventListener("input", () => { if ($("place").value) coords = null; });

$("print").addEventListener("click", () => window.print());
