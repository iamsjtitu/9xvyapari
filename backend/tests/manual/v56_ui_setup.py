# v56 UI test helper: create / cleanup TEST_ party + account (usage: setup | cleanup <pid> <aid> | rokad <pid>)
import os, sys, json, uuid, requests
B = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
s = requests.Session()
tok = s.post(f"{B}/api/auth/login", json={"username": "admin", "password": "Vyapari@2026"}).json()["access_token"]
s.headers["Authorization"] = f"Bearer {tok}"
cmd = sys.argv[1]
if cmd == "setup":
    tag = uuid.uuid4().hex[:5].upper()
    g = s.get(f"{B}/api/account-groups").json()
    eg = next(x for x in g if x.get("nature") == "expense")
    p = s.post(f"{B}/api/parties", json={"name": f"TEST_UIPARTY_{tag}", "type": "both"}).json()
    a = s.post(f"{B}/api/accounts", json={"name": f"TEST_UIACC_{tag}", "group_id": eg["id"]}).json()
    print(json.dumps({"pid": p["id"], "pname": p["name"], "aid": a["id"], "aname": a["name"]}))
elif cmd == "cleanup":
    pid, aid = sys.argv[2], sys.argv[3]
    for r in s.get(f"{B}/api/rokad", params={"date_from": "2020-01-01", "date_to": "2030-12-31"}).json():
        if r.get("party_id") in (pid, aid):
            print("del rokad", r["id"], s.delete(f"{B}/api/rokad/{r['id']}").status_code)
    print("party", s.delete(f"{B}/api/parties/{pid}").status_code, "acc", s.delete(f"{B}/api/accounts/{aid}").status_code)
elif cmd == "rokad":
    pid = sys.argv[2]
    rows = s.get(f"{B}/api/rokad", params={"date_from": "2020-01-01", "date_to": "2030-12-31"}).json()
    print(json.dumps([{k: r.get(k) for k in ("id", "date", "amount", "party_name", "type")} for r in rows if r.get("party_id") == pid]))
elif cmd == "setgroup":
    pid = sys.argv[2]
    g = next(x for x in s.get(f"{B}/api/account-groups").json() if "PARTY" in x["name"].upper())
    p = next(x for x in s.get(f"{B}/api/parties?lite=1&include_hidden=1").json() if x["id"] == pid)
    r = s.put(f"{B}/api/parties/{pid}", json={"name": p["name"], "type": "both", "group_id": g["id"], "group_name": g["name"]})
    print(r.status_code, r.json().get("group_name"), r.json().get("hidden"))
elif cmd == "state":
    pid, aid = sys.argv[2], sys.argv[3]
    ps = {p["id"]: p for p in s.get(f"{B}/api/parties?lite=1&include_hidden=1").json()}
    ac = {a["id"]: a for a in s.get(f"{B}/api/accounts?include_hidden=1").json()}
    print(json.dumps({"party": {k: ps.get(pid, {}).get(k) for k in ("name", "hidden", "remark", "phone")},
                      "acc": {k: ac.get(aid, {}).get(k) for k in ("name", "hidden", "notes")}}))
