const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { User } = require("../models");

const NO_FIELDS = "-_id";

function createToken(user) {
  return jwt.sign(
    { sub: user.user_id, email: user.email, role: user.role },
    env.JWT_SECRET,
    { expiresIn: `${env.TOKEN_DAYS}d` }
  );
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return res.status(401).json({ detail: "Not authenticated" });
  let payload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_SECRET);
  } catch {
    return res.status(401).json({ detail: "Invalid or expired token" });
  }
  const user = await User.findOne({ user_id: payload.sub }).select(NO_FIELDS).lean();
  if (!user) return res.status(401).json({ detail: "User not found" });
  if (user.status === "suspended") return res.status(403).json({ detail: "Account suspended" });
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ detail: "Admin access required" });
  next();
}

module.exports = { createToken, requireAuth, requireAdmin };
