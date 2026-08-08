const { Entry, Action } = require("../models");
const { asyncHandler } = require("../middleware/error");
const { compute, normalizeInput, GLOBAL_AVG_MONTHLY_KG } = require("../services/footprintService");
const activityService = require("../services/activityService");

const NO_ID = "-_id";

const calculate = asyncHandler(async (req, res) => {
  const inputs = normalizeInput(req.body);
  const breakdown = compute(inputs);
  const doc = await Entry.create({
    user_id: req.user.user_id,
    mode: inputs.mode,
    inputs,
    breakdown,
    total_kg: breakdown.total,
  });
  await activityService.log(req.user, "footprint_calculated", `${breakdown.total} kg (${inputs.mode})`);
  res.json(doc.toJSON());
});

const listEntries = asyncHandler(async (req, res) => {
  const docs = await Entry.find({ user_id: req.user.user_id }).select(NO_ID).sort({ created_at: -1 }).lean();
  res.json(docs);
});

const summary = asyncHandler(async (req, res) => {
  const docs = await Entry.find({ user_id: req.user.user_id }).select(NO_ID).sort({ created_at: -1 }).lean();
  const actions = await Action.find({ user_id: req.user.user_id, done: true }).select(NO_ID).lean();

  const latest = docs[0] || null;
  const prev = docs[1] || null;
  let change_pct = null;
  if (latest && prev && prev.total_kg) {
    change_pct = Math.round(((latest.total_kg - prev.total_kg) / prev.total_kg) * 1000) / 10;
  }
  const sum = (k) => Math.round(actions.reduce((a, c) => a + (c[k] || 0), 0) * 100) / 100;

  res.json({
    latest,
    entries_count: docs.length,
    change_pct,
    global_avg_monthly_kg: GLOBAL_AVG_MONTHLY_KG,
    trees_equivalent: latest ? Math.round((latest.total_kg / 21) * 10) / 10 : 0,
    money_saved: sum("money_saving"),
    co2_saved: sum("co2_saving_kg"),
    actions_done: actions.length,
    history: [...docs].reverse().map((d) => ({ date: d.created_at.slice(0, 10), total: d.total_kg, ...d.breakdown })),
  });
});

module.exports = { calculate, listEntries, summary };
