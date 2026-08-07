from motor.motor_asyncio import AsyncIOMotorClient
from .config import settings

client = AsyncIOMotorClient(settings.MONGO_URL)
db = client[settings.DB_NAME]


async def init_indexes():
    await db.users.create_index("email", unique=True)
    await db.otps.create_index("email")
    await db.entries.create_index([("user_id", 1), ("created_at", -1)])
    await db.activities.create_index([("user_id", 1), ("created_at", -1)])
    await db.activities.create_index([("created_at", -1)])


async def close():
    client.close()
