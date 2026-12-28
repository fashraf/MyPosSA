"""Ayn → Client → Edit business information: 65% window (full screen on a phone), checked as you type, review old → new,
confirm with a reason, saved and audited. Needs API :5301 and Ayn :5180 (VITE_DATA_SOURCE=api)."""
import base64, hashlib, hmac, os, re, struct, sys, time, json, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ayn_login import ayn_token
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
fails = []
def check(n, ok, d=""):
    print(("PASS " if ok else "FAIL ") + n + ("" if ok else f" → {str(d)[:300]}")); ok or fails.append(n)
def code(secret):
    time.sleep(31 - time.time() % 30)
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8))
    h = hmac.new(key, struct.pack(">Q", int(time.time() // 30)), hashlib.sha1).digest(); o = h[-1] & 15
    return "%06d" % ((struct.unpack(">I", h[o:o + 4])[0] & 0x7fffffff) % 1000000)
def api(method, path, body=None):
    r = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                               headers={"Content-Type": "application/json", "Authorization": f"Bearer {TOKEN}"})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"null")

TOKEN = ayn_token()
secret = open("/tmp/ayn-totp-admin@possa.local").read().strip()
orig = api("GET", "/api/sa/clients/1/business")["values"]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, name in [(1440, 900, "desktop"), (390, 844, "phone")]:
        pg = b.new_page(viewport={"width": w, "height": h}); errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(U); pg.wait_for_timeout(1500)
        pg.locator("input[autocomplete=username]").fill("admin@possa.local"); pg.locator("input[type=password]").fill("Script@2026")
        pg.get_by_role("button", name=re.compile("Continue")).click(); pg.wait_for_timeout(1200)
        pg.get_by_test_id("totp-code").fill(code(secret)); pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)
        pg.goto(U.rstrip("/") + "/#/superadmin/clients/1"); pg.wait_for_timeout(3500)
        pg.get_by_role("button", name=re.compile("Edit business information")).click(); pg.wait_for_timeout(1500)
        box = pg.locator("section[role=dialog]").bounding_box()
        if name == "desktop":
            check("desktop: window is 65% wide and high", abs(box["width"] - 0.65 * w) < 12 and abs(box["height"] - 0.65 * h) < 12, box)
        else:
            check("phone: window fills the screen", box["width"] >= w - 2 and box["height"] >= h - 2, box)
        check(f"{name}: current values loaded", pg.get_by_test_id("biz-nameEn").input_value() == (orig["nameEn"] or ""))
        check(f"{name}: review off until something changes", pg.get_by_test_id("biz-review").is_disabled())
        pg.get_by_test_id("biz-contactEmail").fill("not-an-email"); pg.get_by_test_id("biz-contactEmail").blur()
        pg.get_by_test_id("biz-vatNumber").fill("12345"); pg.get_by_test_id("biz-vatNumber").blur()
        check(f"{name}: wrong email and VAT shown at once", pg.get_by_test_id("biz-err-contactEmail").count() == 1 and pg.get_by_test_id("biz-err-vatNumber").count() == 1)
        pg.get_by_test_id("biz-review").click(); pg.wait_for_timeout(300)
        check(f"{name}: cannot review with errors", pg.get_by_test_id("biz-review-list").count() == 0)
        pg.screenshot(path=f"/tmp/ayn-biz-errors-{name}.png")
        em, mob, tidy = ("Owner@AlNoor.SA", "+966 55 000 1122", "0550001122") if name == "desktop" else ("Ops@AlNoor.SA", "+966 56 111 2233", "0561112233")
        pg.get_by_test_id("biz-contactEmail").fill(em)
        pg.get_by_test_id("biz-vatNumber").fill(orig["vatNumber"] or "")
        city = "Jeddah" if name == "desktop" else "Dammam"
        pg.get_by_test_id("biz-city").fill(city)
        pg.get_by_test_id("biz-contactPhone").fill(mob)
        pg.get_by_test_id("biz-review").click(); pg.wait_for_timeout(500)
        rows = pg.get_by_test_id("biz-change").all_inner_texts()
        check(f"{name}: review lists each change old → new (tidied)", len(rows) == 3 and any(city in r for r in rows) and any(em.lower() in r for r in rows)
              and any(tidy in r for r in rows), rows)
        pg.screenshot(path=f"/tmp/ayn-biz-review-{name}.png")
        pg.get_by_test_id("biz-reason").fill("QA browser test")
        pg.get_by_test_id("biz-confirm").click(); pg.wait_for_timeout(2500)
        check(f"{name}: saved and closed", pg.locator("section[role=dialog]").count() == 0)
        now = api("GET", "/api/sa/clients/1/business")["values"]
        check(f"{name}: stored on the server", now["city"] == city and now["contactEmail"] == em.lower() and now["contactPhone"] == tidy, now)
        aud = api("GET", "/api/sa/audit?clientId=1")
        rows = aud if isinstance(aud, list) else aud.get("items", [])
        city_row = next((a for a in rows if a.get("label") == "Business information · City"), None)
        check(f"{name}: audit has City old → new with the reason", city_row and city_row["after"] == city and city_row.get("reason") == "QA browser test", city_row)
        check(f"{name}: no page errors", not errors, errors[:2])
        pg.close()
    b.close()
cur = api("GET", "/api/sa/clients/1/business")
api("PUT", "/api/sa/clients/1/business", {"version": cur["version"], "values": {k: orig[k] or "" for k in ("city", "contactEmail", "contactPhone")}, "reason": "QA: put back"})
print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}")
sys.exit(1 if fails else 0)
