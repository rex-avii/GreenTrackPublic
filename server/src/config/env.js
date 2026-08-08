const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const bool = (v, d = false) => (v === undefined ? d : String(v).toLowerCase() === "true");

const env = {
  PORT: parseInt(process.env.PORT || "8002", 10),
  MONGO_URL: process.env.MONGO_URL,
  DB_NAME: process.env.DB_NAME,
  CORS_ORIGINS: (process.env.CORS_ORIGINS || "*").split(","),

  JWT_SECRET: process.env.JWT_SECRET,
  TOKEN_DAYS: 14,
  OTP_TTL_MINUTES: 10,
  OTP_MAX_ATTEMPTS: 5,

  ADMIN_EMAILS: (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  LOGO_URL: process.env.LOGO_URL,

  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "587", 10),
  SMTP_USERNAME: process.env.SMTP_USERNAME || "",
  SMTP_PASSWORD: process.env.SMTP_PASSWORD || "",
  SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL || "",
  SMTP_FROM_NAME: process.env.SMTP_FROM_NAME || "GreenTrack.ai",
  SMTP_SECURE: bool(process.env.SMTP_USE_TLS, false),

  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  SENDER_EMAIL: process.env.SENDER_EMAIL || "onboarding@resend.dev",

  EMERGENT_LLM_KEY: process.env.EMERGENT_LLM_KEY,
  INTEGRATION_PROXY_URL: process.env.INTEGRATION_PROXY_URL || "https://integrations.emergentagent.com",
  APP_URL: process.env.APP_URL || "",
  AI_MODEL: "claude-sonnet-4-6",
};

["MONGO_URL", "DB_NAME", "JWT_SECRET"].forEach((k) => {
  if (!env[k]) throw new Error(`Missing required env var: ${k}`);
});

module.exports = env;
