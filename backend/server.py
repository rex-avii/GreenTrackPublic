from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import json
import random
import asyncio
import logging
import uuid
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
import jwt
import resend

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("greentrack")

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
SENDER_EMAIL = os.environ['SENDER_EMAIL']
LOGO_URL = os.environ['LOGO_URL']
ADMIN_EMAILS = [e.strip().lower() for e in os.environ['ADMIN_EMAILS'].split(',')]
resend.api_key = os.environ['RESEND_API_KEY']

app = FastAPI(title="GreenTrack.ai")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)


# ---------------- Models ----------------
class OtpRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = None


class OtpVerify(BaseModel):
    email: EmailStr
    code: str


class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str = ""
    role: str = "user"
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    last_login: Optional[str] = None
    status: str = "active"


class FootprintInput(BaseModel):
    mode: str = "simple"  # simple | detailed
    electricity_kwh: float = 0
    gas_m3: float = 0
    car_km: float = 0
    public_transport_km: float = 0
    flight_hours: float = 0
    diet: str = "average"  # meat_heavy | average | low_meat | vegetarian | vegan
    waste_kg_week: float = 0
    recycles: bool = False
    water_liters_day: float = 0
    shopping_spend: float = 0
    household_size: int = 1
    region: str = "Global"
    currency: str = "USD"


class Entry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    entry_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    inputs: Dict[str, Any]
    breakdown: Dict[str, float]
    total_kg: float
    mode: str = "simple"


class TipDoc(BaseModel):
    model_config = ConfigDict(extra="ignore")
    tip_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    description: str
    category: str = "General"
    co2_saving_kg: float = 0
    money_saving: float = 0
    effort: str = "medium"
    source: str = "admin"
    active: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ActionToggle(BaseModel):
    title: str
    co2_saving_kg: float = 0
    money_saving: float = 0
    done: bool = True


class UserStatusUpdate(BaseModel):
    status: str


# ---------------- Emissions ----------------
DIET_MONTHLY = {"meat_heavy": 216.0, "average": 168.0, "low_meat": 120.0, "vegetarian": 114.0, "vegan": 87.0}


def compute(inp: FootprintInput) -> Dict[str, float]:
    home = inp.electricity_kwh * 0.42 + inp.gas_m3 * 2.02
    travel = inp.car_km * 0.171 + inp.public_transport_km * 0.041 + inp.flight_hours * 90.0
    food = DIET_MONTHLY.get(inp.diet, 168.0)
    waste = inp.waste_kg_week * 4.33 * (0.25 if inp.recycles else 0.58)
    water = inp.water_liters_day * 30 * 0.000344
    goods = inp.shopping_spend * 0.35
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


