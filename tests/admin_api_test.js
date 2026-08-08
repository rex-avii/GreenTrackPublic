// Node-based backend API tests for the new admin surface (Iteration 7).
// Runs with plain Node 18+ using global fetch. NO python.

const BASE = process.env.REACT_APP_BACKEND_URL || "https://sustainable-dash.preview.emergentagent.com";
const API = BASE.replace(/\/$/, "") + "/api";

let pass = 0, fail = 0;
const results = [];
function ok(name, cond, extra="") {
  if (cond) { pass++; results.push({ name, status: "PASS" }); console.log(`PASS  ${name}`); }
  else { fail++; results.push({ name, status: "FAIL", extra }); console.log(`FAIL  ${name}  ${extra}`); }
}

async function req(method, path, { token, body, raw=false } = {}) {
  const h = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(API + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get("content-type") || "";
  const dat = raw ? await r.text() : (ct.includes("json") ? await r.json().catch(() => ({})) : await r.text());
  return { status: r.status, data: dat, headers: r.headers };
}

async function login(email, name) {
  const a = await req("POST", "/auth/request-otp", { body: { email, name: name || email.split("@")[0] } });
  const code = a.data.dev_code;
  if (!code) throw new Error("no dev_code for " + email + " => " + JSON.stringify(a.data));
  const b = await req("POST", "/auth/verify-otp", { body: { email, code } });
  if (!b.data.token) throw new Error("no token for " + email + " => " + JSON.stringify(b.data));
  return { token: b.data.token, user: b.data.user };
}

async function makeEntry(token, overrides={}) {
  const body = {
    mode: "detailed",
    electricity_kwh: 300, gas_kwh: 100, car_km: 200, flights_hours: 0,
    diet: "omnivore", recycles: true, ...overrides,
  };
  const r = await req("POST", "/footprint/calculate", { token, body });
  return r.data;
}

(async () => {
  console.log("BASE =", API);
  // ----- setup accounts -----
  const admin = await login("admin@greentrack.ai", "Admin");
  ok("admin login", !!admin.token);
  ok("admin role", admin.user.role === "admin", JSON.stringify(admin.user));

  const targetEmail = `qa_target_${Date.now()}@example.com`;
  const target = await login(targetEmail, "QA Target");
  ok("target user login", !!target.token);
  ok("target is user role", target.user.role === "user");

  const otherEmail = `qa_other_${Date.now()}@example.com`;
  const other = await login(otherEmail, "QA Other");
  ok("other user login", !!other.token);

  // create an entry for target
  const entry = await makeEntry(target.token);
  ok("target created entry", !!entry.entry_id);

  // ----- 401 / 403 guards -----
  const guards = [
    ["PATCH", `/admin/users/${target.user.user_id}/role`, { role: "admin" }],
    ["DELETE", `/admin/users/${target.user.user_id}`, null],
    ["DELETE", `/admin/users/${target.user.user_id}/data`, null],
    ["POST", `/admin/users/${target.user.user_id}/plan`, {}],
    ["PATCH", `/admin/entries/${entry.entry_id}`, { diet: "vegan" }],
    ["DELETE", `/admin/entries/${entry.entry_id}`, null],
    ["GET", `/admin/export/users`, null],
    ["GET", `/admin/activity-actions`, null],
  ];
  for (const [m, p, b] of guards) {
    const noTok = await req(m, p, { body: b || undefined });
    ok(`401 no token ${m} ${p}`, noTok.status === 401, `got ${noTok.status}`);
    const userTok = await req(m, p, { token: target.token, body: b || undefined });
    ok(`403 user token ${m} ${p}`, userTok.status === 403, `got ${userTok.status}`);
  }

  // ----- stats new fields -----
  const stats = await req("GET", "/admin/stats", { token: admin.token });
  ok("stats 200", stats.status === 200);
  ok("stats active_users", typeof stats.data.active_users === "number");
  ok("stats suspended_users", typeof stats.data.suspended_users === "number");
  ok("stats admin_users", typeof stats.data.admin_users === "number", JSON.stringify(stats.data));

  // ----- users list enrichment + role filter -----
  const uList = await req("GET", "/admin/users?role=user", { token: admin.token });
  ok("users?role=user 200", uList.status === 200);
  const targetRow = (uList.data || []).find(u => u.email === targetEmail);
  ok("target in users list", !!targetRow);
  ok("target has events_count", targetRow && typeof targetRow.events_count === "number");
  ok("target has last_seen key", targetRow && "last_seen" in targetRow);

  const adminsList = await req("GET", "/admin/users?role=admin", { token: admin.token });
  ok("users?role=admin only admins", adminsList.data.every(u => u.role === "admin"));

  // ----- CSV exports -----
  for (const kind of ["users", "entries", "activity", "actions", "tips"]) {
    const r = await req("GET", `/admin/export/${kind}`, { token: admin.token, raw: true });
    const cd = r.headers.get("content-disposition") || "";
    const ct = r.headers.get("content-type") || "";
    ok(`export ${kind} 200`, r.status === 200, `${r.status}`);
    ok(`export ${kind} csv content-type`, ct.includes("csv"), ct);
    ok(`export ${kind} attachment`, cd.includes("attachment"), cd);
    ok(`export ${kind} has header row`, typeof r.data === "string" && r.data.split("\n")[0].includes(","));
  }
  const bogus = await req("GET", "/admin/export/bogus", { token: admin.token });
  ok("export bogus 400", bogus.status === 400, String(bogus.status));

  // ----- role management -----
  const selfRole = await req("PATCH", `/admin/users/${admin.user.user_id}/role`, { token: admin.token, body: { role: "user" } });
  ok("cannot change own role 400", selfRole.status === 400, JSON.stringify(selfRole.data));

  const badRole = await req("PATCH", `/admin/users/${target.user.user_id}/role`, { token: admin.token, body: { role: "sudo" } });
  ok("invalid role 400", badRole.status === 400);

  const promote = await req("PATCH", `/admin/users/${target.user.user_id}/role`, { token: admin.token, body: { role: "admin" } });
  ok("promote target 200", promote.status === 200 && promote.data.role === "admin");
  const demote = await req("PATCH", `/admin/users/${target.user.user_id}/role`, { token: admin.token, body: { role: "user" } });
  ok("demote target 200", demote.status === 200 && demote.data.role === "user");

  // ----- entry editing (recalc) -----
  const upd = await req("PATCH", `/admin/entries/${entry.entry_id}`, { token: admin.token, body: { electricity_kwh: 1000, diet: "vegan" } });
  ok("entry PATCH 200", upd.status === 200);
  // home: 1000*0.42 + 100*2.02 = 622; food vegan = 87
  // transport: 200*0.192 + 0 = 38.4; recycling: recycles=true, so waste=45 else 90 (assume factors)
  // just assert total_kg recomputed and > 500
  ok("entry recomputed total", upd.data.total_kg && upd.data.total_kg > 500 && upd.data.inputs.diet === "vegan", `total=${upd.data.total_kg} diet=${upd.data.inputs?.diet}`);
  const badEntry = await req("PATCH", `/admin/entries/does-not-exist`, { token: admin.token, body: { diet: "vegan" } });
  ok("entry PATCH unknown 404", badEntry.status === 404);

  // ----- generate plan on behalf -----
  const plan = await req("POST", `/admin/users/${target.user.user_id}/plan`, { token: admin.token, body: {} });
  ok("plan-for-user 200", plan.status === 200, `${plan.status} ${JSON.stringify(plan.data).slice(0,200)}`);
  ok("plan ai_powered=true", plan.data.ai_powered === true, JSON.stringify(plan.data.ai_powered));
  ok("plan has 6 tips", Array.isArray(plan.data.tips) && plan.data.tips.length === 6, `${plan.data.tips?.length}`);
  // target sees the plan on their own /api/recommendations
  const targetPlan = await req("GET", "/recommendations", { token: target.token });
  ok("target sees admin-generated plan", (targetPlan.data.tips || []).length === 6);

  // no-entry user plan
  const noEntryUser = await login(`qa_noent_${Date.now()}@example.com`);
  const planNoEntry = await req("POST", `/admin/users/${noEntryUser.user.user_id}/plan`, { token: admin.token, body: {} });
  ok("plan no-entry 400", planNoEntry.status === 400, `${planNoEntry.status}`);
  const planNoUser = await req("POST", `/admin/users/does-not-exist/plan`, { token: admin.token, body: {} });
  ok("plan unknown user 404", planNoUser.status === 404);

  // ----- activity filters -----
  const acts = await req("GET", "/admin/activity-actions", { token: admin.token });
  ok("activity-actions 200", acts.status === 200 && Array.isArray(acts.data));
  ok("activity-actions includes admin_export", acts.data.includes("admin_export"));
  ok("activity-actions includes admin_user_role", acts.data.includes("admin_user_role"));
  ok("activity-actions includes admin_entry_updated", acts.data.includes("admin_entry_updated"));
  ok("activity-actions includes admin_plan_generated", acts.data.includes("admin_plan_generated"));

  const filtered = await req("GET", "/admin/activity?action=admin_user_role", { token: admin.token });
  ok("activity filtered by action", filtered.status === 200 && filtered.data.every(a => a.action === "admin_user_role"));
  const qFilter = await req("GET", `/admin/activity?q=${encodeURIComponent(targetEmail)}`, { token: admin.token });
  ok("activity q filter returns results", qFilter.status === 200 && Array.isArray(qFilter.data));

  // ----- reset data -----
  const beforeDetail = await req("GET", `/admin/users/${target.user.user_id}`, { token: admin.token });
  ok("detail before reset", (beforeDetail.data.entries || []).length >= 1);
  const reset = await req("DELETE", `/admin/users/${target.user.user_id}/data`, { token: admin.token });
  ok("reset data 200", reset.status === 200);
  ok("reset returns counts", typeof reset.data.entries_deleted === "number" && typeof reset.data.actions_deleted === "number" && typeof reset.data.plans_deleted === "number", JSON.stringify(reset.data));
  const afterDetail = await req("GET", `/admin/users/${target.user.user_id}`, { token: admin.token });
  ok("detail after reset has 0 entries", (afterDetail.data.entries || []).length === 0);
  ok("user still exists after reset", afterDetail.status === 200);

  // ----- entry delete on other user -----
  const otherEntry = await makeEntry(other.token);
  const delE = await req("DELETE", `/admin/entries/${otherEntry.entry_id}`, { token: admin.token });
  ok("entry DELETE 200", delE.status === 200);
  const delEBad = await req("DELETE", `/admin/entries/nope`, { token: admin.token });
  ok("entry DELETE unknown 404", delEBad.status === 404);

  // ----- delete user (cascade) -----
  const selfDel = await req("DELETE", `/admin/users/${admin.user.user_id}`, { token: admin.token });
  ok("cannot delete self 400", selfDel.status === 400);

  // give 'other' another entry so we can verify cascade removes it from export
  await makeEntry(other.token);
  const del = await req("DELETE", `/admin/users/${other.user.user_id}`, { token: admin.token });
  ok("delete other user 200", del.status === 200);
  const gone = await req("GET", `/admin/users/${other.user.user_id}`, { token: admin.token });
  ok("deleted user 404", gone.status === 404);
  const entriesCsv = await req("GET", `/admin/export/entries`, { token: admin.token, raw: true });
  ok("deleted user entries not in csv", !entriesCsv.data.includes(otherEmail), "email leaked");

  // ----- activity log entries for mutations exist -----
  const feed = await req("GET", "/admin/activity?limit=500", { token: admin.token });
  const actions = new Set((feed.data || []).map(a => a.action));
  for (const a of ["admin_user_role","admin_user_deleted","admin_user_data_reset","admin_entry_updated","admin_entry_deleted","admin_plan_generated","admin_export"]) {
    ok(`activity contains ${a}`, actions.has(a));
  }

  console.log(`\n=== ${pass} passed, ${fail} failed ===`);
  const fs = require("fs");
  fs.writeFileSync("/app/test_reports/pytest/admin_api_results.json", JSON.stringify({ pass, fail, results }, null, 2));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("FATAL", e); process.exit(2); });
