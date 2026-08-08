import Chart from "https://esm.sh/chart.js@4.4.1/auto";
import { IMG, api, toast, esc, dt, requireAuth, livePoll, chartBase } from "./api.js";

requireAuth(true);
document.getElementById("bannerImg").src = IMG.pines;

let catChart = null;
let monthChart = null;
let editingTip = null;

const kpi = (label, value, testid) => `
  <div class="kpi" data-testid="${testid}">
    <div class="top"><span class="label">${label}</span><span class="green">●</span></div><b>${value}</b>
  </div>`;

async function loadStats() {
  const s = await api.get("/admin/stats");
  document.getElementById("kpis").innerHTML =
    kpi("Registered users", s.total_users, "admin-kpi-users") +
    kpi("Footprint entries", s.total_entries, "admin-kpi-entries") +
    kpi("Avg footprint (kg/mo)", s.avg_footprint, "admin-kpi-avg") +
    kpi("Community money saved", `$${s.money_saved}`, "admin-kpi-saved");

  if (catChart) catChart.destroy();
  catChart = new Chart(document.getElementById("catChart"), {
    type: "bar",
    data: {
      labels: s.category_totals.map((c) => c.name),
      datasets: [{ label: "kg CO₂e", data: s.category_totals.map((c) => c.value), backgroundColor: "#22c55e", borderRadius: 4 }],
    },
    options: { ...chartBase, plugins: { ...chartBase.plugins, legend: { display: false } } },
  });

  if (monthChart) monthChart.destroy();
  monthChart = new Chart(document.getElementById("monthChart"), {
    type: "line",
    data: {
      labels: s.trend.map((t) => t.month),
      datasets: [{ label: "Avg kg", data: s.trend.map((t) => t.avg), borderColor: "#22c55e", backgroundColor: "rgba(34,197,94,0.15)", fill: true, tension: 0.3 }],
    },
    options: { ...chartBase, plugins: { ...chartBase.plugins, legend: { display: false } } },
  });
}

async function loadUsers() {
  const q = document.getElementById("search").value.trim();
  const status = document.getElementById("statusFilter").value;
  const users = await api.get(`/admin/users?q=${encodeURIComponent(q)}&status=${status}`);
  const body = document.getElementById("usersBody");
  if (!users.length) {
    body.innerHTML = `<tr><td colspan="8" class="center-msg">No users match this filter.</td></tr>`;
    return;
  }
  body.innerHTML = users
    .map(
      (u) => `
    <tr class="clickable" data-uid="${u.user_id}" data-testid="user-row-${esc(u.email)}">
      <td>${esc(u.name)}<small>${esc(u.email)}</small></td>
      <td><span class="badge ${u.role === "admin" ? "green" : ""}">${u.role}</span></td>
      <td>${u.entries_count}</td>
      <td>${u.latest_footprint ? u.latest_footprint + " kg" : "—"}</td>
      <td class="green">$${u.money_saved} / ${u.co2_saved} kg</td>
      <td><span class="${u.status === "active" ? "green" : ""}" style="font-size:12px;${u.status !== "active" ? "color:var(--danger)" : ""}">${u.status}</span></td>
      <td class="muted" style="font-size:12px">${u.last_login ? u.last_login.slice(0, 10) : "—"}</td>
      <td style="text-align:right;white-space:nowrap">
        <button class="btn sm ghost" data-suspend="${u.user_id}" data-status="${u.status}" data-testid="toggle-user-${esc(u.email)}">
          ${u.status === "active" ? "Suspend" : "Activate"}
        </button>
        <button class="btn sm ghost" data-view="${u.user_id}" data-testid="view-user-${esc(u.email)}">›</button>
      </td>
    </tr>`
    )
    .join("");

  body.querySelectorAll("tr.clickable").forEach((tr) => {
    tr.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      location.href = `admin-user.html?id=${tr.dataset.uid}`;
    });
  });
  body.querySelectorAll("[data-view]").forEach((b) => {
    b.addEventListener("click", () => (location.href = `admin-user.html?id=${b.dataset.view}`));
  });
  body.querySelectorAll("[data-suspend]").forEach((b) => {
    b.addEventListener("click", async () => {
      const status = b.dataset.status === "active" ? "suspended" : "active";
      try {
        await api.patch(`/admin/users/${b.dataset.suspend}`, { status });
        toast(`User ${status}`);
        loadUsers();
      } catch (e) {
        toast(e.message, "err");
      }
    });
  });
}

