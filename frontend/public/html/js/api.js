/* Shared helpers for the plain HTML/CSS/JS version of GreenTrack.ai */
export const API = window.location.origin + "/api";

export const LOGO =
  "https://customer-assets-4nw71qhi.emergentagent.net/job_sustainable-dash/artifacts/o1rxwz05_WhatsApp%20Image%202026-08-04%20at%2012.12.53%20PM.jpeg";

export const IMG = {
  hero: "https://images.unsplash.com/photo-1483982258113-b72862e6cff6?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwxfHxkYXJrJTIwZm9yZXN0JTIwbWlzdHklMjBkZWVwJTIwZ3JlZW58ZW58MHx8fHwxNzg2MTE4NTc4fDA&ixlib=rb-4.1.0&q=85",
  pines:
    "https://images.unsplash.com/photo-1506452305024-9d3f02d1c9b5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwzfHxkYXJrJTIwZm9yZXN0JTIwbWlzdHklMjBkZWVwJTIwZ3JlZW58ZW58MHx8fHwxNzg2MTE4NTc4fDA&ixlib=rb-4.1.0&q=85",
  turbines:
    "https://images.unsplash.com/photo-1466611653911-95081537e5b7?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwxfHxyZW5ld2FibGUlMjBlbmVyZ3klMjBzb2xhciUyMHdpbmQlMjBkYXJrfGVufDB8fHx8MTc4NjExODU3OHww&ixlib=rb-4.1.0&q=85",
  turbines2:
    "https://images.unsplash.com/photo-1467533003447-e295ff1b0435?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwzfHxyZW5ld2FibGUlMjBlbmVyZ3klMjBzb2xhciUyMHdpbmQlMjBkYXJrfGVufDB8fHx8MTc4NjExODU3OHww&ixlib=rb-4.1.0&q=85",
};

export const CHART_COLORS = ["#22c55e", "#5ec89b", "#2f9e79", "#8fbf49", "#4fa3b8", "#a3e635"];

/* ---------- auth storage ---------- */
export const getToken = () => localStorage.getItem("gt_token");

export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem("gt_user"));
  } catch {
    return null;
  }
};

export const setAuth = (token, user) => {
  localStorage.setItem("gt_token", token);
  localStorage.setItem("gt_user", JSON.stringify(user));
};

export const clearAuth = () => {
  localStorage.removeItem("gt_token");
  localStorage.removeItem("gt_user");
};

/* ---------- fetch wrapper ---------- */
async function request(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  const t = getToken();
  if (t) headers.Authorization = "Bearer " + t;

  const res = await fetch(API + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }

  if (!res.ok) {
    if (res.status === 401) {
      clearAuth();
      location.replace("login.html");
    }
    throw new Error((data && data.detail) || "Request failed");
  }
  return data;
}

export const api = {
  get: (p) => request(p),
  post: (p, body) => request(p, { method: "POST", body }),
  patch: (p, body) => request(p, { method: "PATCH", body }),
  del: (p) => request(p, { method: "DELETE" }),
};

/* ---------- guards ---------- */
export function requireAuth(adminOnly) {
  const u = getUser();
  if (!getToken() || !u) {
    location.replace("login.html");
    return null;
  }
  if (adminOnly && u.role !== "admin") {
    location.replace("dashboard.html");
    return null;
  }
  return u;
}

/* ---------- nav ---------- */
export function renderNav() {
  const host = document.getElementById("nav");
  if (!host) return;
  const u = getUser();
  const page = location.pathname.split("/").pop();

  const links = !u
    ? `<a href="index.html#how">How it works</a>
       <a href="index.html#impact">Impact</a>
       <a class="btn sm" href="login.html" data-testid="nav-login-btn">Sign in</a>`
    : `${page !== "dashboard.html" ? '<a href="dashboard.html" data-testid="nav-dashboard-btn">Dashboard</a>' : ""}
       ${u.role === "admin" && page !== "admin.html" ? '<a href="admin.html" data-testid="nav-admin-btn">Admin</a>' : ""}
       <span class="nav-email" data-testid="nav-user-email">${u.email}</span>
       <button class="link" id="logoutBtn" data-testid="nav-logout-btn">Log out</button>`;

  const home = u ? (u.role === "admin" ? "admin.html" : "dashboard.html") : "index.html";
  host.innerHTML = `
    <div class="wrap nav-inner">
      <a class="brand" href="${home}" data-testid="nav-logo">
        <img src="${LOGO}" alt="GreenTrack.ai logo" />
        <span>greentrack<b class="green" style="font-weight:400">.ai</b></span>
      </a>
      <nav class="nav-links">${links}</nav>
    </div>`;

  const lo = document.getElementById("logoutBtn");
  if (lo)
    lo.onclick = () => {
      clearAuth();
      location.replace("index.html");
    };
}

/* ---------- toast ---------- */
export function toast(msg, type) {
  let host = document.getElementById("toasts");
  if (!host) {
    host = document.createElement("div");
    host.id = "toasts";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  el.className = "toast" + (type === "err" ? " err" : "");
  el.textContent = msg;
  el.setAttribute("data-testid", "toast");
  host.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

/* ---------- misc ---------- */
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const dt = (s, len = 16) => (s ? String(s).slice(0, len).replace("T", " ") : "—");

export function revealOnScroll() {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el, i) => {
    el.style.transitionDelay = (i % 6) * 70 + "ms";
    io.observe(el);
  });
}

/* Re-runs fn every ms while the tab is visible. */
export function livePoll(fn, ms = 10000, onTick) {
  const run = async () => {
    if (document.hidden) return;
    try {
      await fn();
      if (onTick) onTick(new Date());
    } catch {
      /* keep last known data */
    }
  };
  run();
  setInterval(run, ms);
  document.addEventListener("visibilitychange", run);
}

export const chartBase = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color: "#9db0a6", font: { size: 11 }, boxWidth: 10 } },
    tooltip: {
      backgroundColor: "#101d17",
      borderColor: "#2b463a",
      borderWidth: 1,
      titleColor: "#e6f0ea",
      bodyColor: "#9db0a6",
    },
  },
  scales: {
    x: { grid: { display: false }, ticks: { color: "#7d9188", font: { size: 11 } }, border: { display: false } },
    y: { grid: { color: "#1c2f26" }, ticks: { color: "#7d9188", font: { size: 11 } }, border: { display: false } },
  },
};

renderNav();
revealOnScroll();
