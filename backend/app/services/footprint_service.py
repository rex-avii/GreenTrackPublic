from typing import Dict
from ..models.schemas import FootprintInput

DIET_MONTHLY = {
    "meat_heavy": 216.0,
    "average": 168.0,
    "low_meat": 120.0,
    "vegetarian": 114.0,
    "vegan": 87.0,
}

FACTORS = {
    "electricity_kwh": 0.42,
    "gas_m3": 2.02,
    "car_km": 0.171,
    "public_transport_km": 0.041,
    "flight_hours": 90.0,
    "water_l": 0.000344,
    "spend": 0.35,
}


def compute(inp: FootprintInput) -> Dict[str, float]:
    home = inp.electricity_kwh * FACTORS["electricity_kwh"] + inp.gas_m3 * FACTORS["gas_m3"]
    travel = (
        inp.car_km * FACTORS["car_km"]
        + inp.public_transport_km * FACTORS["public_transport_km"]
        + inp.flight_hours * FACTORS["flight_hours"]
    )
    food = DIET_MONTHLY.get(inp.diet, DIET_MONTHLY["average"])
    waste = inp.waste_kg_week * 4.33 * (0.25 if inp.recycles else 0.58)
    water = inp.water_liters_day * 30 * FACTORS["water_l"]
    goods = inp.shopping_spend * FACTORS["spend"]
    b = {
        "home": round(home, 2),
        "travel": round(travel, 2),
        "food": round(food, 2),
        "waste": round(waste, 2),
        "water": round(water, 2),
        "goods": round(goods, 2),
    }
    b["total"] = round(sum(b.values()), 2)
    return b
