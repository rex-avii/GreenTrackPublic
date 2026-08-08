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
    suspended_users: users.filter((u) => u.status === "suspended").length,
    admin_users: users.filter((u) => u.role === "admin").length,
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

async function usersOverview(q = "", status = "all", role = "all") {
  const query = {};
  if (status === "active" || status === "suspended") query.status = status;
  if (role === "admin" || role === "user") query.role = role;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ email: rx }, { name: rx }];
  }

  const users = await User.find(query).select(NO_ID).sort({ created_at: -1 }).lean();
  const ids = users.map((u) => u.user_id);

  const [entryRows, actionRows, activityRows] = await Promise.all([
    Entry.aggregate([
      { $match: { user_id: { $in: ids } } },
      { $sort: { created_at: -1 } },
      { $group: { _id: "$user_id", count: { $sum: 1 }, latest: { $first: "$total_kg" }, last_at: { $first: "$created_at" } } },
    ]),
    Action.aggregate([
      { $match: { user_id: { $in: ids }, done: true } },
      { $group: { _id: "$user_id", actions: { $sum: 1 }, money: { $sum: "$money_saving" }, co2: { $sum: "$co2_saving_kg" } } },
    ]),
    Activity.aggregate([
      { $match: { user_id: { $in: ids } } },
      { $sort: { created_at: -1 } },
      { $group: { _id: "$user_id", events: { $sum: 1 }, last_seen: { $first: "$created_at" } } },
    ]),
  ]);

  const emap = Object.fromEntries(entryRows.map((r) => [r._id, r]));
  const amap = Object.fromEntries(actionRows.map((r) => [r._id, r]));
  const vmap = Object.fromEntries(activityRows.map((r) => [r._id, r]));

  return users.map((u) => {
    const e = emap[u.user_id] || {};
    const a = amap[u.user_id] || {};
    const v = vmap[u.user_id] || {};
    return {
      ...u,
      entries_count: e.count || 0,
      latest_footprint: e.latest ?? null,
      last_entry_at: e.last_at || null,
      actions_done: a.actions || 0,
      money_saved: r2(a.money || 0),
      co2_saved: r1(a.co2 || 0),
      events_count: v.events || 0,
      last_seen: v.last_seen || u.last_login || null,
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
    Activity.find({ user_id }).select(NO_ID).sort({ created_at: -1 }).limit(500).lean(),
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
      events_count: activities.length,
    },
    history: [...entries].reverse().map((e) => ({ date: e.created_at.slice(0, 10), total: e.total_kg, ...e.breakdown })),
  };
}

// Removes the account and every record that belongs to it.
async function purgeUser(user_id) {
  const user = await User.findOne({ user_id }).lean();
  if (!user) return null;
  await Promise.all([
    Entry.deleteMany({ user_id }),
    Action.deleteMany({ user_id }),
    Recommendation.deleteMany({ user_id }),
    Activity.deleteMany({ user_id }),
    User.deleteOne({ user_id }),
  ]);
  return user;
}

// Wipes a user's carbon data but keeps the account.
async function resetUserData(user_id) {
  const [entries, actions, recs] = await Promise.all([
    Entry.deleteMany({ user_id }),
    Action.deleteMany({ user_id }),
    Recommendation.deleteMany({ user_id }),
  ]);
  return {
    entries_deleted: entries.deletedCount,
    actions_deleted: actions.deletedCount,
    plans_deleted: recs.deletedCount,
  };
}

async function activityFeed({ q = "", action = "all", limit = 300 } = {}) {
  const query = {};
  if (action !== "all") query.action = action;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ email: rx }, { detail: rx }, { action: rx }];
  }
  return Activity.find(query).select(NO_ID).sort({ created_at: -1 }).limit(limit).lean();
}

const activityActions = () => Activity.distinct("action");

/* ---------- CSV export ---------- */
const cell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => [headers.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n");

async function exportCsv(kind) {
  if (kind === "users") {
    const users = await usersOverview();
    return toCsv(
      ["user_id", "email", "name", "role", "status", "created_at", "last_login", "entries_count", "latest_footprint_kg", "actions_done", "money_saved", "co2_saved", "events_count"],
      users.map((u) => [u.user_id, u.email, u.name, u.role, u.status, u.created_at, u.last_login, u.entries_count, u.latest_footprint, u.actions_done, u.money_saved, u.co2_saved, u.events_count])
    );
  }
  if (kind === "entries") {
    const [entries, users] = await Promise.all([
      Entry.find({}).select(NO_ID).sort({ created_at: -1 }).lean(),
      User.find({}).select(NO_ID).lean(),
    ]);
    const emails = Object.fromEntries(users.map((u) => [u.user_id, u.email]));
    return toCsv(
      ["entry_id", "user_id", "email", "created_at", "mode", "total_kg", "home", "travel", "food", "waste", "water", "goods", "electricity_kwh", "gas_m3", "car_km", "public_transport_km", "flight_hours", "diet", "waste_kg_week", "recycles", "water_liters_day", "shopping_spend", "household_size", "region", "currency"],
      entries.map((e) => [
        e.entry_id, e.user_id, emails[e.user_id], e.created_at, e.mode, e.total_kg,
        e.breakdown.home, e.breakdown.travel, e.breakdown.food, e.breakdown.waste, e.breakdown.water, e.breakdown.goods,
        e.inputs.electricity_kwh, e.inputs.gas_m3, e.inputs.car_km, e.inputs.public_transport_km, e.inputs.flight_hours,
        e.inputs.diet, e.inputs.waste_kg_week, e.inputs.recycles, e.inputs.water_liters_day, e.inputs.shopping_spend,
        e.inputs.household_size, e.inputs.region, e.inputs.currency,
      ])
    );
  }
  if (kind === "activity") {
    const rows = await Activity.find({}).select(NO_ID).sort({ created_at: -1 }).limit(20000).lean();
    return toCsv(["created_at", "email", "user_id", "action", "detail"], rows.map((a) => [a.created_at, a.email, a.user_id, a.action, a.detail]));
  }
  if (kind === "actions") {
    const rows = await Action.find({}).select(NO_ID).lean();
    return toCsv(["user_id", "title", "co2_saving_kg", "money_saving", "done", "updated_at"], rows.map((a) => [a.user_id, a.title, a.co2_saving_kg, a.money_saving, a.done, a.updated_at]));
  }
  if (kind === "tips") {
    const rows = await Tip.find({}).select(NO_ID).lean();
    return toCsv(["tip_id", "title", "category", "co2_saving_kg", "money_saving", "effort", "active", "created_at", "description"], rows.map((t) => [t.tip_id, t.title, t.category, t.co2_saving_kg, t.money_saving, t.effort, t.active, t.created_at, t.description]));
  }
  return null;
}

module.exports = {
  platformStats, usersOverview, userDetail, purgeUser, resetUserData,
  activityFeed, activityActions, exportCsv,
};
