from fastapi import APIRouter, Depends

from ..core.database import db
from ..middleware.auth import current_user
from ..models.schemas import Entry, FootprintInput
from ..services import activity_service
from ..services.footprint_service import compute

router = APIRouter(prefix="/footprint", tags=["footprint"])

GLOBAL_AVG_MONTHLY_KG = 400.0


@router.post("/calculate")
async def calculate(inp: FootprintInput, user: dict = Depends(current_user)):
    breakdown = compute(inp)
    entry = Entry(
        user_id=user["user_id"],
        mode=inp.mode,
        inputs=inp.model_dump(),
        breakdown=breakdown,
        total_kg=breakdown["total"],
    )
    await db.entries.insert_one(entry.to_mongo())
    await activity_service.log(user, "footprint_calculated", f"{breakdown['total']} kg ({inp.mode})")
    return entry.model_dump()


@router.get("/entries")
async def entries(user: dict = Depends(current_user)):
    return await db.entries.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.get("/summary")
async def summary(user: dict = Depends(current_user)):
    docs = await db.entries.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    actions = await db.actions.find({"user_id": user["user_id"], "done": True}, {"_id": 0}).to_list(500)
    latest = docs[0] if docs else None
    prev = docs[1] if len(docs) > 1 else None
    change = None
    if latest and prev and prev["total_kg"]:
        change = round((latest["total_kg"] - prev["total_kg"]) / prev["total_kg"] * 100, 1)
    return {
        "latest": latest,
        "entries_count": len(docs),
        "change_pct": change,
        "global_avg_monthly_kg": GLOBAL_AVG_MONTHLY_KG,
        "trees_equivalent": round(latest["total_kg"] / 21.0, 1) if latest else 0,
        "money_saved": round(sum(a.get("money_saving", 0) for a in actions), 2),
        "co2_saved": round(sum(a.get("co2_saving_kg", 0) for a in actions), 2),
        "actions_done": len(actions),
        "history": [{"date": d["created_at"][:10], "total": d["total_kg"], **d["breakdown"]} for d in reversed(docs)],
    }
