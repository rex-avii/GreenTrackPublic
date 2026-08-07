import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


class Settings:
    MONGO_URL = os.environ["MONGO_URL"]
    DB_NAME = os.environ["DB_NAME"]
    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "*").split(",")

    JWT_SECRET = os.environ["JWT_SECRET"]
    JWT_ALGORITHM = "HS256"
    TOKEN_DAYS = 14

    OTP_TTL_MINUTES = 10
    OTP_MAX_ATTEMPTS = 5

    ADMIN_EMAILS = [e.strip().lower() for e in os.environ["ADMIN_EMAILS"].split(",") if e.strip()]
    LOGO_URL = os.environ["LOGO_URL"]

    RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
    SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")

    SMTP_HOST = os.environ.get("SMTP_HOST", "")
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587") or 587)
    SMTP_USERNAME = os.environ.get("SMTP_USERNAME", "")
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL = os.environ.get("SMTP_FROM_EMAIL", "")
    SMTP_FROM_NAME = os.environ.get("SMTP_FROM_NAME", "GreenTrack.ai")
    SMTP_START_TLS = os.environ.get("SMTP_START_TLS", "true").lower() == "true"
    SMTP_USE_TLS = os.environ.get("SMTP_USE_TLS", "false").lower() == "true"

    EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
    AI_MODEL = "claude-sonnet-4-6"


settings = Settings()
