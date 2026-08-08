const { Activity } = require("../models");

const log = (user, action, detail = "") =>
  Activity.create({ user_id: user.user_id, email: user.email, action, detail });

const forUser = (user_id, limit = 200) =>
  Activity.find({ user_id }).select("-_id").sort({ created_at: -1 }).limit(limit).lean();

const feed = (limit = 200) =>
  Activity.find({}).select("-_id").sort({ created_at: -1 }).limit(limit).lean();

module.exports = { log, forUser, feed };
