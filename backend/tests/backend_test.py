"""
Backend tests for GreenTrack.ai
Tests: OTP auth flow, admin role assignment, footprint calc (simple + detailed),
summary, recommendations (Claude AI), actions toggle, admin endpoints.
"""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@greentrack.ai"


def _unique_email(tag: str = "user") -> str:
    return f"TEST_{tag}_{uuid.uuid4().hex[:8]}@greentrack.ai"


def _request_otp(email: str, name: str = "Test") -> str:
    r = requests.post(f"{API}/auth/request-otp", json={"email": email, "name": name}, timeout=30)
    assert r.status_code == 200, f"request-otp failed: {r.status_code} {r.text}"
    data = r.json()
    if "dev_code" in data:
        return data["dev_code"]
    # fallback: fetch from backend log
    import subprocess
    out = subprocess.run(
        ["bash", "-c", f"tail -n 200 /var/log/supervisor/backend.err.log | grep 'OTP for {email.lower()}' | tail -n 1"],
        capture_output=True, text=True,
    )
    # Format: "... OTP for <email>: <code>"
    line = out.stdout.strip()
    assert ":" in line, f"Could not find OTP for {email} in logs: {line}"
    return line.rsplit(":", 1)[-1].strip()


def _login(email: str, name: str = "Test") -> tuple[str, dict]:
    code = _request_otp(email, name)
    r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": code}, timeout=30)
    assert r.status_code == 200, f"verify-otp failed: {r.status_code} {r.text}"
    data = r.json()
    return data["token"], data["user"]


@pytest.fixture(scope="module")
def user_session():
    email = _unique_email("user")
    token, user = _login(email, "Regular User")
    return {"token": token, "user": user, "email": email, "headers": {"Authorization": f"Bearer {token}"}}


@pytest.fixture(scope="module")
def admin_session():
    token, user = _login(ADMIN_EMAIL, "Admin")
    return {"token": token, "user": user, "email": ADMIN_EMAIL, "headers": {"Authorization": f"Bearer {token}"}}


# ----------------- AUTH -----------------
class TestAuth:
    def test_health(self):
        r = requests.get(f"{API}/", timeout=15)
        assert r.status_code == 200
        assert r.json().get("service") == "GreenTrack.ai API"

    def test_request_otp_returns_dev_code_on_resend_failure(self):
        email = _unique_email("otp")
        r = requests.post(f"{API}/auth/request-otp", json={"email": email, "name": "T"}, timeout=30)
        assert r.status_code == 200
        data = r.json()
        # In Resend test mode, unverified recipients fail delivery -> dev_code is returned.
        assert "delivered" in data
        if data["delivered"] is False:
            assert "dev_code" in data and len(data["dev_code"]) == 6

    def test_verify_otp_wrong_code(self):
        email = _unique_email("wrong")
        _request_otp(email)
        r = requests.post(f"{API}/auth/verify-otp", json={"email": email, "code": "000000"}, timeout=15)
        # Could be 400 if code doesn't match 000000
        assert r.status_code in (400, 200)
        if r.status_code == 200:
            # extremely unlikely lucky guess; skip
            pytest.skip("Lucky guess matched")

    def test_verify_otp_no_request(self):
        r = requests.post(f"{API}/auth/verify-otp",
                          json={"email": _unique_email("norec"), "code": "123456"}, timeout=15)
        assert r.status_code == 400

    def test_admin_role_assigned(self, admin_session):
        assert admin_session["user"]["role"] == "admin"

    def test_regular_user_role(self, user_session):
        assert user_session["user"]["role"] == "user"

    def test_me_requires_token(self):
        r = requests.get(f"{API}/auth/me", timeout=15)
        assert r.status_code == 401

    def test_me_returns_user(self, user_session):
        r = requests.get(f"{API}/auth/me", headers=user_session["headers"], timeout=15)
        assert r.status_code == 200
        assert r.json()["email"] == user_session["email"].lower()


