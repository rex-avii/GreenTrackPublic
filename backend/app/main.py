import logging

from fastapi import APIRouter, FastAPI
from starlette.middleware.cors import CORSMiddleware

from .core.config import settings
from .core.database import close, db, init_indexes
from .models.schemas import Tip
from .routes import admin, auth, footprint, recommendations
from .services.ai_service import FALLBACK_TIPS

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("greentrack")


def create_app() -> FastAPI:
    app = FastAPI(title="GreenTrack.ai API")
    api = APIRouter(prefix="/api")

    @api.get("/")
    async def root():
        return {"service": "GreenTrack.ai API", "status": "ok"}

    api.include_router(auth.router)
    api.include_router(footprint.router)
    api.include_router(recommendations.router)
    api.include_router(admin.router)
    app.include_router(api)

    app.add_middleware(
        CORSMiddleware,
        allow_credentials=True,
        allow_origins=settings.CORS_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.on_event("startup")
    async def startup():
        await init_indexes()
        if await db.tips.count_documents({}) == 0:
            for t in FALLBACK_TIPS:
                await db.tips.insert_one(Tip(**t, source="admin").to_mongo())
        logger.info("GreenTrack.ai API ready")

    @app.on_event("shutdown")
    async def shutdown():
        await close()

    return app
