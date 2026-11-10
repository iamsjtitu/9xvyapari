# Iteration 55: passbook Dr/Cr convention for cash/bank ledger balance API (read-only)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
CASH_ID = "3811380b-f2ca-407b-9478-e77b69909c25"
SBI_ID = "5cc51379-e24a-4044-8a29-b9d7e0ce4b86"
PARTY_ID = "90d78369-04f4-4cf5-ba0e-3c30f51827fb"


@pytest.fixture(scope="module")
def s():
    ss = requests.Session()
    r = ss.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "Vyapari@2026"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    ss.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return ss


# Cash in hand positive → Cr
def test_cash_balance_cr(s):
    r = s.get(f"{BASE_URL}/api/ledgers/{CASH_ID}/balance")
    assert r.status_code == 200, r.text
    d = r.json()
    print(d)
    assert d["dr_cr"] == "Cr"


# Overdrawn bank → Dr
def test_bank_overdrawn_dr(s):
    r = s.get(f"{BASE_URL}/api/ledgers/{SBI_ID}/balance")
    assert r.status_code == 200, r.text
    d = r.json()
    print(d)
    assert d["dr_cr"] == "Dr"


# Party with +ve balance → Dr (Tally)
def test_party_dr(s):
    r = s.get(f"{BASE_URL}/api/ledgers/{PARTY_ID}/balance")
    assert r.status_code == 200, r.text
    d = r.json()
    print(d)
    assert d["dr_cr"] == "Dr"
