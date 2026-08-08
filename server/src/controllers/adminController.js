const { User, Tip, Entry, Recommendation, iso } = require("../models");
const { asyncHandler, HttpError } = require("../middleware/error");
const adminService = require("../services/adminService");
const activityService = require("../services/activityService");
const aiService = require("../services/aiService");
const { compute, normalizeInput } = require("../services/footprintService");

const NO_ID = "-_id";

/* ---------- overview ---------- */
const stats = asyncHandler(async (_req, res) => res.json(await adminService.platformStats()));

const users = asyncHandler(async (req, res) =>
  res.json(await adminService.usersOverview(req.query.q || "", req.query.status || "all", req.query.role || "all"))
);

const userDetail = asyncHandler(async (req, res) => {
  const data = await adminService.userDetail(req.params.userId);
  if (!data) throw new HttpError(404, "User not found");
  res.json(data);
});

/* ---------- user administration ---------- */
const updateUserStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!["active", "suspended"].includes(status)) throw new HttpError(400, "Invalid status");
  const r = await User.updateOne({ user_id: req.params.userId }, { $set: { status } });
  if (!r.matchedCount) throw new HttpError(404, "User not found");
  await activityService.log(req.user, "admin_user_status", `${req.params.userId} -> ${status}`);
  res.json({ user_id: req.params.userId, status });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!["user", "admin"].includes(role)) throw new HttpError(400, "Invalid role");
  if (req.params.userId === req.user.user_id) throw new HttpError(400, "You cannot change your own role");
  const r = await User.updateOne({ user_id: req.params.userId }, { $set: { role } });
  if (!r.matchedCount) throw new HttpError(404, "User not found");
  await activityService.log(req.user, "admin_user_role", `${req.params.userId} -> ${role}`);
  res.json({ user_id: req.params.userId, role });
});

const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.userId === req.user.user_id) throw new HttpError(400, "You cannot delete your own account");
  const removed = await adminService.purgeUser(req.params.userId);
  if (!removed) throw new HttpError(404, "User not found");
  await activityService.log(req.user, "admin_user_deleted", removed.email);
  res.json({ deleted: req.params.userId, email: removed.email });
});

const resetUserData = asyncHandler(async (req, res) => {
  const user = await User.findOne({ user_id: req.params.userId }).lean();
  if (!user) throw new HttpError(404, "User not found");
  const result = await adminService.resetUserData(req.params.userId);
  await activityService.log(req.user, "admin_user_data_reset", `${user.email} (${result.entries_deleted} entries)`);
  res.json(result);
});

/* ---------- entry administration ---------- */
const updateEntry = asyncHandler(async (req, res) => {
  const existing = await Entry.findOne({ entry_id: req.params.entryId }).select(NO_ID).lean();
  if (!existing) throw new HttpError(404, "Entry not found");
  const inputs = normalizeInput({ ...existing.inputs, ...req.body });
  const breakdown = compute(inputs);
  await Entry.updateOne(
    { entry_id: req.params.entryId },
    { $set: { inputs, breakdown, total_kg: breakdown.total, mode: inputs.mode } }
  );
  await activityService.log(req.user, "admin_entry_updated", `${req.params.entryId} -> ${breakdown.total} kg`);
  res.json(await Entry.findOne({ entry_id: req.params.entryId }).select(NO_ID).lean());
});

const deleteEntry = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ entry_id: req.params.entryId }).lean();
  if (!entry) throw new HttpError(404, "Entry not found");
  await Entry.deleteOne({ entry_id: req.params.entryId });
  await activityService.log(req.user, "admin_entry_deleted", `${req.params.entryId} (${entry.total_kg} kg)`);
  res.json({ deleted: req.params.entryId });
});

/* ---------- generate a plan on a user's behalf ---------- */
const generatePlanFor = asyncHandler(async (req, res) => {
  const user = await User.findOne({ user_id: req.params.userId }).select(NO_ID).lean();
  if (!user) throw new HttpError(404, "User not found");
  const entry = await Entry.findOne({ user_id: user.user_id }).select(NO_ID).sort({ created_at: -1 }).lean();
  if (!entry) throw new HttpError(400, "This user has no footprint entry yet");

  let tips;
  let ai_powered = true;
  try {
    tips = await aiService.generateTips(entry);
  } catch (e) {
    console.error("[admin] AI tips failed:", e.message);
    ai_powered = false;
    tips = aiService.fallbackTips();
  }

  await Recommendation.deleteMany({ user_id: user.user_id });
  await Recommendation.create({ user_id: user.user_id, entry_id: entry.entry_id, tips, ai_powered, created_at: iso() });
  await activityService.log(req.user, "admin_plan_generated", `${user.email} (ai=${ai_powered})`);
  res.json({ tips, ai_powered });
});

/* ---------- activity ---------- */
const activity = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || "300", 10) || 300, 2000);
  res.json(await adminService.activityFeed({ q: req.query.q || "", action: req.query.action || "all", limit }));
});

const activityActions = asyncHandler(async (_req, res) => res.json(await adminService.activityActions()));

/* ---------- export ---------- */
const exportCsv = asyncHandler(async (req, res) => {
  const csv = await adminService.exportCsv(req.params.kind);
  if (csv === null) throw new HttpError(400, "Unknown export type");
  await activityService.log(req.user, "admin_export", req.params.kind);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="greentrack-${req.params.kind}.csv"`);
  res.send(csv);
});

/* ---------- tips ---------- */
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

module.exports = {
  stats, users, userDetail,
  updateUserStatus, updateUserRole, deleteUser, resetUserData,
  updateEntry, deleteEntry, generatePlanFor,
  activity, activityActions, exportCsv,
  listTips, createTip, updateTip, deleteTip,
};
