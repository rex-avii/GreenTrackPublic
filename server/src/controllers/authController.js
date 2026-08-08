const crypto = require("crypto");
const env = require("../config/env");
const { User, Otp, iso } = require("../models");
const { createToken } = require("../middleware/auth");
const { asyncHandler, HttpError } = require("../middleware/error");
const emailService = require("../services/emailService");
const activityService = require("../services/activityService");

const NO_ID = "-_id";

const requestOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email.includes("@")) throw new HttpError(400, "A valid email is required");
  const name = String(req.body.name || "").trim();

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  await Otp.deleteMany({ email });
  await Otp.create({
    email,
    code,
    name,
    expires_at: new Date(Date.now() + env.OTP_TTL_MINUTES * 60000).toISOString(),
  });

  const result = await emailService.sendOtp(email, code, name);
  console.log(`[auth] OTP for ${email}: ${code} (provider=${result.provider})`);

  const existing = await User.findOne({ email }).select(NO_ID).lean();
  if (existing) await activityService.log(existing, "otp_requested", `via ${result.provider || "none"}`);

  const payload = {
    message: result.delivered ? "OTP sent" : "OTP generated (email delivery unavailable)",
    delivered: result.delivered,
    provider: result.provider,
  };
  if (!result.delivered) payload.dev_code = code;
  res.json(payload);
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const code = String(req.body.code || "").trim();

  const rec = await Otp.findOne({ email });
  if (!rec) throw new HttpError(400, "No OTP requested for this email");
  if (new Date(rec.expires_at) < new Date()) {
    await Otp.deleteMany({ email });
    throw new HttpError(400, "OTP expired, please request a new one");
  }
  if (rec.attempts >= env.OTP_MAX_ATTEMPTS) {
    await Otp.deleteMany({ email });
    throw new HttpError(429, "Too many attempts, request a new code");
  }
  if (rec.code !== code) {
    await Otp.updateOne({ _id: rec._id }, { $inc: { attempts: 1 } });
    throw new HttpError(400, "Incorrect code");
  }
  await Otp.deleteMany({ email });

  let user = await User.findOne({ email }).select(NO_ID).lean();
  if (!user) {
    const role = env.ADMIN_EMAILS.includes(email) ? "admin" : "user";
    const created = await User.create({
      email,
      name: rec.name || email.split("@")[0],
      role,
      last_login: iso(),
    });
    user = created.toJSON();
    await activityService.log(user, "signed_up", `role=${role}`);
  } else {
    const stamp = iso();
    await User.updateOne({ email }, { $set: { last_login: stamp } });
    user.last_login = stamp;
  }

  await activityService.log(user, "logged_in", "OTP verified");
  res.json({ token: createToken(user), user });
});

const me = (req, res) => res.json(req.user);

module.exports = { requestOtp, verifyOtp, me };
