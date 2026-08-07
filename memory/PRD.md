# GreenTrack.ai — PRD

## Original problem statement
"create me a website named greentrack.ai. in this website we collect data from user regarding their carbon usage, we provide them with solutions to reduce their carbon usage and save money through it. create both user and admin dashboard. i need otp verification during the login process. create a website that looks clean and eco-friendly. add as much images (if required), and animations."

Follow-ups: full admin oversight of every user's activity and data (per-user detail page); structured folder architecture; Nodemailer-equivalent SMTP email OTP.

## User choices
- Email OTP (Resend key provided; SMTP/aiosmtplib added as primary provider, credentials pending)
- Simple form + detailed multi-step survey with month-over-month history
- AI recommendations via Claude Sonnet 4.6 (Emergent Universal Key)
- Admin: users list, aggregate stats, charts, manage recommendation content
- Dark forest / deep green premium theme; custom circular logo supplied by user

## Architecture
- **Frontend**: React 19, react-router 7, Tailwind, shadcn/ui, framer-motion, recharts, sonner
  - `src/pages/` Landing, Auth, Calculator, Dashboard, Admin, AdminUserDetail
  - `src/components/Navbar.jsx`, `src/context/AuthContext.jsx`, `src/lib/api.js`
- **Backend**: FastAPI, layered package under `/app/backend/app/`
  - `core/` config, database, security (JWT)
  - `middleware/auth.py` current_user / admin_user dependencies
  - `models/schemas.py` BaseDocument + User, Entry, Tip, Activity + request schemas
  - `services/` email (aiosmtplib → Resend → dev code), footprint (emission factors), ai (Claude), activity, admin
  - `routes/` auth, footprint, recommendations, admin — all mounted under `/api`
  - `server.py` thin entry → `app.main.create_app()`
- **DB**: MongoDB collections `users, otps, entries, actions, tips, recommendations, activities`

## User personas
1. Household user — wants to know their footprint and cut bills.
2. Platform admin — monitors every user's data, activity and the recommendation library.

## Core requirements (static)
- Passwordless email OTP login (10 min TTL, 5 attempt cap, resend cooldown)
- Carbon data capture: simple (4 fields) and detailed (4-step survey)
- 6-category emissions model: home, travel, food, waste, water, goods
- AI plan: 6 ranked actions with monthly kg CO₂e and money saved
- Adoptable actions accumulating into savings ledger
- Admin: platform stats, charts, user search/filter, per-user drilldown, activity feed, tip CRUD, suspend/reactivate

## Implemented
**2026-06 (session 1)**
- Landing page: hero with parallax image, marquee, bento grid, 4-step process, CTA, footer; framer-motion staggered reveals, grain + glow treatments
- OTP auth (Resend + on-screen dev code fallback), JWT, admin-by-email-allowlist
- Calculator: simple form + 4-step detailed survey with progress bar
- User dashboard: 5 KPIs, area trend chart, breakdown pie, AI plan cards, adopt/undo actions
- Admin dashboard: KPIs, category bar chart, monthly trend line, users table, tip CRUD dialog
- Custom logo integrated in navbar, auth, CTA and OTP email template

**2026-06 (session 2)**
- Backend restructured into core/middleware/models/services/routes
- SMTP (aiosmtplib) as primary OTP provider, Resend fallback, dev code last resort
- Activity logging across signup, login, OTP request, calculation, plan generation, action adopt/drop, all admin mutations
- Admin: server-side user search + status filter, aggregated per-user metrics (N+1 removed), global activity feed tab
- New `/admin/users/:userId` oversight page: profile, 5 KPIs, history chart, breakdown pie, tabs for entries (with every raw input), adopted actions, AI plan, activity timeline; suspend/reactivate

## Test status
- iteration_1: backend 20/20, frontend 5/6 (one transient 502)
- iteration_2: backend 38/38, frontend 100% — no open issues

## Backlog
**P0**
- Supply SMTP host/port/user/password (or verify a Resend domain) so OTP emails reach real inboxes; currently non-owner addresses fall back to the on-screen dev code
**P1**
- CSV export of users and entries; admin ability to edit/delete a user's entries
- Move AI plan generation to SSE/queued job (currently a ~14 s synchronous call)
- Region-specific grid emission factors instead of a single global set
**P2**
- Goal setting with monthly targets and reminder emails
- Leaderboards / social sharing of savings
- Rate limiting on OTP requests per IP + email

## Next tasks
1. Collect SMTP credentials and switch OTP delivery to real inbox delivery.
2. CSV export + admin entry management.
3. Goals and reminder emails.
