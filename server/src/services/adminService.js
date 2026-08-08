const { User, Entry, Action, Tip, Recommendation, Activity } = require("../models");

const NO_ID = "-_id";
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

async function platformStats() {
  const [users, entries, actions] = await Promise.all([
    User.find({}).select(NO_ID).lean(),
    Entry.find({}).select(NO_ID).lean(),
    Action.find({ done: true }).select(NO_ID).lean(),
  ]);

  const keys = ["home", "travel", "food", "waste", "water", "goods"];
  const totals = Object.fromEntries(keys.map((k) => [k, 0]));
  entries.forEach((e) => keys.forEach((k) => (totals[k] += e.breakdown?.[k] || 0)));
  const n = Math.max(entries.length, 1);

  const byMonth = {};
  entries.forEach((e) => {
    const m = e.created_at.slice(0, 7);
    byMonth[m] = byMonth[m] || { month: m, total: 0, count: 0 };
    byMonth[m].total += e.total_kg;
    byMonth[m].count += 1;
  });

  const signups = {};
  users.forEach((u) => {
    const m = (u.created_at || "").slice(0, 7);
    if (m) signups[m] = (signups[m] || 0) + 1;
  });

  return {
    total_users: users.length,
    active_users: users.filter((u) => u.status === "active").length,
    total_entries: entries.length,
    avg_footprint: entries.length ? r1(entries.reduce((a, e) => a + e.total_kg, 0) / n) : 0,
    co2_saved: r1(actions.reduce((a, c) => a + (c.co2_saving_kg || 0), 0)),
    money_saved: r2(actions.reduce((a, c) => a + (c.money_saving || 0), 0)),
    actions_completed: actions.length,
    category_totals: keys.map((k) => ({ name: k[0].toUpperCase() + k.slice(1), value: r1(totals[k] / n) })),
    trend: Object.values(byMonth)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((v) => ({ month: v.month, avg: r1(v.total / v.count), entries: v.count })),
    signups: Object.keys(signups).sort().map((m) => ({ month: m, users: signups[m] })),
  };
}

async function usersOverview(q = "", status = "all") {
  const query = {};
  if (status === "active" || status === "suspended") query.status = status;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ email: rx }, { name: rx }];
  }

  const users = await User.find(query).select(NO_ID).sort({ created_at: -1 }).lean();
  const ids = users.map((u) => u.user_id);

  const entryRows = await Entry.aggregate([
    { $match: { user_id: { $in: ids } } },
    { $sort: { created_at: -1 } },
    { $group: { _id: "$user_id", count: { $sum: 1 }, latest: { $first: "$total_kg" }, last_at: { $first: "$created_at" } } },
  ]);
  const actionRows = await Action.aggregate([
    { $match: { user_id: { $in: ids }, done: true } },
    { $group: { _id: "$user_id", actions: { $sum: 1 }, money: { $sum: "$money_saving" }, co2: { $sum: "$co2_saving_kg" } } },
  ]);

  const emap = Object.fromEntries(entryRows.map((r) => [r._id, r]));
  const amap = Object.fromEntries(actionRows.map((r) => [r._id, r]));

  return users.map((u) => {
    const e = emap[u.user_id] || {};
    const a = amap[u.user_id] || {};
    return {
      ...u,
      entries_count: e.count || 0,
      latest_footprint: e.latest ?? null,
      last_entry_at: e.last_at || null,
      actions_done: a.actions || 0,
      money_saved: r2(a.money || 0),
      co2_saved: r1(a.co2 || 0),
    };
  });
}

async function userDetail(user_id) {
  const user = await User.findOne({ user_id }).select(NO_ID).lean();
  if (!user) return null;

  const [entries, actions, rec, activities] = await Promise.all([
    Entry.find({ user_id }).select(NO_ID).sort({ created_at: -1 }).lean(),
    Action.find({ user_id }).select(NO_ID).lean(),
    Recommendation.findOne({ user_id }).select(NO_ID).lean(),
    Activity.find({ user_id }).select(NO_ID).sort({ created_at: -1 }).limit(200).lean(),
  ]);

  const done = actions.filter((a) => a.done);
  return {
    user,
    entries,
    actions,
    recommendations: rec ? rec.tips : [],
    ai_powered: rec ? rec.ai_powered : false,
    activities,
    stats: {
      entries_count: entries.length,
      latest_footprint: entries.length ? entries[0].total_kg : null,
      first_footprint: entries.length ? entries[entries.length - 1].total_kg : null,
      money_saved: r2(done.reduce((a, c) => a + (c.money_saving || 0), 0)),
      co2_saved: r1(done.reduce((a, c) => a + (c.co2_saving_kg || 0), 0)),
      actions_done: done.length,
    },
    history: [...entries].reverse().map((e) => ({ date: e.created_at.slice(0, 10), total: e.total_kg, ...e.breakdown })),
  };
}

module.exports = { platformStats, usersOverview, userDetail };
