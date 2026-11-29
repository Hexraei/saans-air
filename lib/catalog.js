// Vetted action catalog. The model may only choose from these ids and add a short personal note.
// Each action has fixed English and Hindi text and a source whose page content supports it.
// "applies" decides eligibility from the air data and the household profile, in code.

export const SOURCES = {
  epaClean: {
    label: "US EPA: Create a clean room (wildfire smoke)",
    url: "https://www.epa.gov/indoor-air-quality-iaq/create-clean-room-protect-indoor-air-quality-during-wildfire",
  },
  epaSmoke: {
    label: "US EPA: Wildfires and indoor air quality",
    url: "https://www.epa.gov/indoor-air-quality-iaq/wildfires-and-indoor-air-quality-iaq",
  },
  epaCleaners: {
    label: "US EPA: Guide to air cleaners in the home",
    url: "https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home",
  },
  airnow: { label: "AirNow: AQI basics", url: "https://www.airnow.gov/aqi/aqi-basics/" },
  who: {
    label: "WHO: Household air pollution and health",
    url: "https://www.who.int/news-room/fact-sheets/detail/household-air-pollution-and-health",
  },
};

const BAD = (c) => c.aqi > 150;
const ELEVATED = (c) => c.aqi > 100;
const hasTrips = (c) => c.commute.mode !== "none" && c.commute.oneWayKm > 0 && c.commute.daysPerWeek > 0;

