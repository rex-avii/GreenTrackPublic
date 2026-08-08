"""
GreenTrack.ai — Full backend regression against the NEW Express/Mongoose API.

The Python service is a pure proxy shim; all business logic lives in /app/server.
These tests hit REACT_APP_BACKEND_URL (public preview URL) so we exercise the
same routes the frontend calls.
"""
import os
import re
import time
import uuid
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@greentrack.ai"

# ----------------- helpers -----------------

def _request_otp(email, name=""):
    r = requests.post(f"{API}/auth/request-otp", json={"email": email, "name": name}, timeout=30)
    return r


def _login(email, name=""):
    r = _request_otp(email, name)
    assert r.status_code == 200, f"request-otp failed: {r.status_code} {r.text}"
    body = r.json()
    code = body.get("dev_code")
    assert code, f"expected dev_code in response (Resend test mode / no SMTP): {body}"
    v = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": code}, timeout=30)
    assert v.status_code == 200, f"verify-otp failed: {v.status_code} {v.text}"
    data = v.json()
    return data["token"], data["user"], code


def _headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def admin_ctx():
    token, user, _ = _login(ADMIN_EMAIL, "Admin")
    assert user["role"] == "admin", f"admin@greentrack.ai must be role=admin, got {user['role']}"
    return {"token": token, "user": user}


@pytest.fixture(scope="session")
def user_ctx():
    email = f"TEST_mern_user_{uuid.uuid4().hex[:8]}@example.com"
    token, user, _ = _login(email, "MERN QA User")
    assert user["role"] == "user"
    return {"token": token, "user": user, "email": email.lower()}


# ============ 1. AUTH / OTP ============

