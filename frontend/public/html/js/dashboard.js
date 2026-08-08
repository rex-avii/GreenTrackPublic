import Chart from "https://esm.sh/chart.js@4.4.1/auto";
import { IMG, api, toast, esc, requireAuth, chartBase, CHART_COLORS } from "./api.js";

const me = requireAuth(false);
document.getElementById("bannerImg").src = IMG.turbines2;
document.getElementById("greeting").textContent = "Hello, " + (me?.name || "");

let state = { summary: null, recs: { tips: [], curated: [], actions: [], ai_powered: false } };
let trendChart = null;
let pieChart = null;

const kpi = (label, value, sub, testid) => `
  <div class="kpi" data-testid="${testid}">
    <div class="top"><span class="label">${label}</span><span class="green">●</span></div>
    <b>${value}</b><small>${sub || ""}</small>
  </div>`;

function renderKpis() {
  const s = state.summary;
  const l = s.latest;
  const vsAvg = Math.round(((l.total_kg - s.global_avg_monthly_kg) / s.global_avg_monthly_kg) * 100);
  document.getElementById("kpis").innerHTML =
    kpi("Monthly footprint", `${l.total_kg} kg`, `${vsAvg >= 0 ? vsAvg + "% above" : Math.abs(vsAvg) + "% below"} global average`, "kpi-total") +
    kpi("Vs last entry", s.change_pct === null ? "—" : `${s.change_pct > 0 ? "+" : ""}${s.change_pct}%`, s.change_pct === null ? "Need a second entry" : "Month-on-month change", "kpi-change") +
    kpi("Money saved", `$${s.money_saved}`, `${s.actions_done} actions adopted`, "kpi-money") +
    kpi("CO₂ avoided", `${s.co2_saved} kg`, "From completed actions", "kpi-co2") +
    kpi("Tree equivalent", s.trees_equivalent, "Trees to offset a month", "kpi-trees");
}

function renderCharts() {
  const s = state.summary;
  const hist = s.history;
  const te = document.getElementById("trendEmpty");
  const canvas = document.getElementById("trendChart");
  if (hist.length < 2) {
    te.hidden = false;
    canvas.style.display = "none";
  } else {
    te.hidden = true;
    canvas.style.display = "block";
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(canvas, {
      type: "line",
      data: {
        labels: hist.map((h) => h.date),
        datasets: [
          {
            label: "Total kg CO₂e",
            data: hist.map((h) => h.total),
            borderColor: "#22c55e",
            backgroundColor: "rgba(34,197,94,0.18)",
            fill: true,
            tension: 0.35,
            pointRadius: 3,
          },
        ],
      },
      options: { ...chartBase, plugins: { ...chartBase.plugins, legend: { display: false } } },
    });
  }

  const b = s.latest.breakdown;
  const keys = Object.keys(b).filter((k) => k !== "total");
  if (pieChart) pieChart.destroy();
  pieChart = new Chart(document.getElementById("pieChart"), {
    type: "doughnut",
    data: {
      labels: keys.map((k) => k[0].toUpperCase() + k.slice(1)),
      datasets: [{ data: keys.map((k) => b[k]), backgroundColor: CHART_COLORS, borderWidth: 0 }],
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: "58%", plugins: chartBase.plugins },
  });
}

function renderRecs() {
  const { tips, curated, actions } = state.recs;
  const all = [...tips, ...curated.filter((c) => !tips.some((t) => t.title === c.title))];
  document.getElementById("aiBadge").hidden = !state.recs.ai_powered;
  document.getElementById("genBtn").textContent = tips.length ? "✦ Regenerate plan" : "✦ Generate AI plan";
  document.getElementById("recsEmpty").hidden = all.length > 0;

  document.getElementById("recs").innerHTML = all
    .map((t, i) => {
      const done = actions.some((a) => a.title === t.title);
      return `
      <div class="rec ${done ? "done" : ""}" data-testid="rec-card-${i}">
        <div class="top"><span class="badge">${esc(t.category)}</span><span class="label">${esc(t.effort)} effort</span></div>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.description)}</p>
        <div class="nums">
          <div><span class="label">CO₂ / mo</span><b>−${Math.round(t.co2_saving_kg)} kg</b></div>
          <div><span class="label">Money / mo</span><b>$${Math.round(t.money_saving)}</b></div>
        </div>
        <button class="btn ${done ? "" : "ghost"} mt-16" data-toggle="${i}" data-testid="rec-toggle-${i}">
          ${done ? "✓ Adopted" : "Mark as adopted"}
        </button>
      </div>`;
    })
    .join("");

  document.querySelectorAll("#recs [data-toggle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tip = all[Number(btn.dataset.toggle)];
      const done = !actions.some((a) => a.title === tip.title);
      btn.disabled = true;
      try {
        const r = await api.post("/actions/toggle", {
          title: tip.title,
          co2_saving_kg: tip.co2_saving_kg,
          money_saving: tip.money_saving,
          done,
        });
        state.recs.actions = r.actions;
        state.summary = await api.get("/footprint/summary");
        renderKpis();
        renderRecs();
      } catch (e) {
        toast(e.message, "err");
        btn.disabled = false;
      }
    });
  });
}

document.getElementById("genBtn").addEventListener("click", async () => {
  const btn = document.getElementById("genBtn");
  btn.disabled = true;
  btn.textContent = "Analysing…";
  try {
    const d = await api.post("/recommendations/generate");
    state.recs = { ...state.recs, tips: d.tips, curated: d.curated, ai_powered: d.ai_powered };
    toast(d.ai_powered ? "AI plan ready" : "Plan ready (AI unavailable, using expert library)");
    renderRecs();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    btn.disabled = false;
  }
});

(async function init() {
  try {
    const [s, r] = await Promise.all([api.get("/footprint/summary"), api.get("/recommendations")]);
    state.summary = s;
    state.recs = r;
    document.getElementById("loading").hidden = true;
    if (!s.latest) {
      document.getElementById("empty").hidden = false;
      return;
    }
    document.getElementById("content").hidden = false;
    renderKpis();
    renderCharts();
    renderRecs();
  } catch (e) {
    document.getElementById("loading").hidden = true;
    toast(e.message, "err");
  }
})();
