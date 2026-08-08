const { Entry, Tip, Action, Recommendation, iso } = require("../models");
const { asyncHandler, HttpError } = require("../middleware/error");
const aiService = require("../services/aiService");
const activityService = require("../services/activityService");

const NO_ID = "-_id";

const generate = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ user_id: req.user.user_id }).select(NO_ID).sort({ created_at: -1 }).lean();
  if (!entry) throw new HttpError(400, "Calculate your footprint first");

  let tips;
  let ai_powered = true;
  try {
    tips = await aiService.generateTips(entry);
  } catch (e) {
    console.error("[recs] AI tips failed:", e.message);
    ai_powered = false;
    tips = aiService.fallbackTips();
  }

  const curated = await Tip.find({ active: true }).select(NO_ID).sort({ created_at: -1 }).limit(20).lean();
  await Recommendation.deleteMany({ user_id: req.user.user_id });
  await Recommendation.create({
    user_id: req.user.user_id,
    entry_id: entry.entry_id,
    tips,
    ai_powered,
    created_at: iso(),
  });
  await activityService.log(req.user, "plan_generated", `${tips.length} tips, ai=${ai_powered}`);
  res.json({ tips, curated, ai_powered });
});

const list = asyncHandler(async (req, res) => {
  const rec = await Recommendation.findOne({ user_id: req.user.user_id }).select(NO_ID).lean();
  const curated = await Tip.find({ active: true }).select(NO_ID).sort({ created_at: -1 }).limit(20).lean();
  const actions = await Action.find({ user_id: req.user.user_id }).select(NO_ID).lean();
  res.json({
    tips: rec ? rec.tips : [],
    ai_powered: rec ? rec.ai_powered : false,
    curated,
    actions,
  });
});

const toggleAction = asyncHandler(async (req, res) => {
  const { title, co2_saving_kg = 0, money_saving = 0, done = true } = req.body;
  if (!title) throw new HttpError(400, "title is required");

  if (done) {
    await Action.updateOne(
      { user_id: req.user.user_id, title },
      { $set: { co2_saving_kg: Number(co2_saving_kg) || 0, money_saving: Number(money_saving) || 0, done: true, updated_at: iso() } },
      { upsert: true }
    );
  } else {
    await Action.deleteMany({ user_id: req.user.user_id, title });
  }
  await activityService.log(req.user, done ? "action_adopted" : "action_dropped", title);
  const actions = await Action.find({ user_id: req.user.user_id }).select(NO_ID).lean();
  res.json({ actions });
});

module.exports = { generate, list, toggleAction };
