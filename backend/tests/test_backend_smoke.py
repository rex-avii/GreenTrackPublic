"""Backend smoke tests for GreenTrack.ai — verifies untouched endpoints per review_request."""
import os, requests, pytest, time

BASE = os.environ.get("REACT_APP_BACKEND_URL", "https://sustainable-dash.preview.emergentagent.com").rstrip("/")

def _login(email, name="QA"):
    r = requests.post(f"{BASE}/api/auth/request-otp", json={"email": email, "name": name}, timeout=15)
    assert r.status_code == 200, r.text
    code = r.json().get("dev_code")
    assert code, f"no dev_code in {r.json()}"
    r2 = requests.post(f"{BASE}/api/auth/verify-otp", json={"email": email, "code": code}, timeout=15)
    assert r2.status_code == 200, r2.text
    j = r2.json()
    return j["token"], j["user"]

@pytest.fixture(scope="module")
def user_auth():
    return _login(f"routeqa_{int(time.time())}@example.com")

@pytest.fixture(scope="module")
def admin_auth():
    return _login("admin@greentrack.ai", "Admin")

def _h(tok): return {"Authorization": f"Bearer {tok}"}

# ---------- auth ----------
def test_auth_me(user_auth):
    tok, u = user_auth
    r = requests.get(f"{BASE}/api/auth/me", headers=_h(tok))
    assert r.status_code == 200
    assert r.json()["email"] == u["email"]

# ---------- footprint ----------
def test_footprint_calculate_and_summary(user_auth):
    tok, _ = user_auth
    payload = {"electricity_kwh": 200, "gas_therms": 10, "miles_driven": 300, "diet": "omnivore",
               "flights_short": 1, "flights_long": 0}
    r = requests.post(f"{BASE}/api/footprint/calculate", json=payload, headers=_h(tok))
    assert r.status_code == 200, r.text
    data = r.json()
    assert "total_kg" in data or "total" in data or "breakdown" in data
    r2 = requests.get(f"{BASE}/api/footprint/summary", headers=_h(tok))
    assert r2.status_code == 200

# ---------- recommendations ----------
def test_recommendations_generate_ai(user_auth):
    tok, _ = user_auth
    r = requests.post(f"{BASE}/api/recommendations/generate", json={}, headers=_h(tok), timeout=60)
    assert r.status_code == 200, r.text
    body = r.json()
    # Should be ai_powered=true per requirement
    assert body.get("ai_powered") is True, f"expected ai_powered=true, got {body}"

def test_actions_toggle(user_auth):
    tok, _ = user_auth
    # fetch recs first
    r = requests.get(f"{BASE}/api/recommendations", headers=_h(tok))
    if r.status_code != 200:
        pytest.skip("no recommendations endpoint GET")
    body = r.json()
    items = body.get("curated") or body.get("tips") or (body if isinstance(body, list) else [])
    if not items:
        pytest.skip("no recs to toggle")
    rid = items[0]
    payload = {"title": rid.get("title"), "co2_saving_kg": rid.get("co2_saving_kg", 0),
               "money_saving": rid.get("money_saving", 0), "done": True}
    r2 = requests.post(f"{BASE}/api/actions/toggle", json=payload, headers=_h(tok))
    assert r2.status_code in (200, 201), r2.text

# ---------- admin ----------
def test_admin_stats(admin_auth):
    tok, _ = admin_auth
    r = requests.get(f"{BASE}/api/admin/stats", headers=_h(tok))
    assert r.status_code == 200

def test_admin_users(admin_auth):
    tok, _ = admin_auth
    r = requests.get(f"{BASE}/api/admin/users", headers=_h(tok))
    assert r.status_code == 200
    assert isinstance(r.json(), (list, dict))

def test_admin_user_detail(admin_auth, user_auth):
    tok, _ = admin_auth
    _, u = user_auth
    uid = u.get("user_id") or u.get("id") or u.get("_id")
    r = requests.get(f"{BASE}/api/admin/users/{uid}", headers=_h(tok))
    assert r.status_code == 200, r.text

def test_admin_activity(admin_auth):
    tok, _ = admin_auth
    r = requests.get(f"{BASE}/api/admin/activity", headers=_h(tok))
    assert r.status_code == 200

def test_admin_tips_crud(admin_auth):
    tok, _ = admin_auth
    # create
    r = requests.post(f"{BASE}/api/admin/tips",
                      json={"title": "TEST_tip", "description": "test body", "category": "energy", "co2_saving_kg": 1.0},
                      headers=_h(tok))
    assert r.status_code in (200, 201), r.text
    tid = r.json().get("tip_id") or r.json().get("id") or r.json().get("_id")
    # update
    r2 = requests.patch(f"{BASE}/api/admin/tips/{tid}", json={"title": "TEST_tip_upd", "description": "test body"}, headers=_h(tok))
    assert r2.status_code == 200
    # delete
    r3 = requests.delete(f"{BASE}/api/admin/tips/{tid}", headers=_h(tok))
    assert r3.status_code in (200, 204)
