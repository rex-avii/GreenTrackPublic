import json
import logging
import uuid
from typing import List

from ..core.config import settings

logger = logging.getLogger("greentrack.ai")

FALLBACK_TIPS = [
    {"title": "Switch to LED lighting", "description": "Replacing all remaining incandescent or CFL bulbs with LEDs cuts lighting energy by up to 80% with no lifestyle change.", "category": "Home Energy", "co2_saving_kg": 18, "money_saving": 12, "effort": "low"},
    {"title": "Lower thermostat by 2°C", "description": "Each degree of heating reduction trims roughly 6% off your heating energy bill.", "category": "Home Energy", "co2_saving_kg": 30, "money_saving": 22, "effort": "low"},
    {"title": "Combine errands into one trip", "description": "Cold starts are the least efficient part of driving. Batch your weekly errands into a single route.", "category": "Travel", "co2_saving_kg": 24, "money_saving": 18, "effort": "medium"},
    {"title": "Two plant-based days a week", "description": "Shifting two days a week away from red meat lowers your food footprint noticeably and cuts grocery spend.", "category": "Food", "co2_saving_kg": 26, "money_saving": 20, "effort": "medium"},
    {"title": "Unplug idle electronics", "description": "Standby power can be 5-10% of household electricity. Use a smart power strip for entertainment gear.", "category": "Home Energy", "co2_saving_kg": 9, "money_saving": 7, "effort": "low"},
    {"title": "Fix leaks and shorten showers", "description": "Reducing shower time by 3 minutes saves both water and the energy used to heat it.", "category": "Water", "co2_saving_kg": 11, "money_saving": 9, "effort": "low"},
]


def _build_prompt(entry: dict) -> str:
    inp, b = entry["inputs"], entry["breakdown"]
    cur = inp.get("currency", "USD")
    return (
        f"User monthly carbon data (kg CO2e): home {b['home']}, travel {b['travel']}, food {b['food']}, "
        f"waste {b['waste']}, water {b['water']}, goods {b['goods']}, total {b['total']}.\n"
        f"Raw inputs: electricity {inp.get('electricity_kwh')} kWh/mo, gas {inp.get('gas_m3')} m3/mo, "
        f"car {inp.get('car_km')} km/mo, public transport {inp.get('public_transport_km')} km/mo, "
        f"flights {inp.get('flight_hours')} h/mo, diet {inp.get('diet')}, waste {inp.get('waste_kg_week')} kg/week, "
        f"recycles {inp.get('recycles')}, water {inp.get('water_liters_day')} L/day, "
        f"shopping {inp.get('shopping_spend')} {cur}/mo, household size {inp.get('household_size')}, "
        f"region {inp.get('region')}.\n"
        "Return ONLY a JSON array of exactly 6 objects, ordered by highest impact first. Each object: "
        '{"title": short actionable title, "description": 2 sentences explaining the action and why it fits this user, '
        '"category": one of Home Energy|Travel|Food|Waste|Water|Goods, "co2_saving_kg": realistic monthly kg CO2e saved (number), '
        f'"money_saving": realistic monthly money saved in {cur} (number), "effort": low|medium|high}}. '
        "Target the user's largest emission categories. No markdown, no prose."
    )


def _parse(raw: str) -> List[dict]:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.lstrip().startswith("json"):
            raw = raw.lstrip()[4:]
    s, e = raw.find("["), raw.rfind("]")
    data = json.loads(raw[s:e + 1])
    out = []
    for d in data[:6]:
        out.append({
            "tip_id": str(uuid.uuid4()),
            "title": str(d.get("title", "Reduce emissions")),
            "description": str(d.get("description", "")),
            "category": str(d.get("category", "General")),
            "co2_saving_kg": float(d.get("co2_saving_kg") or 0),
            "money_saving": float(d.get("money_saving") or 0),
            "effort": str(d.get("effort", "medium")),
            "source": "ai",
        })
    if len(out) < 6:
        logger.warning(f"AI returned only {len(out)} tips")
    return out


async def generate_tips(entry: dict, user: dict) -> List[dict]:
    from emergentintegrations.llm.chat import LlmChat, UserMessage

    chat = LlmChat(
        api_key=settings.EMERGENT_LLM_KEY,
        session_id=f"tips-{user['user_id']}-{entry['entry_id']}",
        system_message="You are a sustainability and household-energy economics expert. You output strict JSON only.",
    ).with_model("anthropic", settings.AI_MODEL)
    text = await chat.send_message(UserMessage(text=_build_prompt(entry)))
    return _parse(text)


def fallback_tips() -> List[dict]:
    return [{**t, "tip_id": str(uuid.uuid4()), "source": "fallback"} for t in FALLBACK_TIPS]
