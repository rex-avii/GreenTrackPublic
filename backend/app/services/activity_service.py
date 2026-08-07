from ..core.database import db
from ..models.schemas import Activity


async def log(user: dict, action: str, detail: str = ""):
    await db.activities.insert_one(
        Activity(user_id=user["user_id"], email=user["email"], action=action, detail=detail).to_mongo()
    )


async def for_user(user_id: str, limit: int = 100):
    return await db.activities.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(limit)


async def feed(limit: int = 200):
    return await db.activities.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
