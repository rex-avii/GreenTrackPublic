const DIET_MONTHLY = {
  meat_heavy: 216.0,
  average: 168.0,
  low_meat: 120.0,
  vegetarian: 114.0,
  vegan: 87.0,
};

const FACTORS = {
  electricity_kwh: 0.42,
  gas_m3: 2.02,
  car_km: 0.171,
  public_transport_km: 0.041,
  flight_hours: 90.0,
  water_l: 0.000344,
  spend: 0.35,
};

const GLOBAL_AVG_MONTHLY_KG = 400.0;

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = (v) => Math.round(v * 100) / 100;

function normalizeInput(body = {}) {
  return {
    mode: body.mode === "detailed" ? "detailed" : "simple",
    electricity_kwh: n(body.electricity_kwh),
    gas_m3: n(body.gas_m3),
    car_km: n(body.car_km),
    public_transport_km: n(body.public_transport_km),
    flight_hours: n(body.flight_hours),
    diet: DIET_MONTHLY[body.diet] ? body.diet : "average",
    waste_kg_week: n(body.waste_kg_week),
    recycles: Boolean(body.recycles),
    water_liters_day: n(body.water_liters_day),
    shopping_spend: n(body.shopping_spend),
    household_size: Math.max(1, parseInt(body.household_size || 1, 10) || 1),
    region: body.region || "Global",
    currency: body.currency || "USD",
  };
}

function compute(inp) {
  const home = inp.electricity_kwh * FACTORS.electricity_kwh + inp.gas_m3 * FACTORS.gas_m3;
  const travel =
    inp.car_km * FACTORS.car_km +
    inp.public_transport_km * FACTORS.public_transport_km +
    inp.flight_hours * FACTORS.flight_hours;
  const food = DIET_MONTHLY[inp.diet] ?? DIET_MONTHLY.average;
  const waste = inp.waste_kg_week * 4.33 * (inp.recycles ? 0.25 : 0.58);
  const water = inp.water_liters_day * 30 * FACTORS.water_l;
  const goods = inp.shopping_spend * FACTORS.spend;

  const b = {
    home: r2(home),
    travel: r2(travel),
    food: r2(food),
    waste: r2(waste),
    water: r2(water),
    goods: r2(goods),
  };
  b.total = r2(Object.values(b).reduce((a, c) => a + c, 0));
  return b;
}

module.exports = { compute, normalizeInput, DIET_MONTHLY, GLOBAL_AVG_MONTHLY_KG };