class TestAuth:
    def test_request_otp_shape(self):
        email = f"TEST_shape_{uuid.uuid4().hex[:6]}@example.com"
        r = _request_otp(email)
        assert r.status_code == 200
        b = r.json()
        assert "delivered" in b and "provider" in b
        # Resend test-mode + SMTP empty => delivered=false + dev_code
        if not b["delivered"]:
            assert re.match(r"^\d{6}$", str(b.get("dev_code", "")))

    def test_request_otp_invalid_email(self):
        r = requests.post(f"{API}/auth/request-otp", json={"email": "not-an-email"}, timeout=15)
        assert r.status_code == 400

    def test_verify_otp_wrong_code(self):
        email = f"TEST_wrong_{uuid.uuid4().hex[:6]}@example.com"
        _request_otp(email)
        r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": "000000"}, timeout=15)
        # 000000 could theoretically collide (1 in 1M) — extremely unlikely
        assert r.status_code == 400

    def test_verify_otp_no_prior_request(self):
        email = f"TEST_noprior_{uuid.uuid4().hex[:6]}@example.com"
        r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": "123456"}, timeout=15)
        assert r.status_code == 400

    def test_verify_otp_too_many_attempts(self):
        email = f"TEST_rate_{uuid.uuid4().hex[:6]}@example.com"
        _request_otp(email)
        for _ in range(5):
            requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": "111111"}, timeout=15)
        r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": "111111"}, timeout=15)
        assert r.status_code == 429, f"expected 429 after >5 attempts, got {r.status_code}: {r.text}"

    def test_me_requires_token(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401

    def test_me_with_token(self, user_ctx):
        r = requests.get(f"{API}/auth/me", headers=_headers(user_ctx["token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["email"] == user_ctx["email"]

    def test_admin_role_assignment(self, admin_ctx):
        assert admin_ctx["user"]["role"] == "admin"


# ============ 2. FOOTPRINT MATH ============

class TestFootprint:
    def test_simple_math(self, user_ctx):
        payload = {
            "mode": "simple",
            "electricity_kwh": 300,
            "gas_m3": 50,
            "car_km": 400,
            "public_transport_km": 100,
            "flight_hours": 2,
            "diet": "average",
            "waste_kg_week": 5,
            "recycles": True,
            "water_liters_day": 150,
            "shopping_spend": 200,
            "household_size": 2,
            "region": "US",
            "currency": "USD",
        }
        r = requests.post(f"{API}/footprint/calculate", json=payload, headers=_headers(user_ctx["token"]), timeout=20)
        assert r.status_code == 200, r.text
        b = r.json()["breakdown"]

        # Formulas from problem statement
        home = round(300 * 0.42 + 50 * 2.02, 2)
        travel = round(400 * 0.171 + 100 * 0.041 + 2 * 90, 2)
        food = 168.0  # average
        waste = round(5 * 4.33 * 0.25, 2)
        water = round(150 * 30 * 0.000344, 2)
        goods = round(200 * 0.35, 2)
        total = round(home + travel + food + waste + water + goods, 2)

        assert b["home"] == pytest.approx(home, abs=0.02), b
        assert b["travel"] == pytest.approx(travel, abs=0.02), b
        assert b["food"] == pytest.approx(food, abs=0.02), b
        assert b["waste"] == pytest.approx(waste, abs=0.02), b
        assert b["water"] == pytest.approx(water, abs=0.02), b
        assert b["goods"] == pytest.approx(goods, abs=0.02), b
        assert b["total"] == pytest.approx(total, abs=0.05), b

    def test_diet_baselines(self, user_ctx):
        expected = {"meat_heavy": 216.0, "average": 168.0, "low_meat": 120.0, "vegetarian": 114.0, "vegan": 87.0}
        for diet, val in expected.items():
            r = requests.post(
                f"{API}/footprint/calculate",
                json={"mode": "simple", "diet": diet, "electricity_kwh": 0, "gas_m3": 0},
                headers=_headers(user_ctx["token"]),
                timeout=15,
            )
            assert r.status_code == 200
            assert r.json()["breakdown"]["food"] == pytest.approx(val, abs=0.01), f"{diet} => {r.json()['breakdown']}"

    def test_recycles_multiplier(self, user_ctx):
        # recycles=false => waste = kg*4.33*0.58
        r = requests.post(
            f"{API}/footprint/calculate",
            json={"mode": "simple", "waste_kg_week": 10, "recycles": False, "diet": "average"},
            headers=_headers(user_ctx["token"]),
            timeout=15,
        )
        assert r.status_code == 200
        assert r.json()["breakdown"]["waste"] == pytest.approx(round(10 * 4.33 * 0.58, 2), abs=0.02)

    def test_detailed_mode_persists(self, user_ctx):
        r = requests.post(
            f"{API}/footprint/calculate",
            json={"mode": "detailed", "electricity_kwh": 100, "diet": "vegan"},
            headers=_headers(user_ctx["token"]),
            timeout=15,
        )
        assert r.status_code == 200
        assert r.json()["mode"] == "detailed"

    def test_list_entries_and_summary(self, user_ctx):
        r = requests.get(f"{API}/footprint/entries", headers=_headers(user_ctx["token"]), timeout=15)
        assert r.status_code == 200
        entries = r.json()
        assert isinstance(entries, list) and len(entries) >= 2

        s = requests.get(f"{API}/footprint/summary", headers=_headers(user_ctx["token"]), timeout=15)
        assert s.status_code == 200
        summary = s.json()
        for k in ["latest", "entries_count", "change_pct", "trees_equivalent", "money_saved", "co2_saved", "actions_done", "history"]:
            assert k in summary, f"missing key {k}"
        # After 2+ entries, change_pct should be a number
        if summary["entries_count"] >= 2:
            assert summary["change_pct"] is not None

    def test_footprint_requires_auth(self):
        r = requests.post(f"{API}/footprint/calculate", json={"mode": "simple"}, timeout=10)
        assert r.status_code == 401


# ============ 3. AI RECOMMENDATIONS (Claude Sonnet 4.6) ============

class TestRecommendations:
    def test_generate_requires_entry(self):
        email = f"TEST_noentry_{uuid.uuid4().hex[:6]}@example.com"
        tok, _, _ = _login(email)
        r = requests.post(f"{API}/recommendations/generate", headers=_headers(tok), timeout=60)
        assert r.status_code == 400, f"expected 400 without entries: {r.status_code} {r.text}"

    def test_generate_ai_tips(self, user_ctx):
        r = requests.post(f"{API}/recommendations/generate", headers=_headers(user_ctx["token"]), timeout=120)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["ai_powered"] is True, f"AI must be powered by Claude, body={body}"
        tips = body["tips"]
        assert isinstance(tips, list) and len(tips) == 6, f"expected 6 tips, got {len(tips)}"
        for t in tips:
            assert t["source"] == "ai", t
            assert t["title"]
            assert t["description"]
            assert t["category"]
            assert t["effort"] in ("low", "medium", "high")
            assert isinstance(t["co2_saving_kg"], (int, float))
            assert isinstance(t["money_saving"], (int, float))

    def test_list_recommendations(self, user_ctx):
        r = requests.get(f"{API}/recommendations", headers=_headers(user_ctx["token"]), timeout=15)
        assert r.status_code == 200
        b = r.json()
        assert "tips" in b and "curated" in b and "actions" in b
        assert len(b["tips"]) == 6
        assert len(b["curated"]) >= 1

    def test_toggle_action_updates_summary(self, user_ctx):
        h = _headers(user_ctx["token"])
        # baseline
        s0 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        title = f"TEST_action_{uuid.uuid4().hex[:6]}"
        r = requests.post(
            f"{API}/actions/toggle",
            json={"title": title, "co2_saving_kg": 10, "money_saving": 5, "done": True},
            headers=h, timeout=15,
        )
        assert r.status_code == 200
        s1 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        assert s1["actions_done"] == s0["actions_done"] + 1
        assert s1["co2_saved"] == pytest.approx(s0["co2_saved"] + 10, abs=0.05)
        assert s1["money_saved"] == pytest.approx(s0["money_saved"] + 5, abs=0.05)

        # unadopt
        r = requests.post(
            f"{API}/actions/toggle",
            json={"title": title, "done": False},
            headers=h, timeout=15,
        )
        assert r.status_code == 200
        s2 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        assert s2["actions_done"] == s0["actions_done"]


# ============ 4. ADMIN ============

class TestAdmin:
    def test_admin_stats(self, admin_ctx):
        r = requests.get(f"{API}/admin/stats", headers=_headers(admin_ctx["token"]), timeout=20)
        assert r.status_code == 200
        b = r.json()
        for k in ["total_users", "active_users", "total_entries", "avg_footprint", "co2_saved", "money_saved", "actions_completed", "category_totals", "trend", "signups"]:
            assert k in b, f"missing {k}"
        assert isinstance(b["signups"], list)

    def test_admin_users_list_and_filters(self, admin_ctx):
        h = _headers(admin_ctx["token"])
        r = requests.get(f"{API}/admin/users", headers=h, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

        # status filter
        r = requests.get(f"{API}/admin/users?status=active", headers=h, timeout=20)
        assert r.status_code == 200
        assert all(u["status"] == "active" for u in r.json())

        # search
        r = requests.get(f"{API}/admin/users?q=admin", headers=h, timeout=20)
        assert r.status_code == 200
        emails = [u["email"] for u in r.json()]
        assert any("admin" in e for e in emails)

    def test_admin_user_detail(self, admin_ctx, user_ctx):
        r = requests.get(f"{API}/admin/users/{user_ctx['user']['user_id']}", headers=_headers(admin_ctx["token"]), timeout=20)
        assert r.status_code == 200
        b = r.json()
        for k in ["user", "entries", "actions", "recommendations", "activities", "stats", "history"]:
            assert k in b
        assert b["user"]["email"] == user_ctx["email"]
        assert len(b["entries"]) >= 1
        # inputs must be present on entries
        assert "inputs" in b["entries"][0]

    def test_admin_user_detail_404(self, admin_ctx):
        r = requests.get(f"{API}/admin/users/does-not-exist-xyz", headers=_headers(admin_ctx["token"]), timeout=15)
        assert r.status_code == 404

    def test_admin_activity_feed(self, admin_ctx):
        r = requests.get(f"{API}/admin/activity?limit=50", headers=_headers(admin_ctx["token"]), timeout=20)
        assert r.status_code == 200
        feed = r.json()
        assert isinstance(feed, list) and len(feed) >= 1
        actions = {a["action"] for a in feed}
        # We've done many things — some of these should exist
        assert actions & {"signed_up", "logged_in", "footprint_calculated", "plan_generated"}, actions

    def test_admin_tips_crud(self, admin_ctx):
        h = _headers(admin_ctx["token"])
        r = requests.get(f"{API}/admin/tips", headers=h, timeout=15)
        assert r.status_code == 200
        before = len(r.json())

        # create
        payload = {"title": f"TEST_tip_{uuid.uuid4().hex[:6]}", "description": "test tip desc", "category": "Home Energy", "co2_saving_kg": 5, "money_saving": 3, "effort": "low"}
        r = requests.post(f"{API}/admin/tips", json=payload, headers=h, timeout=15)
        assert r.status_code == 200, r.text
        tip = r.json()
        assert tip["title"] == payload["title"]
        tip_id = tip["tip_id"]

        # update
        r = requests.patch(f"{API}/admin/tips/{tip_id}", json={**payload, "description": "updated desc"}, headers=h, timeout=15)
        assert r.status_code == 200
        assert r.json()["description"] == "updated desc"

        # delete
        r = requests.delete(f"{API}/admin/tips/{tip_id}", headers=h, timeout=15)
        assert r.status_code == 200

        r = requests.get(f"{API}/admin/tips", headers=h, timeout=15)
        assert len(r.json()) == before

    def test_admin_tip_update_404(self, admin_ctx):
        r = requests.patch(f"{API}/admin/tips/nonexistent-xyz", json={"title": "x", "description": "y"}, headers=_headers(admin_ctx["token"]), timeout=15)
        assert r.status_code == 404

    def test_admin_tip_delete_404(self, admin_ctx):
        r = requests.delete(f"{API}/admin/tips/nonexistent-xyz", headers=_headers(admin_ctx["token"]), timeout=15)
        assert r.status_code == 404


# ============ 5. AUTH GUARDS ============

class TestAuthGuards:
    @pytest.mark.parametrize("path,method", [
        ("/admin/stats", "GET"),
        ("/admin/users", "GET"),
        ("/admin/activity", "GET"),
        ("/admin/tips", "GET"),
        ("/admin/tips", "POST"),
    ])
    def test_admin_route_401_without_token(self, path, method):
        r = requests.request(method, f"{API}{path}", timeout=10, json={"title": "x", "description": "y"} if method == "POST" else None)
        assert r.status_code == 401, f"{method} {path} => {r.status_code}"

    @pytest.mark.parametrize("path,method", [
        ("/admin/stats", "GET"),
        ("/admin/users", "GET"),
        ("/admin/activity", "GET"),
        ("/admin/tips", "GET"),
    ])
    def test_admin_route_403_with_user_token(self, user_ctx, path, method):
        r = requests.request(method, f"{API}{path}", headers=_headers(user_ctx["token"]), timeout=15)
        assert r.status_code == 403, f"{method} {path} => {r.status_code}"


# ============ 6. USER SUSPENSION ============

class TestSuspension:
    def test_suspend_and_reactivate(self, admin_ctx):
        # New sacrificial user
        email = f"TEST_suspend_{uuid.uuid4().hex[:6]}@example.com"
        tok, u, _ = _login(email)

        # confirm can call /me
        r = requests.get(f"{API}/auth/me", headers=_headers(tok), timeout=10)
        assert r.status_code == 200

        # Suspend
        r = requests.patch(
            f"{API}/admin/users/{u['user_id']}",
            json={"status": "suspended"},
            headers=_headers(admin_ctx["token"]),
            timeout=15,
        )
        assert r.status_code == 200

        # Suspended user's token should now be 403
        r = requests.get(f"{API}/auth/me", headers=_headers(tok), timeout=10)
        assert r.status_code == 403, f"suspended token should get 403, got {r.status_code}"

        # Reactivate
        r = requests.patch(
            f"{API}/admin/users/{u['user_id']}",
            json={"status": "active"},
            headers=_headers(admin_ctx["token"]),
            timeout=15,
        )
        assert r.status_code == 200

        # Token works again
        r = requests.get(f"{API}/auth/me", headers=_headers(tok), timeout=10)
        assert r.status_code == 200

    def test_status_invalid(self, admin_ctx, user_ctx):
        r = requests.patch(
            f"{API}/admin/users/{user_ctx['user']['user_id']}",
            json={"status": "banned"},
            headers=_headers(admin_ctx["token"]),
            timeout=15,
        )
        assert r.status_code == 400
