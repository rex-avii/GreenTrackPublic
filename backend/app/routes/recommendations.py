import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from ..core.database import db
from ..middleware.auth import current_user
from ..models.schemas import ActionToggle
from ..services import activity_service, ai_service

logger = logging.getLogger("greentrack.recs")
router = APIRouter(tags=["recommendations"])


@router.post("/recommendations/generate")
async def generate(user: dict = Depends(current_user)):
    entry = await db.entries.find_one({"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])
    if not entry:
        raise HTTPException(status_code=400, detail="Calculate your footprint first")

    ai_powered = True
    try:
        tips = await ai_service.generate_tips(entry, user)
    except Exception as e:
        logger.error(f"AI tips failed: {e}")
        ai_powered = False
        tips = ai_service.fallback_tips()

    curated = await db.tips.find({"active": True}, {"_id": 0}).sort("created_at", -1).to_list(20)
    await db.recommendations.delete_many({"user_id": user["user_id"]})
    await db.recommendations.insert_one({
        "user_id": user["user_id"],
        "entry_id": entry["entry_id"],
        "tips": tips,
        "ai_powered": ai_powered,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await activity_service.log(user, "plan_generated", f"{len(tips)} tips, ai={ai_powered}")
    return {"tips": tips, "curated": curated, "ai_powered": ai_powered}


@router.get("/recommendations")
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


@router.post("/actions/toggle")
async def toggle(a: ActionToggle, user: dict = Depends(current_user)):
    if a.done:
        await db.actions.update_one(
            {"user_id": user["user_id"], "title": a.title},
            {"$set": {
                "user_id": user["user_id"], "title": a.title, "co2_saving_kg": a.co2_saving_kg,
                "money_saving": a.money_saving, "done": True,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }},
            upsert=True,
        )
    else:
        await db.actions.delete_many({"user_id": user["user_id"], "title": a.title})
    await activity_service.log(user, "action_adopted" if a.done else "action_dropped", a.title)
    actions = await db.actions.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    return {"actions": actions}