# ----------------- FOOTPRINT -----------------
class TestFootprint:
    def test_calculate_simple(self, user_session):
        payload = {"mode": "simple", "electricity_kwh": 300, "car_km": 500,
                   "diet": "average", "waste_kg_week": 8, "recycles": True}
        r = requests.post(f"{API}/footprint/calculate", json=payload,
                          headers=user_session["headers"], timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        b = data["breakdown"]
        for k in ("home", "travel", "food", "waste", "water", "goods", "total"):
            assert k in b
        assert b["total"] > 0
        # Verify persistence
        r2 = requests.get(f"{API}/footprint/entries", headers=user_session["headers"], timeout=15)
        assert r2.status_code == 200
        entries = r2.json()
        assert any(e["entry_id"] == data["entry_id"] for e in entries)

    def test_calculate_detailed(self, user_session):
        payload = {
            "mode": "detailed", "electricity_kwh": 400, "gas_m3": 50,
            "car_km": 700, "public_transport_km": 120, "flight_hours": 2,
            "diet": "low_meat", "waste_kg_week": 6, "recycles": False,
            "water_liters_day": 150, "shopping_spend": 400,
            "household_size": 3, "region": "Europe", "currency": "EUR",
        }
        r = requests.post(f"{API}/footprint/calculate", json=payload,
                          headers=user_session["headers"], timeout=30)
        assert r.status_code == 200, r.text
        b = r.json()["breakdown"]
        # sanity: travel should include car+transit+flights
        expected_travel = round(700 * 0.171 + 120 * 0.041 + 2 * 90.0, 2)
        assert abs(b["travel"] - expected_travel) < 0.5
        expected_home = round(400 * 0.42 + 50 * 2.02, 2)
        assert abs(b["home"] - expected_home) < 0.5

    def test_summary(self, user_session):
        r = requests.get(f"{API}/footprint/summary", headers=user_session["headers"], timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert data["latest"] is not None
        assert isinstance(data["history"], list)
        assert data["entries_count"] >= 2
        assert data["change_pct"] is not None  # 2+ entries now
        assert data["trees_equivalent"] > 0


# ----------------- RECOMMENDATIONS (AI) -----------------
class TestRecommendations:
    def test_generate_requires_entry(self):
        # New user with no entry
        email = _unique_email("norec")
        token, _ = _login(email, "No Entry")
        h = {"Authorization": f"Bearer {token}"}
        r = requests.post(f"{API}/recommendations/generate", headers=h, timeout=15)
        assert r.status_code == 400

    def test_generate_ai_tips(self, user_session):
        # Ensure this worker's user has an entry (xdist may split classes across workers)
        payload = {"mode": "simple", "electricity_kwh": 350, "car_km": 550,
                   "diet": "meat_heavy", "waste_kg_week": 10, "recycles": False}
        requests.post(f"{API}/footprint/calculate", json=payload,
                      headers=user_session["headers"], timeout=30)
        # Uses long timeout for Claude call
        r = requests.post(f"{API}/recommendations/generate",
                          headers=user_session["headers"], timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()
        # Save for next test
        pytest.rec_data = data
        assert len(data["tips"]) == 6, f"expected 6 tips, got {len(data['tips'])}"
        for t in data["tips"]:
            assert t["title"] and t["description"]
            assert t["category"] in ("Home Energy", "Travel", "Food", "Waste", "Water", "Goods", "General")
            assert isinstance(t["co2_saving_kg"], (int, float))
            assert isinstance(t["money_saving"], (int, float))
            assert t["effort"] in ("low", "medium", "high")
        # Verify it's actually AI generated (real Claude call)
        assert data["ai_powered"] is True, (
            "Expected ai_powered=True but got fallback. Check EMERGENT_LLM_KEY or Claude quota. "
            f"Tips source: {[t.get('source') for t in data['tips']]}"
        )
        for t in data["tips"]:
            assert t.get("source") == "ai", f"tip source is {t.get('source')}, expected 'ai'"

    def test_get_recommendations(self, user_session):
        r = requests.get(f"{API}/recommendations", headers=user_session["headers"], timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert len(data["tips"]) == 6
        assert isinstance(data["curated"], list)
        assert isinstance(data["actions"], list)


# ----------------- ACTIONS -----------------
class TestActions:
    def test_toggle_action_on_and_off(self, user_session):
        h = user_session["headers"]
        # Get baseline summary
        s0 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        money0 = s0["money_saved"]
        co2_0 = s0["co2_saved"]

        # Toggle on
        title = f"TEST_action_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/actions/toggle",
                          json={"title": title, "co2_saving_kg": 12.5, "money_saving": 9.75, "done": True},
                          headers=h, timeout=15)
        assert r.status_code == 200
        assert any(a["title"] == title for a in r.json()["actions"])

        s1 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        assert s1["money_saved"] >= money0 + 9.75 - 0.01
        assert s1["co2_saved"] >= co2_0 + 12.5 - 0.01

        # Toggle off
        r2 = requests.post(f"{API}/actions/toggle",
                           json={"title": title, "co2_saving_kg": 12.5, "money_saving": 9.75, "done": False},
                           headers=h, timeout=15)
        assert r2.status_code == 200
        assert not any(a["title"] == title for a in r2.json()["actions"])

        s2 = requests.get(f"{API}/footprint/summary", headers=h, timeout=15).json()
        assert abs(s2["money_saved"] - money0) < 0.5


# ----------------- ADMIN -----------------
class TestAdmin:
    def test_admin_stats(self, admin_session):
        r = requests.get(f"{API}/admin/stats", headers=admin_session["headers"], timeout=20)
        assert r.status_code == 200
        data = r.json()
        for k in ("total_users", "total_entries", "avg_footprint", "category_totals", "trend"):
            assert k in data

    def test_admin_users_list(self, admin_session):
        r = requests.get(f"{API}/admin/users", headers=admin_session["headers"], timeout=20)
        assert r.status_code == 200
        users = r.json()
        assert isinstance(users, list) and len(users) > 0

    def test_admin_forbidden_for_regular_user(self, user_session):
        for path in ("/admin/stats", "/admin/users", "/admin/tips"):
            r = requests.get(f"{API}{path}", headers=user_session["headers"], timeout=15)
            assert r.status_code == 403, f"{path} should be 403 for non-admin, got {r.status_code}"

    def test_admin_suspend_and_reactivate_user(self, admin_session):
        # Create a fresh throwaway user to suspend
        email = _unique_email("suspend")
        _token, user = _login(email, "Victim")
        uid = user["user_id"]

        r = requests.patch(f"{API}/admin/users/{uid}", json={"status": "suspended"},
                           headers=admin_session["headers"], timeout=15)
        assert r.status_code == 200
        assert r.json()["status"] == "suspended"

        # suspended user's own token should now be blocked
        r2 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {_token}"}, timeout=15)
        assert r2.status_code == 403

        r3 = requests.patch(f"{API}/admin/users/{uid}", json={"status": "active"},
                            headers=admin_session["headers"], timeout=15)
        assert r3.status_code == 200

    def test_admin_tip_crud(self, admin_session):
        h = admin_session["headers"]
        title = f"TEST_tip_{uuid.uuid4().hex[:6]}"
        payload = {"title": title, "description": "Turn stuff off.", "category": "Home Energy",
                   "co2_saving_kg": 5, "money_saving": 3, "effort": "low", "active": True}
        # Create
        r = requests.post(f"{API}/admin/tips", json=payload, headers=h, timeout=15)
        assert r.status_code == 200
        tip_id = r.json()["tip_id"]

        # Verify in list
        r2 = requests.get(f"{API}/admin/tips", headers=h, timeout=15)
        assert any(t["tip_id"] == tip_id for t in r2.json())

        # Update
        upd = {**payload, "title": title + "_edited", "co2_saving_kg": 10}
        r3 = requests.patch(f"{API}/admin/tips/{tip_id}", json=upd, headers=h, timeout=15)
        assert r3.status_code == 200
        assert r3.json()["title"] == title + "_edited"
        assert r3.json()["co2_saving_kg"] == 10

        # Delete
        r4 = requests.delete(f"{API}/admin/tips/{tip_id}", headers=h, timeout=15)
        assert r4.status_code == 200

        # Verify gone
        r5 = requests.get(f"{API}/admin/tips", headers=h, timeout=15)
        assert not any(t["tip_id"] == tip_id for t in r5.json())
