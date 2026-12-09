# Hide-account feature (v56): POST /api/ledgers/{id}/hidden, list filters, PUT keeps hidden, rokad accounts-summary
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


@pytest.fixture(scope="module")
def s():
    ss = requests.Session()
    r = ss.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "Vyapari@2026"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    ss.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return ss


@pytest.fixture(scope="module")
def groups(s):
    g = s.get(f"{BASE_URL}/api/account-groups").json()
    return g


@pytest.fixture(scope="module")
def ledgers(s, groups):
    """Create one TEST party, one TEST account (non-cash), one TEST cash account. Deleted at teardown by id."""
    tag = uuid.uuid4().hex[:6]
    created = {}
    p = s.post(f"{BASE_URL}/api/parties", json={"name": f"TEST_HIDE_PARTY_{tag}", "type": "both"})
    assert p.status_code == 200, p.text
    created["party"] = p.json()
    acc_g = next(g for g in groups if g.get("nature") in ("income", "expense"))
    a = s.post(f"{BASE_URL}/api/accounts", json={"name": f"TEST_HIDE_ACC_{tag}", "group_id": acc_g["id"]})
    assert a.status_code == 200, a.text
    created["account"] = a.json()
    cash_g = next((g for g in groups if "cash" in g["name"].lower() or "bank" in g["name"].lower()), None)
    if cash_g:
        c = s.post(f"{BASE_URL}/api/accounts", json={"name": f"TEST_HIDE_CASH_{tag}", "group_id": cash_g["id"]})
        if c.status_code == 200:
            created["cash"] = c.json()
    yield created
    s.delete(f"{BASE_URL}/api/parties/{created['party']['id']}")
    for k in ("account", "cash"):
        if k in created:
            r = s.delete(f"{BASE_URL}/api/accounts/{created[k]['id']}")
            if r.status_code == 404:
                s.delete(f"{BASE_URL}/api/parties/{created[k]['id']}")


def _ids(lst):
    return {x["id"] for x in lst}


class TestHideLedger:
    def test_hide_unknown_404(self, s):
        r = s.post(f"{BASE_URL}/api/ledgers/nonexistent-xyz/hidden", json={"hidden": True})
        assert r.status_code == 404

    def test_hide_body_validation(self, s, ledgers):
        r = s.post(f"{BASE_URL}/api/ledgers/{ledgers['party']['id']}/hidden", json={})
        assert r.status_code == 422

    def test_party_hide_filters(self, s, ledgers):
        pid = ledgers["party"]["id"]
        r = s.post(f"{BASE_URL}/api/ledgers/{pid}/hidden", json={"hidden": True})
        assert r.status_code == 200 and r.json()["hidden"] is True
        assert pid not in _ids(s.get(f"{BASE_URL}/api/parties?lite=1").json())
        assert pid in _ids(s.get(f"{BASE_URL}/api/parties?lite=1&include_hidden=1").json())
        full = {p["id"]: p for p in s.get(f"{BASE_URL}/api/parties").json()}
        assert pid in full and full[pid].get("hidden") is True

    def test_party_put_keeps_hidden(self, s, ledgers):
        pid = ledgers["party"]["id"]
        body = {"name": ledgers["party"]["name"], "type": "both", "remark": "edited", "hidden": False}
        r = s.put(f"{BASE_URL}/api/parties/{pid}", json=body)
        assert r.status_code == 200, r.text
        assert r.json().get("hidden") is True
        assert r.json().get("remark") == "edited"

    def test_party_unhide(self, s, ledgers):
        pid = ledgers["party"]["id"]
        assert s.post(f"{BASE_URL}/api/ledgers/{pid}/hidden", json={"hidden": False}).status_code == 200
        assert pid in _ids(s.get(f"{BASE_URL}/api/parties?lite=1").json())

    def test_account_hide_filters(self, s, ledgers):
        aid = ledgers["account"]["id"]
        assert s.post(f"{BASE_URL}/api/ledgers/{aid}/hidden", json={"hidden": True}).status_code == 200
        assert aid not in _ids(s.get(f"{BASE_URL}/api/accounts").json())
        inc = {a["id"]: a for a in s.get(f"{BASE_URL}/api/accounts?include_hidden=1").json()}
        assert aid in inc and inc[aid]["hidden"] is True

    def test_account_put_keeps_hidden(self, s, ledgers):
        a = ledgers["account"]
        r = s.put(f"{BASE_URL}/api/accounts/{a['id']}", json={"name": a["name"], "group_id": a["group_id"], "notes": "edited"})
        assert r.status_code == 200, r.text
        assert r.json().get("hidden") is True and r.json().get("notes") == "edited"
        assert a["id"] not in _ids(s.get(f"{BASE_URL}/api/accounts").json())

    def test_account_unhide(self, s, ledgers):
        aid = ledgers["account"]["id"]
        assert s.post(f"{BASE_URL}/api/ledgers/{aid}/hidden", json={"hidden": False}).status_code == 200
        assert aid in _ids(s.get(f"{BASE_URL}/api/accounts").json())

    def test_rokad_summary_hidden_zero_cash(self, s, ledgers):
        if "cash" not in ledgers:
            pytest.skip("no cash group")
        cid = ledgers["cash"]["id"]
        q = f"{BASE_URL}/api/rokad/accounts-summary?date_from=2026-01-01&date_to=2026-12-31"
        before = s.get(q).json()
        assert cid in _ids(before["rows"])
        s.post(f"{BASE_URL}/api/ledgers/{cid}/hidden", json={"hidden": True})
        after = s.get(q).json()
        assert cid not in _ids(after["rows"])
        assert after["total"] == before["total"]

    def test_rokad_summary_hidden_nonzero_cash_kept(self, s, ledgers):
        if "cash" not in ledgers:
            pytest.skip("no cash group")
        cid = ledgers["cash"]["id"]
        pid = ledgers["party"]["id"]
        r = s.post(f"{BASE_URL}/api/rokad", json={"date": "2026-02-01", "type": "jama", "amount": 123, "party_id": pid,
                                                  "party_name": ledgers["party"]["name"], "cash_account_id": cid,
                                                  "cash_account_name": ledgers["cash"]["name"], "description": "TEST_hide"})
        assert r.status_code == 200, r.text
        rid = r.json()["id"]
        try:
            assert r.json()["date"] == "2026-02-01"
            rows = s.get(f"{BASE_URL}/api/rokad/accounts-summary?date_from=2026-01-01&date_to=2026-12-31").json()["rows"]
            row = next((x for x in rows if x["id"] == cid), None)
            assert row is not None and row["jama"] == 123 and row["hidden"] is True
        finally:
            s.delete(f"{BASE_URL}/api/rokad/{rid}")
