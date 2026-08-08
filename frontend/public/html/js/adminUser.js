import Chart from "https://esm.sh/chart.js@4.4.1/auto";
import { api, toast, esc, dt, requireAuth, livePoll, chartBase, CHART_COLORS } from "./api.js";

requireAuth(true);

const userId = new URLSearchParams(location.search).get("id");
if (!userId) location.replace("admin.html");
let histChart = null;
let pieChart = null;
let current = null;

const INPUT_LABELS = {
  electricity_kwh: "Electricity (kWh/mo)", gas_m3: "Natural gas (m³/mo)", car_km: "Car (km/mo)",
  public_transport_km: "Public transport (km/mo)", flight_hours: "Flights (h/mo)", diet: "Diet",
  waste_kg_week: "Waste (kg/week)", recycles: "Recycles", water_liters_day: "Water (L/day)",
  shopping_spend: "Shopping spend", household_size: "Household size", region: "Region",
  currency: "Currency", mode: "Entry mode",
};

const kpi = (label, value, testid) => `
  <div class="kpi" data-testid="${testid}">
    <div class="top"><span class="label">${label}</span><span class="green">●</span></div><b>${value}</b>
  </div>`;

function render(d) {
  current = d;
  const { user, entries, actions, activities, stats, history, recommendations } = d;

  document.getElementById("uName").textContent = user.name;
  document.getElementById("uEmail").textContent = user.email;
  document.getElementById("uMeta").innerHTML = `
    <span class="badge ${user.role === "admin" ? "green" : ""}">${user.role}</span>
    <span class="badge ${user.status === "active" ? "green" : "red"}">${user.status}</span>
    <span class="label">Joined ${dt(user.created_at, 10)}</span>
    <span class="label">Last login ${dt(user.last_login)}</span>`;

  const sb = document.getElementById("statusBtn");
  sb.textContent = user.status === "active" ? "Suspend user" : "Reactivate user";
  sb.className = "btn " + (user.status === "active" ? "danger" : "ghost");

  document.getElementById("kpis").innerHTML =
    kpi("Latest footprint", stats.latest_footprint ? stats.latest_footprint + " kg" : "—", "detail-kpi-latest") +
    kpi("Entries logged", stats.entries_count, "detail-kpi-entries") +
    kpi("Actions adopted", stats.actions_done, "detail-kpi-actions") +
    kpi("Money saved", "$" + stats.money_saved, "detail-kpi-money") +
    kpi("CO₂ avoided", stats.co2_saved + " kg", "detail-kpi-co2");

  // history chart
  const hc = document.getElementById("histChart");
  if (history.length < 2) {
    hc.style.display = "none";
    document.getElementById("histEmpty").hidden = false;
  } else {
    hc.style.display = "block";
    document.getElementById("histEmpty").hidden = true;
    if (histChart) histChart.destroy();
    histChart = new Chart(hc, {
      type: "line",
      data: {
        labels: history.map((h) => h.date),
        datasets: [{ data: history.map((h) => h.total), borderColor: "#22c55e", backgroundColor: "rgba(34,197,94,0.18)", fill: true, tension: 0.35 }],
      },
      options: { ...chartBase, plugins: { ...chartBase.plugins, legend: { display: false } } },
    });
  }

  // pie
  const pc = document.getElementById("pieChart");
  if (!entries.length) {
    pc.style.display = "none";
    document.getElementById("pieEmpty").hidden = false;
  } else {
    pc.style.display = "block";
    document.getElementById("pieEmpty").hidden = true;
    const b = entries[0].breakdown;
    const keys = Object.keys(b).filter((k) => k !== "total");
    if (pieChart) pieChart.destroy();
    pieChart = new Chart(pc, {
      type: "doughnut",
      data: { labels: keys.map((k) => k[0].toUpperCase() + k.slice(1)), datasets: [{ data: keys.map((k) => b[k]), backgroundColor: CHART_COLORS, borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "56%", plugins: chartBase.plugins },
    });
  }

  // entries
  document.getElementById("pane-entries").innerHTML = entries.length
    ? entries
        .map(
          (e) => `
      <div class="card mt-16" data-testid="entry-${e.entry_id}">
        <div class="flex between wrap">
          <div><span class="label">${dt(e.created_at)}</span><h3 style="font-size:20px;margin-top:4px">${e.total_kg} kg CO₂e</h3></div>
          <span class="badge">${esc(e.mode)}</span>
        </div>
        <div class="chips">
          ${Object.keys(e.breakdown).filter((k) => k !== "total").map((k) => `<div class="chip"><span class="label">${k}</span><b>${e.breakdown[k]} kg</b></div>`).join("")}
        </div>
        <div class="mt-16" style="border-top:1px solid var(--border);padding-top:16px">
          <span class="label">Submitted inputs</span>
          <div class="kv">
            ${Object.entries(e.inputs).map(([k, v]) => `<div><span>${INPUT_LABELS[k] || k}</span><span>${typeof v === "boolean" ? (v ? "yes" : "no") : esc(v)}</span></div>`).join("")}
          </div>
        </div>
      </div>`
        )
        .join("")
    : `<p class="muted" style="font-size:14px">This user has not logged any data.</p>`;

  // actions
  document.getElementById("actionsBody").innerHTML = actions.length
    ? actions
        .map(
          (a) => `<tr><td>${esc(a.title)}</td><td class="green">−${a.co2_saving_kg} kg</td><td class="green">$${a.money_saving}</td><td class="muted" style="font-size:12px">${dt(a.updated_at)}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="center-msg">No actions adopted.</td></tr>`;

  // plan
  document.getElementById("pane-plan").innerHTML = recommendations.length
    ? recommendations
        .map(
          (t) => `
      <div class="card">
        <span class="badge">${esc(t.category)}</span>
        <h3 style="font-size:17px">${esc(t.title)}</h3>
        <p>${esc(t.description)}</p>
        <div class="flex mt-16"><span class="label">−${Math.round(t.co2_saving_kg)} kg</span><span class="label">$${Math.round(t.money_saving)}</span><span class="label">${esc(t.effort)}</span></div>
      </div>`
        )
        .join("")
    : `<p class="muted" style="font-size:14px">No plan generated for this user yet.</p>`;

  // activity
  document.getElementById("timeline").innerHTML = activities.length
    ? activities
        .map(
          (a) => `<li><div class="a">${esc(a.action.replace(/_/g, " "))}</div>${a.detail ? `<div class="d">${esc(a.detail)}</div>` : ""}<div class="label">${dt(a.created_at, 19)}</div></li>`
        )
        .join("")
    : `<p class="muted" style="font-size:14px">No recorded activity.</p>`;
}

document.getElementById("statusBtn").addEventListener("click", async () => {
  const status = current.user.status === "active" ? "suspended" : "active";
  try {
    await api.patch(`/admin/users/${userId}`, { status });
    toast(`User ${status}`);
    render({ ...current, user: { ...current.user, status } });
  } catch (e) {
    toast(e.message, "err");
  }
});

document.querySelectorAll(".tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    ["entries", "actions", "plan", "activity"].forEach((t) => {
      document.getElementById("pane-" + t).hidden = t !== b.dataset.tab;
    });
  });
});

livePoll(
  async () => {
    const d = await api.get(`/admin/users/${userId}`);
    document.getElementById("loading").hidden = true;
    document.getElementById("content").hidden = false;
    render(d);
  },
  10000,
  (d) => (document.getElementById("liveTime").textContent = "Live · " + d.toLocaleTimeString())
);