async function loadActivity() {
  const feed = await api.get("/admin/activity?limit=200");
  const body = document.getElementById("activityBody");
  body.innerHTML = feed.length
    ? feed
        .map(
          (a) => `
      <tr class="clickable" data-uid="${a.user_id}">
        <td class="muted" style="font-size:12px;white-space:nowrap">${dt(a.created_at, 19)}</td>
        <td>${esc(a.email)}</td>
        <td class="green" style="text-transform:capitalize">${esc(a.action.replace(/_/g, " "))}</td>
        <td class="muted" style="font-size:12px">${esc(a.detail)}</td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="center-msg">No activity recorded yet.</td></tr>`;
  body.querySelectorAll("tr.clickable").forEach((tr) => {
    tr.addEventListener("click", () => (location.href = `admin-user.html?id=${tr.dataset.uid}`));
  });
}

async function loadTips() {
  const tips = await api.get("/admin/tips");
  const grid = document.getElementById("tipsGrid");
  grid.innerHTML = tips.length
    ? tips
        .map(
          (t) => `
    <div class="card" data-testid="tip-card-${t.tip_id}">
      <div class="flex between">
        <span class="badge">${esc(t.category)}</span>
        <span class="label ${t.active ? "green" : ""}">${t.active ? "active" : "hidden"}</span>
      </div>
      <h3 style="font-size:17px">${esc(t.title)}</h3>
      <p>${esc(t.description)}</p>
      <div class="flex mt-16"><span class="label">−${t.co2_saving_kg} kg</span><span class="label">$${t.money_saving}</span><span class="label">${esc(t.effort)}</span></div>
      <div class="flex mt-16">
        <button class="btn sm ghost" data-edit="${t.tip_id}" data-testid="edit-tip-${t.tip_id}">Edit</button>
        <button class="btn sm danger" data-del="${t.tip_id}" data-testid="delete-tip-${t.tip_id}">Delete</button>
      </div>
    </div>`
        )
        .join("")
    : `<p class="muted" style="font-size:14px">Library is empty.</p>`;

  grid.querySelectorAll("[data-edit]").forEach((b) => {
    b.addEventListener("click", () => openTipModal(tips.find((t) => t.tip_id === b.dataset.edit)));
  });
  grid.querySelectorAll("[data-del]").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await api.del(`/admin/tips/${b.dataset.del}`);
        toast("Recommendation deleted");
        loadTips();
      } catch (e) {
        toast(e.message, "err");
      }
    });
  });
}

/* ---------- tip modal ---------- */
function openTipModal(tip) {
  editingTip = tip ? tip.tip_id : null;
  document.getElementById("tipModalTitle").textContent = tip ? "Edit recommendation" : "New recommendation";
  document.getElementById("tipSave").textContent = tip ? "Save changes" : "Create";
  document.getElementById("tipTitle").value = tip ? tip.title : "";
  document.getElementById("tipDesc").value = tip ? tip.description : "";
  document.getElementById("tipCategory").value = tip ? tip.category : "Home Energy";
  document.getElementById("tipEffort").value = tip ? tip.effort : "low";
  document.getElementById("tipCo2").value = tip ? tip.co2_saving_kg : 0;
  document.getElementById("tipMoney").value = tip ? tip.money_saving : 0;
  document.getElementById("tipActive").checked = tip ? tip.active : true;
  document.getElementById("tipModal").hidden = false;
}

document.getElementById("addTipBtn").addEventListener("click", () => openTipModal(null));
document.getElementById("tipCancel").addEventListener("click", () => (document.getElementById("tipModal").hidden = true));

document.getElementById("tipSave").addEventListener("click", async () => {
  const payload = {
    title: document.getElementById("tipTitle").value.trim(),
    description: document.getElementById("tipDesc").value.trim(),
    category: document.getElementById("tipCategory").value,
    effort: document.getElementById("tipEffort").value,
    co2_saving_kg: Number(document.getElementById("tipCo2").value) || 0,
    money_saving: Number(document.getElementById("tipMoney").value) || 0,
    active: document.getElementById("tipActive").checked,
  };
  if (!payload.title || !payload.description) return toast("Title and description are required", "err");
  const btn = document.getElementById("tipSave");
  btn.disabled = true;
  try {
    if (editingTip) await api.patch(`/admin/tips/${editingTip}`, payload);
    else await api.post("/admin/tips", payload);
    toast(editingTip ? "Recommendation updated" : "Recommendation created");
    document.getElementById("tipModal").hidden = true;
    loadTips();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    btn.disabled = false;
  }
});

/* ---------- tabs ---------- */
document.querySelectorAll(".tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    ["users", "tips", "activity"].forEach((t) => {
      document.getElementById("pane-" + t).hidden = t !== b.dataset.tab;
    });
  });
});

/* ---------- search ---------- */
let debounce;
document.getElementById("search").addEventListener("input", () => {
  clearTimeout(debounce);
  debounce = setTimeout(loadUsers, 300);
});
document.getElementById("statusFilter").addEventListener("change", loadUsers);

/* ---------- live polling ---------- */
livePoll(
  () => Promise.all([loadStats(), loadUsers(), loadTips(), loadActivity()]),
  10000,
  (d) => (document.getElementById("liveTime").textContent = "Live · " + d.toLocaleTimeString())
);
