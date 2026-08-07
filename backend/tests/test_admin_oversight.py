"""
Backend tests for iteration 2 – Admin oversight layer + activity feed.
Covers:
- /api/admin/users (server-side search, status filter, new aggregated fields)
- /api/admin/users/{user_id} (detail: user, entries with breakdown, activities, stats, history)
- /api/admin/activity (global feed)
- Activity logging on signup / OTP / footprint / plan / action / admin actions
- /api/admin/stats now returns "signups" array
- Admin auth guard (403 non-admin, 401 no token)
"""
import os
import uuid
import subprocess
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://sustainable-dash.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"
ADMIN_EMAIL = "admin@greentrack.ai"


def _unique_email(tag: str = "u") -> str:
    return f"TEST_{tag}_{uuid.uuid4().hex[:8]}@greentrack.ai"


def _request_otp(email: str, name: str = "Test") -> str:
    r = requests.post(f"{API}/auth/request-otp", json={"email": email, "name": name}, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    if data.get("dev_code"):
        return data["dev_code"]
    out = subprocess.run(
        ["bash", "-c", f"tail -n 300 /var/log/supervisor/backend.err.log | grep 'OTP for {email.lower()}' | tail -n 1"],
        capture_output=True, text=True,
    )
    line = out.stdout.strip()
    assert ":" in line, f"No OTP for {email}: {line}"
    return line.rsplit(":", 1)[-1].strip()


def _login(email: str, name: str = "Test"):
    code = _request_otp(email, name)
    r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": code}, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    return d["token"], d["user"]


@pytest.fixture(scope="module")
def admin_headers():
    token, user = _login(ADMIN_EMAIL, "Admin")
    assert user["role"] == "admin"
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def user_ctx():
    """Regular user with full lifecycle so activities exist."""
    email = _unique_email("oversight")
    token, user = _login(email, "Oversight User")
    h = {"Authorization": f"Bearer {token}"}
    # footprint entry (simple)
    calc = requests.post(
        f"{API}/footprint/calculate",
        json={"mode": "simple", "electricity_kwh": 320, "car_km": 420,
              "diet": "average", "waste_kg_week": 7, "recycles": True},
        headers=h, timeout=30,
    )
    assert calc.status_code == 200, calc.text
    # generate plan (real AI)
    rec = requests.post(f"{API}/recommendations/generate", headers=h, timeout=120)
    assert rec.status_code == 200, rec.text
    # adopt an action
    tips = rec.json()["tips"]
    t = tips[0]
    tog = requests.post(
        f"{API}/actions/toggle",
        json={"title": t["title"], "co2_saving_kg": t["co2_saving_kg"],
              "money_saving": t["money_saving"], "done": True},
        headers=h, timeout=15,
    )
    assert tog.status_code == 200
    return {"email": email, "token": token, "user": user, "headers": h,
            "adopted_title": t["title"]}


# ---------------- Admin auth guard ----------------
class TestAdminAuthGuard:
    ADMIN_PATHS = [
        ("GET", "/admin/stats"),
        ("GET", "/admin/users"),
        ("GET", "/admin/users/nonexistent-id"),
        ("GET", "/admin/activity"),
        ("GET", "/admin/tips"),
    ]

    @pytest.mark.parametrize("method,path", ADMIN_PATHS)
    def test_no_token_returns_401(self, method, path):
        r = requests.request(method, f"{API}{path}", timeout=15)
        assert r.status_code == 401, f"{path} expected 401, got {r.status_code} {r.text}"

    @pytest.mark.parametrize("method,path", ADMIN_PATHS)
    def test_non_admin_returns_403(self, user_ctx, method, path):
        r = requests.request(method, f"{API}{path}", headers=user_ctx["headers"], timeout=15)
        assert r.status_code == 403, f"{path} expected 403, got {r.status_code} {r.text}"


# ---------------- /api/admin/users listing ----------------
class TestAdminUsersOverview:
    def test_rows_contain_new_aggregated_fields(self, admin_headers, user_ctx):
        r = requests.get(f"{API}/admin/users", headers=admin_headers, timeout=30)
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list) and rows
        # Locate our seeded user
        me = next((u for u in rows if u["user_id"] == user_ctx["user"]["user_id"]), None)
        assert me is not None, "seeded user missing from admin users list"
        for key in ("entries_count", "latest_footprint", "last_entry_at",
                    "actions_done", "money_saved", "co2_saved"):
            assert key in me, f"missing key {key} in user row"
        assert me["entries_count"] >= 1
        assert me["latest_footprint"] is not None
        assert me["actions_done"] >= 1
        assert me["money_saved"] > 0

    def test_search_by_email_substring(self, admin_headers, user_ctx):
        # search by a unique fragment from the user's email
        frag = user_ctx["email"].split("@")[0][:12]
        r = requests.get(f"{API}/admin/users", params={"q": frag},
                         headers=admin_headers, timeout=15)
        assert r.status_code == 200
        rows = r.json()
        assert rows, "search returned no rows"
        assert all(frag.lower() in (u["email"] + u.get("name", "")).lower() for u in rows)
        assert any(u["user_id"] == user_ctx["user"]["user_id"] for u in rows)

    def test_status_filter_active_and_suspended(self, admin_headers):
        # create a fresh user to suspend
        email = _unique_email("statusflt")
        _tok, u = _login(email, "StatusFlt")
        uid = u["user_id"]
        try:
            # suspend
            p = requests.patch(f"{API}/admin/users/{uid}",
                               json={"status": "suspended"},
                               headers=admin_headers, timeout=15)
            assert p.status_code == 200
            # filter=suspended must include it
            r = requests.get(f"{API}/admin/users", params={"status": "suspended"},
                             headers=admin_headers, timeout=15)
            assert r.status_code == 200
            ids = [x["user_id"] for x in r.json()]
            assert uid in ids
            assert all(x["status"] == "suspended" for x in r.json())
            # filter=active must NOT include it
            r2 = requests.get(f"{API}/admin/users", params={"status": "active"},
                              headers=admin_headers, timeout=15)
            assert r2.status_code == 200
            assert uid not in [x["user_id"] for x in r2.json()]
        finally:
            requests.patch(f"{API}/admin/users/{uid}",
                           json={"status": "active"},
                           headers=admin_headers, timeout=15)


