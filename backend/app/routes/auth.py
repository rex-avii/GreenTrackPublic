import logging
import secrets
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, HTTPException

from ..core.config import settings
from ..core.database import db
from ..core.security import create_token, now_iso
from ..middleware.auth import current_user
from ..models.schemas import OtpRequest, OtpVerify, User
from ..services import activity_service, email_service

logger = logging.getLogger("greentrack.auth")
router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/request-otp")
async def request_otp(req: OtpRequest):
    email = req.email.lower()
    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.otps.delete_many({"email": email})
    await db.otps.insert_one({
        "email": email,
        "code": code,
        "name": req.name or "",
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_TTL_MINUTES)).isoformat(),
        "attempts": 0,
    })

    result = await email_service.send_otp(email, code, req.name or "")
    logger.info(f"OTP for {email}: {code} (provider={result['provider']})")

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        await activity_service.log(existing, "otp_requested", f"via {result['provider'] or 'none'}")

    resp = {
        "message": "OTP sent" if result["delivered"] else "OTP generated (email delivery unavailable)",
        "delivered": result["delivered"],
        "provider": result["provider"],
    }
    if not result["delivered"]:
        resp["dev_code"] = code
    return resp


@router.post("/verify-otp")
async def verify_otp(req: OtpVerify):
    email = req.email.lower()
    rec = await db.otps.find_one({"email": email}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=400, detail="No OTP requested for this email")
    if datetime.fromisoformat(rec["expires_at"]) < datetime.now(timezone.utc):
        await db.otps.delete_many({"email": email})
        raise HTTPException(status_code=400, detail="OTP expired, please request a new one")
    if rec.get("attempts", 0) >= settings.OTP_MAX_ATTEMPTS:
        await db.otps.delete_many({"email": email})
        raise HTTPException(status_code=429, detail="Too many attempts, request a new code")
    if rec["code"] != req.code.strip():
        await db.otps.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="Incorrect code")
    await db.otps.delete_many({"email": email})

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        role = "admin" if email in settings.ADMIN_EMAILS else "user"
        doc = User(email=email, name=rec.get("name") or email.split("@")[0], role=role, last_login=now_iso())
        await db.users.insert_one(doc.to_mongo())
        user = await db.users.find_one({"email": email}, {"_id": 0})
        await activity_service.log(user, "signed_up", f"role={role}")
    else:
        stamp = now_iso()
        await db.users.update_one({"email": email}, {"$set": {"last_login": stamp}})
        user["last_login"] = stamp

    await activity_service.log(user, "logged_in", "OTP verified")
    return {"token": create_token(user), "user": user}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return user
