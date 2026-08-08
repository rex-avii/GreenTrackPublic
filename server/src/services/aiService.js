const { v4: uuid } = require("uuid");
const env = require("../config/env");

const FALLBACK_TIPS = [
  { title: "Switch to LED lighting", description: "Replacing all remaining incandescent or CFL bulbs with LEDs cuts lighting energy by up to 80% with no lifestyle change.", category: "Home Energy", co2_saving_kg: 18, money_saving: 12, effort: "low" },
  { title: "Lower thermostat by 2°C", description: "Each degree of heating reduction trims roughly 6% off your heating energy bill.", category: "Home Energy", co2_saving_kg: 30, money_saving: 22, effort: "low" },
  { title: "Combine errands into one trip", description: "Cold starts are the least efficient part of driving. Batch your weekly errands into a single route.", category: "Travel", co2_saving_kg: 24, money_saving: 18, effort: "medium" },
  { title: "Two plant-based days a week", description: "Shifting two days a week away from red meat lowers your food footprint noticeably and cuts grocery spend.", category: "Food", co2_saving_kg: 26, money_saving: 20, effort: "medium" },
  { title: "Unplug idle electronics", description: "Standby power can be 5-10% of household electricity. Use a smart power strip for entertainment gear.", category: "Home Energy", co2_saving_kg: 9, money_saving: 7, effort: "low" },
  { title: "Fix leaks and shorten showers", description: "Reducing shower time by 3 minutes saves both water and the energy used to heat it.", category: "Water", co2_saving_kg: 11, money_saving: 9, effort: "low" },
];

function buildPrompt(entry) {
  const i = entry.inputs;
  const b = entry.breakdown;
  const cur = i.currency || "USD";
  return (
    `User monthly carbon data (kg CO2e): home ${b.home}, travel ${b.travel}, food ${b.food}, ` +
    `waste ${b.waste}, water ${b.water}, goods ${b.goods}, total ${b.total}.\n` +
    `Raw inputs: electricity ${i.electricity_kwh} kWh/mo, gas ${i.gas_m3} m3/mo, car ${i.car_km} km/mo, ` +
    `public transport ${i.public_transport_km} km/mo, flights ${i.flight_hours} h/mo, diet ${i.diet}, ` +
    `waste ${i.waste_kg_week} kg/week, recycles ${i.recycles}, water ${i.water_liters_day} L/day, ` +
    `shopping ${i.shopping_spend} ${cur}/mo, household size ${i.household_size}, region ${i.region}.\n` +
    "Return ONLY a JSON array of exactly 6 objects, ordered by highest impact first. Each object: " +
    '{"title": short actionable title, "description": 2 sentences explaining the action and why it fits this user, ' +
    '"category": one of Home Energy|Travel|Food|Waste|Water|Goods, "co2_saving_kg": realistic monthly kg CO2e saved (number), ' +
    `"money_saving": realistic monthly money saved in ${cur} (number), "effort": low|medium|high}. ` +
    "Target the user's largest emission categories. No markdown, no prose."
  );
}

function parseTips(raw) {
  let text = String(raw).trim();
  if (text.startsWith("```")) {
    text = text.split("```")[1] || text;
    if (text.trimStart().startsWith("json")) text = text.trimStart().slice(4);
  }
  const s = text.indexOf("[");
  const e = text.lastIndexOf("]");
  const data = JSON.parse(text.slice(s, e + 1));
  const out = data.slice(0, 6).map((d) => ({
    tip_id: uuid(),
    title: String(d.title || "Reduce emissions"),
    description: String(d.description || ""),
    category: String(d.category || "General"),
    co2_saving_kg: Number(d.co2_saving_kg) || 0,
    money_saving: Number(d.money_saving) || 0,
    effort: String(d.effort || "medium"),
    source: "ai",
  }));
  if (out.length < 6) {
    // Treat a short/partial parse as a failure so the caller falls back and flags ai_powered=false.
    throw new Error(`model returned only ${out.length} tips`);
  }
  return out;
}

// Claude Sonnet 4.6 through the Emergent universal-key gateway (OpenAI-compatible).
async function generateTips(entry) {
  const res = await fetch(`${env.INTEGRATION_PROXY_URL}/llm/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.EMERGENT_LLM_KEY}`,
      "Content-Type": "application/json",
      ...(env.APP_URL ? { "X-App-ID": env.APP_URL } : {}),
    },
    body: JSON.stringify({
      model: env.AI_MODEL,
      max_tokens: 2000,
      messages: [
        { role: "system", content: "You are a sustainability and household-energy economics expert. You output strict JSON only." },
        { role: "user", content: buildPrompt(entry) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM gateway ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return parseTips(data.choices[0].message.content);
}

const fallbackTips = () => FALLBACK_TIPS.map((t) => ({ ...t, tip_id: uuid(), source: "fallback" }));

module.exports = { generateTips, fallbackTips, FALLBACK_TIPS };