# ---------------- /api/admin/users/{id} detail ----------------
class TestAdminUserDetail:
    def test_unknown_id_returns_404(self, admin_headers):
        r = requests.get(f"{API}/admin/users/does-not-exist",
                         headers=admin_headers, timeout=15)
        assert r.status_code == 404

    def test_detail_shape_and_content(self, admin_headers, user_ctx):
        uid = user_ctx["user"]["user_id"]
        r = requests.get(f"{API}/admin/users/{uid}",
                         headers=admin_headers, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        # top-level keys
        for k in ("user", "entries", "actions", "recommendations", "ai_powered",
                  "activities", "stats", "history"):
            assert k in d, f"missing top-level key {k}"
        # user
        assert d["user"]["user_id"] == uid
        # entries: at least one, with breakdown + raw input fields
        assert isinstance(d["entries"], list) and d["entries"], "no entries"
        e = d["entries"][0]
        assert "breakdown" in e and isinstance(e["breakdown"], dict)
        for cat in ("home", "travel", "food", "waste", "water", "goods"):
            assert cat in e["breakdown"]
        # raw inputs preserved (simple mode fields) - stored under "inputs"
        assert "inputs" in e and isinstance(e["inputs"], dict), "entry missing raw 'inputs'"
        for raw in ("electricity_kwh", "car_km", "diet", "waste_kg_week", "recycles"):
            assert raw in e["inputs"], f"raw input {raw} missing from entry.inputs"
        # actions and adopted title
        assert any(a.get("title") == user_ctx["adopted_title"] and a.get("done")
                   for a in d["actions"])
        # ai_powered from real Claude call
        assert d["ai_powered"] is True
        assert isinstance(d["recommendations"], list) and len(d["recommendations"]) == 6
        # stats
        s = d["stats"]
        for k in ("entries_count", "latest_footprint", "first_footprint",
                  "money_saved", "co2_saved", "actions_done"):
            assert k in s
        assert s["entries_count"] == len(d["entries"])
        assert s["actions_done"] >= 1
        # history: date+total+categories, chronological
        assert isinstance(d["history"], list) and d["history"]
        h0 = d["history"][0]
        for k in ("date", "total", "home", "travel", "food"):
            assert k in h0
        # activities: per-user log, includes the events we generated
        actions_logged = {a["action"] for a in d["activities"]}
        for expected in ("signed_up", "logged_in", "footprint_calculated",
                         "plan_generated", "action_adopted"):
            assert expected in actions_logged, (
                f"activity '{expected}' not logged for user. "
                f"got={sorted(actions_logged)}"
            )


# ---------------- /api/admin/activity feed ----------------
class TestAdminActivityFeed:
    def test_feed_newest_first_and_contains_user_events(self, admin_headers, user_ctx):
        r = requests.get(f"{API}/admin/activity", params={"limit": 500},
                         headers=admin_headers, timeout=20)
        assert r.status_code == 200
        feed = r.json()
        assert isinstance(feed, list) and feed
        # sorted desc by created_at
        ts = [a["created_at"] for a in feed]
        assert ts == sorted(ts, reverse=True), "feed is not newest-first"
        # contains our seeded user's events
        mine = [a for a in feed if a.get("user_id") == user_ctx["user"]["user_id"]]
        actions = {a["action"] for a in mine}
        for expected in ("signed_up", "footprint_calculated",
                         "plan_generated", "action_adopted"):
            assert expected in actions, (
                f"admin/activity missing '{expected}' for seeded user. got={sorted(actions)}"
            )

    def test_admin_actions_logged(self, admin_headers):
        # Trigger an admin_user_status log
        email = _unique_email("adminlog")
        _tok, u = _login(email, "AdminLog")
        uid = u["user_id"]
        requests.patch(f"{API}/admin/users/{uid}", json={"status": "suspended"},
                       headers=admin_headers, timeout=15)
        requests.patch(f"{API}/admin/users/{uid}", json={"status": "active"},
                       headers=admin_headers, timeout=15)
        # Trigger an admin_tip_created / updated / deleted log
        title = f"TEST_actlog_{uuid.uuid4().hex[:6]}"
        c = requests.post(f"{API}/admin/tips",
                          json={"title": title, "description": "d", "category": "Home Energy",
                                "co2_saving_kg": 1, "money_saving": 1,
                                "effort": "low", "active": True},
                          headers=admin_headers, timeout=15)
        assert c.status_code == 200
        tip_id = c.json()["tip_id"]
        requests.patch(f"{API}/admin/tips/{tip_id}",
                       json={"title": title + "_x", "description": "d", "category": "Home Energy",
                             "co2_saving_kg": 2, "money_saving": 1, "effort": "low", "active": True},
                       headers=admin_headers, timeout=15)
        requests.delete(f"{API}/admin/tips/{tip_id}", headers=admin_headers, timeout=15)

        r = requests.get(f"{API}/admin/activity", params={"limit": 500},
                         headers=admin_headers, timeout=20)
        assert r.status_code == 200
        actions = {a["action"] for a in r.json()}
        for expected in ("admin_user_status", "admin_tip_created",
                         "admin_tip_updated", "admin_tip_deleted"):
            assert expected in actions, f"missing admin action '{expected}'"


# ---------------- /api/admin/stats signups ----------------
class TestAdminStatsSignups:
    def test_stats_returns_signups_array(self, admin_headers):
        r = requests.get(f"{API}/admin/stats", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "signups" in d, "signups key missing"
        assert isinstance(d["signups"], list)
        if d["signups"]:
            row = d["signups"][0]
            assert "month" in row and "users" in row
            assert isinstance(row["users"], int)