export const CATALOG = [
  // routine
  {
    id: "r-close-windows", kind: "routine", source: "epaSmoke", cost: "free",
    applies: (c) => BAD(c) || (ELEVATED(c) && c.windows !== "mostly_closed"),
    en: { title: "Keep windows and doors closed today", how: "Open them only briefly when you must. Use fans or air conditioning to stay cool if you need to." },
    hi: { title: "आज खिड़कियां और दरवाज़े बंद रखें", how: "ज़रूरत हो तो ही थोड़ी देर के लिए खोलें। गर्मी लगे तो पंखे या एसी का उपयोग करें।" },
  },
  {
    id: "r-air-cleaner-window", kind: "routine", source: null, cost: "free",
    applies: (c) => !BAD(c) && c.window && c.aqi <= 150,
    en: { title: "If you air the rooms, do it in the cleanest hours of the model", how: "Open windows for a short time in the cleaner window shown below, then close them again." },
    hi: { title: "कमरों में हवा करनी हो तो मॉडल के सबसे साफ़ घंटों में करें", how: "नीचे दिखाई गई साफ़ अवधि में थोड़ी देर खिड़की खोलें, फिर बंद कर दें।" },
  },
  {
    id: "r-indoor-exercise", kind: "routine", source: "epaSmoke", cost: "free",
    applies: (c) => ELEVATED(c),
    en: { title: "Move exercise indoors or make it lighter", how: "Avoid strenuous activity outdoors while the air is poor, so you breathe in less polluted air." },
    hi: { title: "कसरत घर के अंदर करें या हल्की रखें", how: "हवा खराब हो तो बाहर ज़ोरदार गतिविधि से बचें, ताकि कम प्रदूषित हवा सांस में जाए।" },
  },
  {
    id: "r-sensitive-limit", kind: "routine", source: "airnow", cost: "free",
    applies: (c) => c.sensitive && c.aqi > 50,
    en: { title: "Keep outdoor time short and light for children, older adults and anyone with a lung or heart condition", how: "AirNow's AQI guidance names these as sensitive groups." },
    hi: { title: "बच्चों, बुज़ुर्गों और फेफड़े या हृदय के रोगियों के लिए बाहर का समय छोटा और हल्का रखें", how: "AirNow की AQI गाइडेंस इन्हें संवेदनशील समूह बताती है।" },
  },
  {
    id: "r-shift-trips", kind: "routine", source: null, cost: "free",
    applies: (c) => ELEVATED(c) && hasTrips(c) && c.window,
    en: { title: "Move trips you can postpone into the cleaner hours", how: "The model shows lower fine-particle levels in the window below. Traffic and local conditions can differ, so treat it as a comparison, not a guarantee." },
    hi: { title: "जो यात्राएं टाली जा सकें उन्हें साफ़ घंटों में करें", how: "मॉडल के अनुसार नीचे दी अवधि में बारीक कण कम हैं। ट्रैफ़िक और स्थानीय हालात अलग हो सकते हैं, इसे तुलना मानें, गारंटी नहीं।" },
  },
  {
    id: "r-respirator", kind: "routine", source: "epaClean", cost: "low",
    applies: (c) => BAD(c) && c.budget !== "free",
    en: { title: "If you must be outside for long, consider a well-fitted N95-type respirator", how: "EPA lists N95 respirators among smoke emergency supplies. Fit matters, so check the seal on your face." },
    hi: { title: "लंबे समय बाहर रहना ही पड़े तो ठीक से फिट होने वाला N95 जैसा रेस्पिरेटर सोचें", how: "EPA धुएं के आपातकालीन सामान में N95 रेस्पिरेटर गिनता है। फिट मायने रखता है, चेहरे पर सील जांच लें।" },
  },
  // indoor
  {
    id: "i-clean-room", kind: "indoor", source: "epaClean", cost: "free",
    applies: (c) => ELEVATED(c),
    en: { title: "Make one clean room", how: "Pick one room with fewer openings, keep its windows and doors shut, and spend most indoor time there. Add an air cleaner to it if you have one." },
    hi: { title: "एक साफ़ कमरा बनाएं", how: "कम खुले हिस्सों वाला एक कमरा चुनें, उसकी खिड़की और दरवाज़े बंद रखें और घर में ज़्यादातर समय वहीं बिताएं। एयर क्लीनर हो तो उसी कमरे में लगाएं।" },
  },
  {
    id: "i-run-purifier", kind: "indoor", source: "epaCleaners", cost: "electricity",
    applies: (c) => c.purifier && c.aqi > 50,
    en: { title: "Run your purifier in the room you use most, with the door closed", how: "A portable air cleaner with a HEPA filter can clean the air in that room better than the rest of the home." },
    hi: { title: "अपना प्यूरीफ़ायर उस कमरे में चलाएं जहां आप सबसे ज़्यादा रहते हैं, दरवाज़ा बंद रखकर", how: "HEPA फ़िल्टर वाला पोर्टेबल एयर क्लीनर उस कमरे की हवा बाकी घर से ज़्यादा साफ़ कर सकता है।" },
  },
  {
    id: "i-diy-fan-filter", kind: "indoor", source: "epaSmoke", cost: "low",
    applies: (c) => !c.purifier && ["free", "low"].includes(c.budget) && ELEVATED(c),
    en: { title: "Build a box-fan filter as a temporary air cleaner", how: "Attach a furnace filter to a box fan with tape or a strap. EPA calls this a temporary alternative to a commercial air cleaner. Use the fan as supplied and do not leave it running unattended." },
    hi: { title: "अस्थायी एयर क्लीनर के रूप में बॉक्स-फ़ैन फ़िल्टर बनाएं", how: "बॉक्स फ़ैन पर टेप या पट्टी से फ़र्नेस फ़िल्टर लगाएं। EPA इसे व्यावसायिक एयर क्लीनर का अस्थायी विकल्प बताता है। पंखा जैसा मिला है वैसे ही चलाएं और बिना निगरानी के न छोड़ें।" },
  },
  {
    id: "i-buy-cleaner", kind: "indoor", source: "epaCleaners", cost: "medium to high",
    applies: (c) => !c.purifier && ["medium", "high"].includes(c.budget) && ELEVATED(c),
    en: { title: "Consider a portable air cleaner sized for your main room", how: "Look for a HEPA filter and a stated clean air delivery rate (CADR). Match it to the room size." },
    hi: { title: "अपने मुख्य कमरे के आकार का पोर्टेबल एयर क्लीनर सोचें", how: "HEPA फ़िल्टर और बताई गई CADR (क्लीन एयर डिलीवरी रेट) देखें। उसे कमरे के आकार से मिलाएं।" },
  },
  {
    id: "i-no-indoor-smoke", kind: "indoor", source: "epaSmoke", cost: "free",
    applies: (c) => ELEVATED(c),
    en: { title: "Avoid adding smoke indoors", how: "EPA lists burning candles or incense, frying or broiling food and dry vacuuming among things that add particles indoors." },
    hi: { title: "घर के अंदर धुआं न बढ़ाएं", how: "EPA के अनुसार मोमबत्ती या अगरबत्ती जलाना, तलना या भूनना और बिना HEPA वाला वैक्यूम चलाना घर में कण बढ़ाते हैं।" },
  },
  {
    id: "i-damp-mop", kind: "indoor", source: "epaClean", cost: "free",
    applies: (c) => c.aqi > 50,
    en: { title: "Dust and mop with a damp cloth", how: "EPA suggests a damp cloth so settled particles do not go back into the air." },
    hi: { title: "गीले कपड़े से धूल पोंछें और पोछा लगाएं", how: "EPA गीला कपड़ा सुझाता है ताकि जमे कण फिर हवा में न उठें।" },
  },
  {
    id: "i-cook-solid", kind: "indoor", source: "who", cost: "free",
    applies: (c) => ["biomass", "kerosene"].includes(c.cooking),
    en: { title: "Keep children out of the kitchen and cook with a window or exhaust open", how: "WHO says household air pollution from polluting fuels harms health and calls for clean fuels such as electricity, biogas or LPG." },
    hi: { title: "बच्चों को रसोई से दूर रखें और खिड़की या एग्ज़ॉस्ट खोलकर पकाएं", how: "WHO घर में ठोस ईंधन और केरोसिन जलाने को सेहत के लिए हानिकारक बताता है और बिजली, बायोगैस या LPG जैसे स्वच्छ ईंधन अपनाने की सलाह देता है।" },
  },
  // swaps
  {
    id: "s-commute", kind: "swap", source: null, cost: "varies", impact: "commute",
    applies: (c) => hasTrips(c) && c.altModes.length > 0,
    en: { title: "Swap part of your commute to a lower-emission mode", how: "Less vehicle exhaust and a lower footprint. This is an assumption-based estimate: rounded illustrative factors with a range, not a measurement." },
    hi: { title: "आने-जाने का कुछ हिस्सा कम उत्सर्जन वाले साधन से करें", how: "सड़क पर वाहनों का धुआं कम होता है और आपका कार्बन फुटप्रिंट घटता है। नीचे की तुलना में अनुमानित गुणक और दायरा इस्तेमाल हुआ है।" },
  },
  {
    id: "s-share-ride", kind: "swap", source: null, cost: "free", impact: "carpool",
    applies: (c) => ["car", "auto_rickshaw"].includes(c.commute.mode) && hasTrips(c),
    en: { title: "Share the ride with one more person", how: "Per person, the same trip emits about half as much when two people share it." },
    hi: { title: "एक और व्यक्ति के साथ सवारी साझा करें", how: "दो लोग एक ही यात्रा साझा करें तो प्रति व्यक्ति उत्सर्जन लगभग आधा रह जाता है।" },
  },
  {
    id: "s-clean-cooking", kind: "swap", source: "who", cost: "varies",
    applies: (c) => ["biomass", "kerosene"].includes(c.cooking),
    en: { title: "Plan a move to a clean cooking fuel", how: "WHO names electricity, biogas, LPG, solar and alcohol fuels as clean options. Ask your local scheme or distributor what support exists." },
    hi: { title: "स्वच्छ खाना पकाने के ईंधन की ओर बढ़ने की योजना बनाएं", how: "WHO बिजली, बायोगैस, LPG, सौर और अल्कोहल ईंधन को स्वच्छ विकल्प बताता है। अपनी स्थानीय योजना या वितरक से सहायता के बारे में पूछें।" },
  },
];

export const BY_ID = new Map(CATALOG.map((a) => [a.id, a]));

export function eligible(ctx) {
  return CATALOG.filter((a) => a.applies(ctx));
}
