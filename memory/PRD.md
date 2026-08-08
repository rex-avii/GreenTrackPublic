# GreenTrack.ai — PRD

## Original problem statement
"create me a website named greentrack.ai. in this website we collect data from user regarding their carbon usage, we provide them with solutions to reduce their carbon usage and save money through it. create both user and admin dashboard. i need otp verification during the login process. create a website that looks clean and eco-friendly. add as much images (if required), and animations."

Follow-ups, in order:
1. Full admin oversight of every user's activity and data (per-user detail page)
2. Structured folder architecture
3. Nodemailer email OTP
4. Real-time admin dashboard
5. A plain HTML/CSS/JS version of the project
6. **Convert the whole project to MERN and remove all Python code**

## User choices
- Email OTP (Resend key supplied; SMTP/Nodemailer is the primary provider, credentials pending)
- Simple form + detailed multi-step survey with month-over-month history
- AI recommendations via Claude Sonnet 4.6 (Emergent universal key)
- Admin: users list, aggregate stats, charts, manage recommendation content, per-user drilldown
- Dark forest / deep green premium theme; custom circular logo supplied by user

## Architecture — MERN
- **M**ongoDB — collections `users, otps, entries, actions, tips, recommendations, activities`
- **E**xpress + Mongoose — `/app/server`
  - `src/config/` env validation, Mongoose connection
  - `src/models/index.js` all schemas (uuid string ids, `_id` stripped from responses)
  - `src/middleware/` JWT auth (`requireAuth`, `requireAdmin`), asyncHandler, HttpError, errorHandler
  - `src/services/` emailService (nodemailer → Resend → dev code), footprintService (emission factors),
    aiService (Claude via the Emergent OpenAI-compatible gateway), activityService, adminService
  - `src/controllers/` auth, footprint, recommendation, admin
  - `src/routes/` mounted under `/api`
  - Listens on 127.0.0.1:8002
- **R**eact 19 SPA — `/app/frontend` (react-router 7, Tailwind, shadcn/ui, framer-motion, recharts, sonner)
- **N**ode 20 runtime
- Plain HTML/CSS/JS mirror of the whole app at `/app/frontend/public/html` (served at `/html/*`, Chart.js via CDN)
- **Only remaining Python**: `/app/backend/server.py` — a ~73-line proxy/launcher shim, zero business
  logic. It exists solely because the pod's read-only process manager is hard-wired to run
  `uvicorn server:app` on 8001; it boots the Node API and forwards every request to it.

## User personas
1. Household user — wants to know their footprint and cut bills.
2. Platform admin — monitors every user's data, activity and the recommendation library.

## Core requirements (static)
- Passwordless email OTP login (10 min TTL, 5 attempt cap, resend cooldown)
- Carbon capture: simple (4 fields) and detailed (4-step survey)
- 6-category emissions model: home, travel, food, waste, water, goods
- AI plan: 6 ranked actions with monthly kg CO₂e and money saved
- Adoptable actions accumulating into a savings ledger
- Admin: platform stats, charts, search/filter, per-user drilldown, activity feed, tip CRUD, suspend

## Implemented
**2026-06 session 1** — Landing page (hero, marquee, bento grid, 4-step process, CTA, animations),
OTP auth + JWT, calculator (simple + detailed), user dashboard (KPIs, trend, breakdown, AI plan,
adopt actions), admin dashboard (KPIs, charts, users table, tip CRUD), logo integrated everywhere.

**2026-06 session 2** — Backend split into layers; SMTP-first OTP delivery; activity logging across
all user and admin events; admin user search + status filter + aggregated per-user metrics; global
activity feed; `/admin/users/:id` oversight page (profile, 5 KPIs, history + breakdown charts, tabs
for entries with every raw input, adopted actions, AI plan, activity timeline, suspend/reactivate).

**2026-06 session 3** — Real-time admin: `useLivePolling` hook refreshes `/admin` and
`/admin/users/:id` every 10s, pauses on hidden tab, instant refetch on refocus, pulsing LIVE badge.

**2026-06 session 4** — Plain HTML/CSS/JS version of every screen at `/html/*`.

**2026-06 session 5** — **Rewritten to MERN.** FastAPI + all Python business logic deleted and
replaced by Express + Mongoose with an identical API contract, so both frontends work unchanged.
Claude now called from Node via the Emergent gateway. Nodemailer replaces aiosmtplib.

## Test status
- iteration_1: backend 20/20, frontend 5/6 (one transient 502)
- iteration_2: backend 38/38, frontend 100%
- iteration_3 (MERN): backend 37/37, frontend 100% (React **and** `/html/`)
- iteration_4/5/6 (routing audit): 100% — a three-attempt React logout regression is closed
  (logout now does a full-page `window.location.assign('/')`, because react-router defers
  programmatic navigation via `startTransition` and the still-mounted Guard won the race to `/auth`)

## Routing notes
- React SPA: `/`, `/auth`, `/dashboard`, `/calculator`, `/admin`, `/admin/users/:userId`, plus a
  role-aware catch-all (guests → `/`, users → `/dashboard`, admins → `/admin`)
- Plain HTML: `/html/{index,login,calculator,dashboard,admin}.html` and `/html/admin-user.html?id=`
  — guards use `location.replace` so the back button can't return to a page you were kicked off;
  a missing `?id=` redirects to `admin.html`
- The HTML frontend is authored as real ES modules (`export`/`import`, Chart.js from esm.sh)

## Backlog
**P0**
- Supply SMTP host/port/user/password (or verify a Resend domain) so OTP emails reach real inboxes;
  non-owner addresses currently fall back to the on-screen dev code
**P1**
- CSV export of users and entries; admin editing/deleting of a user's entries
- Move AI plan generation to SSE/queued job (currently a ~14 s synchronous call)
- Surface a visible warning when the AI path falls back to the curated library
- Region-specific grid emission factors instead of one global set
**P2**
- Goal setting with monthly targets and reminder emails
- Leaderboards / social sharing of savings
- Rate limiting on OTP requests per IP + email

## Next tasks
1. Collect SMTP credentials and switch OTP delivery to real inbox delivery.
2. CSV export + admin entry management.
3. Goals and reminder emails.
