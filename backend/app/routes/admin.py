from fastapi import APIRouter, Depends, HTTPException, Query

from ..core.database import db
from ..middleware.auth import admin_user
from ..models.schemas import Tip, UserStatusUpdate
from ..services import activity_service, admin_service

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user)])


@router.get("/stats")
async def stats():
    return await admin_service.platform_stats()


@router.get("/users")
async def users(q: str = Query(""), status: str = Query("all")):
    return await admin_service.users_overview(q, status)


@router.get("/users/{user_id}")
async def user_detail(user_id: str):
    data = await admin_service.user_detail(user_id)
    if not data:
        raise HTTPException(status_code=404, detail="User not found")
    return data


@router.patch("/users/{user_id}")
async def update_status(user_id: str, body: UserStatusUpdate, admin: dict = Depends(admin_user)):
    if body.status not in ("active", "suspended"):
        raise HTTPException(status_code=400, detail="Invalid status")
    r = await db.users.update_one({"user_id": user_id}, {"$set": {"status": body.status}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="User not found")
    await activity_service.log(admin, "admin_user_status", f"{user_id} -> {body.status}")
    return {"user_id": user_id, "status": body.status}


@router.get("/activity")
async def activity_feed(limit: int = Query(200, le=1000)):
    return await activity_service.feed(limit)


@router.get("/tips")
async def list_tips():
    return await db.tips.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)


@router.post("/tips")
async def create_tip(tip: Tip, admin: dict = Depends(admin_user)):
    doc = tip.to_mongo()
    await db.tips.insert_one(dict(doc))
    await activity_service.log(admin, "admin_tip_created", tip.title)
    return doc


@router.patch("/tips/{tip_id}")
async def update_tip(tip_id: str, tip: Tip, admin: dict = Depends(admin_user)):
    payload = tip.to_mongo()
    payload.pop("tip_id", None)
    payload.pop("created_at", None)
    r = await db.tips.update_one({"tip_id": tip_id}, {"$set": payload})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Tip not found")
    await activity_service.log(admin, "admin_tip_updated", tip.title)
    return await db.tips.find_one({"tip_id": tip_id}, {"_id": 0})


@router.delete("/tips/{tip_id}")
async def delete_tip(tip_id: str, admin: dict = Depends(admin_user)):
    r = await db.tips.delete_one({"tip_id": tip_id})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="Tip not found")
    await activity_service.log(admin, "admin_tip_deleted", tip_id)
    return {"deleted": tip_id}
