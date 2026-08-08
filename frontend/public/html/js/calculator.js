import { IMG, api, toast, requireAuth } from "./api.js";

requireAuth(false);
document.getElementById("bannerImg").src = IMG.turbines2;

const form = {
  mode: "simple", electricity_kwh: "", gas_m3: "", car_km: "", public_transport_km: "", flight_hours: "",
  diet: "average", waste_kg_week: "", recycles: false, water_liters_day: "", shopping_spend: "",
  household_size: "1", region: "Global", currency: "USD",
};

const DIET_OPTS = [
  ["meat_heavy", "Meat with most meals", "~216 kg CO₂e / month"],
  ["average", "Average mixed diet", "~168 kg CO₂e / month"],
  ["low_meat", "Low meat", "~120 kg CO₂e / month"],
  ["vegetarian", "Vegetarian", "~114 kg CO₂e / month"],
  ["vegan", "Vegan", "~87 kg CO₂e / month"],
];

const num = (key, label, unit, ph, testid) => `
  <div>
    <span class="label">${label}</span>
    <div class="input-unit mt-8">
      <input type="number" min="0" step="any" value="${form[key]}" placeholder="${ph}"
        data-key="${key}" data-testid="${testid}" />
      <span class="unit">${unit}</span>
    </div>
  </div>`;

const select = (key, label, opts, testid) => `
  <div>
    <span class="label">${label}</span>
    <select class="mt-8" data-key="${key}" data-testid="${testid}">
      ${opts.map(([v, t]) => `<option value="${v}" ${form[key] === v ? "selected" : ""}>${t}</option>`).join("")}
    </select>
  </div>`;

const recycleRow = `
  <div style="grid-column:1/-1">
    <label class="switch-row">
      <span>I recycle and compost regularly<br /><span class="label">Lowers your waste emission factor</span></span>
      <span class="switch"><input type="checkbox" data-key="recycles" data-testid="input-recycles" ${form.recycles ? "checked" : ""} /><i></i></span>
    </label>
  </div>`;

const STEPS = {
  simple: [{ icon: "⚡", title: "Quick estimate", sub: "Four essentials — done in under a minute." }],
  detailed: [
    { icon: "⚡", title: "Home energy", sub: "Pull these from your latest utility bills." },
    { icon: "◎", title: "Mobility", sub: "Distance travelled per month across modes." },
    { icon: "◍", title: "Diet", sub: "Your typical eating pattern." },
    { icon: "♲", title: "Waste, water & goods", sub: "Household consumption habits." },
  ],
};

let step = 0;

function fieldsHtml() {
  if (form.mode === "simple") {
    return (
      num("electricity_kwh", "Electricity used", "kWh / mo", "320", "input-electricity") +
      num("car_km", "Car distance", "km / mo", "600", "input-car") +
      select("diet", "Diet pattern", DIET_OPTS.map(([v, t]) => [v, t]), "input-diet") +
      num("waste_kg_week", "Household waste", "kg / week", "8", "input-waste") +
      recycleRow
    );
  }
  if (step === 0)
    return (
      num("electricity_kwh", "Electricity used", "kWh / mo", "320", "input-electricity") +
      num("gas_m3", "Natural gas", "m³ / mo", "45", "input-gas") +
      num("household_size", "Household size", "people", "3", "input-household") +
      select("currency", "Currency", ["USD", "EUR", "GBP", "INR", "AUD", "CAD"].map((c) => [c, c]), "input-currency")
    );
  if (step === 1)
    return (
      num("car_km", "Car distance", "km / mo", "600", "input-car") +
      num("public_transport_km", "Public transport", "km / mo", "120", "input-transit") +
      num("flight_hours", "Flight time", "hrs / mo", "2", "input-flights") +
      select("region", "Region", ["Global", "North America", "Europe", "Asia", "Africa", "South America", "Oceania"].map((r) => [r, r]), "input-region")
    );
  if (step === 2)
    return `<div style="grid-column:1/-1" data-testid="diet-options">${DIET_OPTS.map(
      ([v, t, d]) => `
      <button type="button" class="choice ${form.diet === v ? "active" : ""}" data-diet="${v}" data-testid="diet-${v}">
        <span><span class="t">${t}</span><br /><span class="label">${d}</span></span>
        <span class="green">${form.diet === v ? "✓" : ""}</span>
      </button>`
    ).join("")}</div>`;
  return (
    num("waste_kg_week", "Household waste", "kg / week", "8", "input-waste") +
    num("water_liters_day", "Water use", "L / day", "150", "input-water") +
    `<div style="grid-column:1/-1">${num("shopping_spend", `Goods & shopping spend (${form.currency})`, "per mo", "400", "input-shopping")}</div>` +
    recycleRow
  );
}

function render() {
  const steps = STEPS[form.mode];
  const s = steps[step];
  document.getElementById("stepIcon").textContent = s.icon;
  document.getElementById("stepTitle").textContent = s.title;
  document.getElementById("stepSub").textContent = s.sub;
  document.getElementById("fields").innerHTML = fieldsHtml();

  const pw = document.getElementById("progressWrap");
  pw.hidden = form.mode !== "detailed";
  if (form.mode === "detailed") {
    const pct = Math.round(((step + 1) / steps.length) * 100);
    document.getElementById("stepLabel").textContent = `Step ${step + 1} of ${steps.length}`;
    document.getElementById("pctLabel").textContent = pct + "%";
    document.getElementById("progressBar").style.width = pct + "%";
  }

  document.getElementById("backBtn").textContent = step === 0 ? "← Cancel" : "← Back";
  const nb = document.getElementById("nextBtn");
  const last = step === steps.length - 1;
  nb.textContent = last ? "Calculate footprint" : "Continue →";
  nb.setAttribute("data-testid", last ? "calc-submit-btn" : "calc-next-btn");

  document.querySelectorAll("#fields [data-key]").forEach((el) => {
    el.addEventListener(el.type === "checkbox" ? "change" : "input", () => {
      form[el.dataset.key] = el.type === "checkbox" ? el.checked : el.value;
    });
  });
  document.querySelectorAll("#fields [data-diet]").forEach((el) => {
    el.addEventListener("click", () => {
      form.diet = el.dataset.diet;
      render();
    });
  });
}

document.querySelectorAll(".tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    form.mode = b.dataset.mode;
    step = 0;
    render();
  });
});

document.getElementById("backBtn").addEventListener("click", () => {
  if (step === 0) location.href = "dashboard.html";
  else {
    step -= 1;
    render();
  }
});

document.getElementById("nextBtn").addEventListener("click", async () => {
  const steps = STEPS[form.mode];
  if (step < steps.length - 1) {
    step += 1;
    return render();
  }
  const nb = document.getElementById("nextBtn");
  nb.disabled = true;
  nb.textContent = "Calculating…";
  try {
    const payload = { ...form, household_size: parseInt(form.household_size || "1", 10) };
    Object.keys(payload).forEach((k) => {
      if (["mode", "diet", "region", "currency", "household_size"].includes(k) || typeof payload[k] === "boolean") return;
      payload[k] = parseFloat(payload[k] || 0) || 0;
    });
    await api.post("/footprint/calculate", payload);
    toast("Footprint calculated");
    location.href = "dashboard.html";
  } catch (e) {
    toast(e.message, "err");
    nb.disabled = false;
    nb.textContent = "Calculate footprint";
  }
});

render();