# ---------------- Auth helpers ----------------
def make_token(user: dict) -> str:
    payload = {
        "sub": user["user_id"],
        "email": user["email"],
        "role": user["role"],
        "exp": datetime.now(timezone.utc) + timedelta(days=14),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


async def current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = await db.users.find_one({"user_id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    if user.get("status") == "suspended":
        raise HTTPException(status_code=403, detail="Account suspended")
    return user


async def admin_user(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def otp_email_html(code: str, name: str) -> str:
    return f"""
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0b1410;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="background:#101d17;border:1px solid #1e3329;border-radius:8px;padding:32px;">
      <tr><td align="center"><img src="{LOGO_URL}" width="88" height="88" alt="GreenTrack.ai" style="border-radius:50%;background:#fff;" /></td></tr>
      <tr><td align="center" style="color:#e6f0ea;font-size:22px;padding-top:20px;">Verify your login</td></tr>
      <tr><td align="center" style="color:#8fa89a;font-size:14px;padding-top:8px;">Hi {name or 'there'}, use this code to access your GreenTrack.ai dashboard.</td></tr>
      <tr><td align="center" style="padding:26px 0;">
        <div style="display:inline-block;background:#16281f;border:1px solid #2c8d5a;border-radius:8px;padding:16px 28px;color:#3ddc84;font-size:34px;letter-spacing:10px;font-weight:bold;">{code}</div>
      </td></tr>
      <tr><td align="center" style="color:#6f8a7c;font-size:12px;">This code expires in 10 minutes. If you did not request it, ignore this email.</td></tr>
    </table>
  </td></tr>
</table>"""


# ---------------- Auth routes ----------------
@api_router.post("/auth/request-otp")
async def request_otp(req: OtpRequest):
    email = req.email.lower()
    code = f"{random.randint(0, 999999):06d}"
    await db.otps.delete_many({"email": email})
    await db.otps.insert_one({
        "email": email,
        "code": code,
        "name": req.name or "",
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat(),
        "attempts": 0,
    })
    delivered = False
    try:
        await asyncio.to_thread(resend.Emails.send, {
            "from": SENDER_EMAIL,
            "to": [email],
            "subject": f"{code} is your GreenTrack.ai verification code",
            "html": otp_email_html(code, req.name or ""),
        })
        delivered = True
    except Exception as e:
        logger.error(f"Resend failed for {email}: {e}")
    logger.info(f"OTP for {email}: {code}")
    resp = {"message": "OTP sent" if delivered else "OTP generated (email delivery unavailable)", "delivered": delivered}
    if not delivered:
        resp["dev_code"] = code
    return resp


@api_router.post("/auth/verify-otp")
async def verify_otp(req: OtpVerify):
    email = req.email.lower()
    rec = await db.otps.find_one({"email": email}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=400, detail="No OTP requested for this email")
    if datetime.fromisoformat(rec["expires_at"]) < datetime.now(timezone.utc):
        await db.otps.delete_many({"email": email})
        raise HTTPException(status_code=400, detail="OTP expired, please request a new one")
    if rec.get("attempts", 0) >= 5:
        await db.otps.delete_many({"email": email})
        raise HTTPException(status_code=429, detail="Too many attempts, request a new code")
    if rec["code"] != req.code.strip():
        await db.otps.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="Incorrect code")
    await db.otps.delete_many({"email": email})

    now = datetime.now(timezone.utc).isoformat()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        role = "admin" if email in ADMIN_EMAILS else "user"
        obj = User(email=email, name=rec.get("name") or email.split("@")[0], role=role, last_login=now)
        user = obj.model_dump()
        await db.users.insert_one(dict(user))
        user = await db.users.find_one({"email": email}, {"_id": 0})
    else:
        await db.users.update_one({"email": email}, {"$set": {"last_login": now}})
        user["last_login"] = now
    return {"token": make_token(user), "user": user}


@api_router.get("/auth/me")
async def me(user: dict = Depends(current_user)):
    return user


# ---------------- Footprint ----------------
@api_router.post("/footprint/calculate")
async def calculate(inp: FootprintInput, user: dict = Depends(current_user)):
    b = compute(inp)
    entry = Entry(user_id=user["user_id"], inputs=inp.model_dump(), breakdown=b, total_kg=b["total"], mode=inp.mode)
    await db.entries.insert_one(entry.model_dump())
    return entry.model_dump()


@api_router.get("/footprint/entries")
async def entries(user: dict = Depends(current_user)):
    docs = await db.entries.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return docs


@api_router.get("/footprint/summary")
async def summary(user: dict = Depends(current_user)):
    docs = await db.entries.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    actions = await db.actions.find({"user_id": user["user_id"], "done": True}, {"_id": 0}).to_list(500)
    latest = docs[0] if docs else None
    prev = docs[1] if len(docs) > 1 else None
    change = None
    if latest and prev and prev["total_kg"]:
        change = round((latest["total_kg"] - prev["total_kg"]) / prev["total_kg"] * 100, 1)
    global_avg = 400.0
    return {
        "latest": latest,
        "entries_count": len(docs),
        "change_pct": change,
        "global_avg_monthly_kg": global_avg,
        "trees_equivalent": round((latest["total_kg"] / 21.0), 1) if latest else 0,
        "money_saved": round(sum(a.get("money_saving", 0) for a in actions), 2),
        "co2_saved": round(sum(a.get("co2_saving_kg", 0) for a in actions), 2),
        "actions_done": len(actions),
        "history": [{"date": d["created_at"][:10], "total": d["total_kg"], **d["breakdown"]} for d in reversed(docs)],
    }


# ---------------- Recommendations ----------------
FALLBACK_TIPS = [
    {"title": "Switch to LED lighting", "description": "Replacing all remaining incandescent or CFL bulbs with LEDs cuts lighting energy by up to 80% with no lifestyle change.", "category": "Home Energy", "co2_saving_kg": 18, "money_saving": 12, "effort": "low"},
    {"title": "Lower thermostat by 2°C", "description": "Each degree of heating reduction trims roughly 6% off your heating energy bill.", "category": "Home Energy", "co2_saving_kg": 30, "money_saving": 22, "effort": "low"},
    {"title": "Combine errands into one trip", "description": "Cold starts are the least efficient part of driving. Batch your weekly errands into a single route.", "category": "Travel", "co2_saving_kg": 24, "money_saving": 18, "effort": "medium"},
    {"title": "Two plant-based days a week", "description": "Shifting two days a week away from red meat lowers your food footprint noticeably and cuts grocery spend.", "category": "Food", "co2_saving_kg": 26, "money_saving": 20, "effort": "medium"},
    {"title": "Unplug idle electronics", "description": "Standby power can be 5-10% of household electricity. Use a smart power strip for entertainment gear.", "category": "Home Energy", "co2_saving_kg": 9, "money_saving": 7, "effort": "low"},
    {"title": "Fix leaks and shorten showers", "description": "Reducing shower time by 3 minutes saves both water and the energy used to heat it.", "category": "Water", "co2_saving_kg": 11, "money_saving": 9, "effort": "low"},
]


async def ai_tips(entry: dict, user: dict) -> List[dict]:
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    inp = entry["inputs"]
    b = entry["breakdown"]
    prompt = (
        f"User monthly carbon data (kg CO2e): home {b['home']}, travel {b['travel']}, food {b['food']}, "
        f"waste {b['waste']}, water {b['water']}, goods {b['goods']}, total {b['total']}.\n"
        f"Raw inputs: electricity {inp.get('electricity_kwh')} kWh/mo, gas {inp.get('gas_m3')} m3/mo, "
        f"car {inp.get('car_km')} km/mo, public transport {inp.get('public_transport_km')} km/mo, "
        f"flights {inp.get('flight_hours')} h/mo, diet {inp.get('diet')}, waste {inp.get('waste_kg_week')} kg/week, "
        f"recycles {inp.get('recycles')}, water {inp.get('water_liters_day')} L/day, "
        f"shopping {inp.get('shopping_spend')} {inp.get('currency','USD')}/mo, household size {inp.get('household_size')}, "
        f"region {inp.get('region')}.\n"
        "Return ONLY a JSON array of exactly 6 objects, ordered by highest impact first. Each object: "
        '{"title": short actionable title, "description": 2 sentences explaining the action and why it fits this user, '
        '"category": one of Home Energy|Travel|Food|Waste|Water|Goods, "co2_saving_kg": realistic monthly kg CO2e saved (number), '
        f'"money_saving": realistic monthly money saved in {inp.get("currency","USD")} (number), "effort": low|medium|high}}. '
        "Target the user's largest emission categories. No markdown, no prose."
    )
    chat = LlmChat(
        api_key=os.environ['EMERGENT_LLM_KEY'],
        session_id=f"tips-{user['user_id']}-{entry['entry_id']}",
        system_message="You are a sustainability and household-energy economics expert. You output strict JSON only.",
    ).with_model("anthropic", "claude-sonnet-4-6")
    text = await chat.send_message(UserMessage(text=prompt))
    raw = text.strip()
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
    return out


@api_router.post("/recommendations/generate")
async def generate_recs(user: dict = Depends(current_user)):
    entry = await db.entries.find_one({"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])
    if not entry:
        raise HTTPException(status_code=400, detail="Calculate your footprint first")
    ai_powered = True
    try:
        tips = await ai_tips(entry, user)
    except Exception as e:
        logger.error(f"AI tips failed: {e}")
        ai_powered = False
        tips = [{**t, "tip_id": str(uuid.uuid4()), "source": "fallback"} for t in FALLBACK_TIPS]
    curated = await db.tips.find({"active": True}, {"_id": 0}).sort("created_at", -1).to_list(20)
    await db.recommendations.delete_many({"user_id": user["user_id"]})
    await db.recommendations.insert_one({
        "user_id": user["user_id"],
        "entry_id": entry["entry_id"],
        "tips": tips,
        "ai_powered": ai_powered,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"tips": tips, "curated": curated, "ai_powered": ai_powered}


@api_router.get("/recommendations")
async def get_recs(user: dict = Depends(current_user)):
    rec = await db.recommendations.find_one({"user_id": user["user_id"]}, {"_id": 0})
    curated = await db.tips.find({"active": True}, {"_id": 0}).sort("created_at", -1).to_list(20)
    actions = await db.actions.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    return {
        "tips": rec["tips"] if rec else [],
        "ai_powered": rec.get("ai_powered", False) if rec else False,
        "curated": curated,
        "actions": actions,
    }


@api_router.post("/actions/toggle")
async def toggle_action(a: ActionToggle, user: dict = Depends(current_user)):
    if a.done:
        await db.actions.update_one(
            {"user_id": user["user_id"], "title": a.title},
            {"$set": {"user_id": user["user_id"], "title": a.title, "co2_saving_kg": a.co2_saving_kg,
                      "money_saving": a.money_saving, "done": True,
                      "updated_at": datetime.now(timezone.utc).isoformat()}},
            upsert=True,
        )
    else:
        await db.actions.delete_many({"user_id": user["user_id"], "title": a.title})
    actions = await db.actions.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    return {"actions": actions}


# ---------------- Admin ----------------
@api_router.get("/admin/stats")
async def admin_stats(_: dict = Depends(admin_user)):
    users = await db.users.find({}, {"_id": 0}).to_list(2000)
    ents = await db.entries.find({}, {"_id": 0}).to_list(5000)
    actions = await db.actions.find({"done": True}, {"_id": 0}).to_list(5000)
    totals = {"home": 0.0, "travel": 0.0, "food": 0.0, "waste": 0.0, "water": 0.0, "goods": 0.0}
    for e in ents:
        for k in totals:
            totals[k] += e["breakdown"].get(k, 0)
    n = max(len(ents), 1)
    by_month: Dict[str, Dict[str, float]] = {}
    for e in ents:
        m = e["created_at"][:7]
        d = by_month.setdefault(m, {"month": m, "total": 0.0, "count": 0})
        d["total"] += e["total_kg"]
        d["count"] += 1
    trend = [{"month": v["month"], "avg": round(v["total"] / v["count"], 1), "entries": v["count"]}
             for v in sorted(by_month.values(), key=lambda x: x["month"])]
    return {
        "total_users": len(users),
        "active_users": len([u for u in users if u.get("status") == "active"]),
        "total_entries": len(ents),
        "avg_footprint": round(sum(e["total_kg"] for e in ents) / n, 1) if ents else 0,
        "co2_saved": round(sum(a.get("co2_saving_kg", 0) for a in actions), 1),
        "money_saved": round(sum(a.get("money_saving", 0) for a in actions), 2),
        "actions_completed": len(actions),
        "category_totals": [{"name": k.title(), "value": round(v / n, 1)} for k, v in totals.items()],
        "trend": trend,
    }


@api_router.get("/admin/users")
async def admin_users(_: dict = Depends(admin_user)):
    users = await db.users.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    out = []
    for u in users:
        latest = await db.entries.find_one({"user_id": u["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])
        cnt = await db.entries.count_documents({"user_id": u["user_id"]})
        out.append({**u, "latest_footprint": latest["total_kg"] if latest else None, "entries_count": cnt})
    return out


@api_router.patch("/admin/users/{user_id}")
async def update_user_status(user_id: str, body: UserStatusUpdate, _: dict = Depends(admin_user)):
    if body.status not in ("active", "suspended"):
        raise HTTPException(status_code=400, detail="Invalid status")
    r = await db.users.update_one({"user_id": user_id}, {"$set": {"status": body.status}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="User not found")
    return {"user_id": user_id, "status": body.status}


@api_router.get("/admin/tips")
async def list_tips(_: dict = Depends(admin_user)):
    return await db.tips.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api_router.post("/admin/tips")
async def create_tip(tip: TipDoc, _: dict = Depends(admin_user)):
    doc = tip.model_dump()
    await db.tips.insert_one(dict(doc))
    return doc


@api_router.patch("/admin/tips/{tip_id}")
async def update_tip(tip_id: str, tip: TipDoc, _: dict = Depends(admin_user)):
    payload = tip.model_dump()
    payload.pop("tip_id", None)
    payload.pop("created_at", None)
    r = await db.tips.update_one({"tip_id": tip_id}, {"$set": payload})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Tip not found")
    return await db.tips.find_one({"tip_id": tip_id}, {"_id": 0})


@api_router.delete("/admin/tips/{tip_id}")
async def delete_tip(tip_id: str, _: dict = Depends(admin_user)):
    r = await db.tips.delete_one({"tip_id": tip_id})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="Tip not found")
    return {"deleted": tip_id}


@api_router.get("/")
async def root():
    return {"service": "GreenTrack.ai API", "status": "ok"}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def seed():
    if await db.tips.count_documents({}) == 0:
        for t in FALLBACK_TIPS:
            await db.tips.insert_one(TipDoc(**t, source="admin").model_dump())
    await db.users.create_index("email", unique=True)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
