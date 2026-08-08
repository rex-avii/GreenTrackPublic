const { User, Tip } = require("../models");
const { asyncHandler, HttpError } = require("../middleware/error");
const adminService = require("../services/adminService");
const activityService = require("../services/activityService");

const NO_ID = "-_id";

const stats = asyncHandler(async (_req, res) => res.json(await adminService.platformStats()));

const users = asyncHandler(async (req, res) =>
  res.json(await adminService.usersOverview(req.query.q || "", req.query.status || "all"))
);

const userDetail = asyncHandler(async (req, res) => {
  const data = await adminService.userDetail(req.params.userId);
  if (!data) throw new HttpError(404, "User not found");
  res.json(data);
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!["active", "suspended"].includes(status)) throw new HttpError(400, "Invalid status");
  const r = await User.updateOne({ user_id: req.params.userId }, { $set: { status } });
  if (!r.matchedCount) throw new HttpError(404, "User not found");
  await activityService.log(req.user, "admin_user_status", `${req.params.userId} -> ${status}`);
  res.json({ user_id: req.params.userId, status });
});

const activity = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || "200", 10) || 200, 1000);
  res.json(await activityService.feed(limit));
});

const listTips = asyncHandler(async (_req, res) =>
  res.json(await Tip.find({}).select(NO_ID).sort({ created_at: -1 }).lean())
);

const tipPayload = (b) => ({
  title: String(b.title || "").trim(),
  description: String(b.description || "").trim(),
  category: b.category || "General",
  co2_saving_kg: Number(b.co2_saving_kg) || 0,
  money_saving: Number(b.money_saving) || 0,
  effort: b.effort || "medium",
  active: b.active === undefined ? true : Boolean(b.active),
});

const createTip = asyncHandler(async (req, res) => {
  const p = tipPayload(req.body);
  if (!p.title || !p.description) throw new HttpError(400, "Title and description are required");
  const doc = await Tip.create({ ...p, source: "admin" });
  await activityService.log(req.user, "admin_tip_created", p.title);
  res.json(doc.toJSON());
});

const updateTip = asyncHandler(async (req, res) => {
  const p = tipPayload(req.body);
  if (!p.title || !p.description) throw new HttpError(400, "Title and description are required");
  const r = await Tip.updateOne({ tip_id: req.params.tipId }, { $set: p });
  if (!r.matchedCount) throw new HttpError(404, "Tip not found");
  await activityService.log(req.user, "admin_tip_updated", p.title);
  res.json(await Tip.findOne({ tip_id: req.params.tipId }).select(NO_ID).lean());
});

const deleteTip = asyncHandler(async (req, res) => {
  const r = await Tip.deleteOne({ tip_id: req.params.tipId });
  if (!r.deletedCount) throw new HttpError(404, "Tip not found");
  await activityService.log(req.user, "admin_tip_deleted", req.params.tipId);
  res.json({ deleted: req.params.tipId });
});

module.exports = { stats, users, userDetail, updateUserStatus, activity, listTips, createTip, updateTip, deleteTip };
