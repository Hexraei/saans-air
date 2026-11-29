// Rule-based plan used when the model is unavailable or its output fails checks.
// Same shape as the AI plan so the UI renders both the same way.

const hhmm = (iso) => (iso ? iso.slice(11, 16) : null);

export function fallbackPlan({ air, profile, impact }) {
  const aqi = air.current.usAqi;
  const cat = air.current.category;
  const sensitive = profile.household.children || profile.household.elderly || profile.household.respiratory;
  const bad = aqi > 150;
  const win = air.cleanestWindow;
  const when = win ? `${hhmm(win.start)} to ${hhmm(win.end)}` : "the cleaner hours";

  const routine = [
    {
      when: "Morning",
      action: bad
        ? "Keep windows closed and do any exercise indoors."
        : `Open windows briefly around ${when}, the cleanest two hours in the next day's model data.`,
      why: bad ? `Air is ${cat.label.toLowerCase()} right now (US AQI ${aqi}).` : "Short airing in the cleanest window swaps stale indoor air with less outdoor pollution.",
    },
    {
      when: "Commute",
      action: bad && ["cycle", "walk"].includes(profile.commute.mode)
        ? "Switch to a bus, metro or enclosed vehicle today if you can."
        : "Travel at the cleaner time if your schedule allows, and keep vehicle windows up in heavy traffic.",
      why: "Exertion raises how much polluted air you breathe in.",
    },
    {
      when: "Evening",
      action: sensitive
        ? "Keep children, older adults and anyone with lung or heart conditions to short, light outdoor time."
        : "Keep outdoor exercise light and short while AQI is above 100.",
      why: cat.advice,
    },
  ];

  const indoor = [];
  if (profile.home.purifier) indoor.push({ action: "Run your purifier in the room you spend the most time in, with doors closed.", cost: "Electricity only", why: "A HEPA purifier removes fine particles from the air in one room." });
  else if (["free", "low"].includes(profile.budget)) indoor.push({ action: "Build a box-fan filter: tape a furnace-style filter to a box fan. Use the fan as supplied and never leave it running unattended.", cost: "Low", why: "A fan pushing air through a filter removes fine particles at a fraction of a purifier's price." });
  else indoor.push({ action: "Consider a HEPA purifier sized for your main room.", cost: "Medium to high", why: "It lowers indoor fine particles when outdoor air is poor." });
  if (["biomass", "kerosene"].includes(profile.home.cooking)) indoor.push({ action: "Cook near an open window or under an exhaust fan, and keep children out of the kitchen.", cost: "Free", why: "Burning solid fuel or kerosene adds fine particles indoors." });
  else if (profile.home.cooking === "lpg") indoor.push({ action: "Switch on the kitchen exhaust or crack a window while cooking.", cost: "Free", why: "Cooking adds particles and gases indoors." });
  indoor.push({ action: "Damp-mop floors instead of dry sweeping.", cost: "Free", why: "Sweeping lifts settled dust back into the air." });

  const swaps = impact.alternatives.length
    ? impact.alternatives.map((a) => ({
        swap: `Commute by ${a.label.toLowerCase()} instead of ${profile.commute.mode.replace("_", " ")}.`,
        why: "Moving more people per vehicle cuts emissions per trip.",
        impactNote: `About ${a.savedKgPerYear} kg CO2e less per year (${a.savedPercent}%), using rounded illustrative factors.`,
      }))
    : [{ swap: "Share a ride or combine errands into one trip.", why: "Fewer vehicle trips mean less exhaust at street level.", impactNote: "No saving was calculated for your inputs." }];

  return {
    headline: `${cat.label}: plan for today in ${air.place.name}`,
    riskSummary: `US AQI is ${aqi} (${cat.label}). ${cat.advice}`,
    routine,
    indoor,
    swaps,
    watchOuts: ["This plan is rule-based because the AI service was unavailable.", "Not medical advice. Follow your clinician's guidance for lung or heart conditions."],
    questionAnswer: "",
  };
}
