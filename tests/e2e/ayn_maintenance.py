"""Ayn → Maintenance: Type features, Plan features, Feature lookup and Devices load real data and save it.
Needs API :5301 and Ayn :5180 (VITE_DATA_SOURCE=api). Desktop."""
import base64, hashlib, hmac, os, re, struct, sys, time, json, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ayn_login import ayn_token
from playwright.sync_api import sync_playwright

U = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/").rstrip("/")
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
before = api("GET", "/api/sa/features/by-type")["Café"]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900}); errors = []; failed = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("response", lambda r: failed.append(f"{r.status} {r.url}") if "/api/" in r.url and r.status >= 400 and not r.url.endswith("/logo") else None)
    pg.goto(U + "/"); pg.wait_for_timeout(1500)
    pg.locator("input[autocomplete=username]").fill("admin@possa.local"); pg.locator("input[type=password]").fill("Script@2026")
    pg.get_by_role("button", name=re.compile("Continue")).click(); pg.wait_for_timeout(1200)
    pg.get_by_test_id("totp-code").fill(code(secret)); pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)

    # Type features
    pg.goto(U + "/#/superadmin/maintenance/features"); pg.wait_for_timeout(3000)
    body = pg.inner_text("main")
    check("Type features: screens load for Restaurant", "Kitchen" in body and "screens on for Restaurant" in body, body[:300])
    pg.get_by_role("combobox").first.click() if pg.get_by_role("combobox").count() else None
    pg.keyboard.press("Escape")
    pg.evaluate("() => {}")
    # Switch to Café via the select's text input
    sel = pg.locator("text=Business type").first
    pg.locator("button", has_text="Kitchen").first.click(); pg.wait_for_timeout(300)
    check("Type features: a change can be saved", pg.get_by_test_id("type-save").is_enabled())
    pg.get_by_test_id("type-save").click(); pg.wait_for_timeout(1500)
    after = api("GET", "/api/sa/features/by-type")["Restaurant"]
    check("Type features: saved to the server (Kitchen off for Restaurant)", "kitchen" not in after, after)
    pg.screenshot(path="/tmp/ayn-type-features.png", full_page=True)
    api("PUT", "/api/sa/features/types/Restaurant", {"features": [k for k in after if k in ("kitchen","collection","restaurant","catalog","inventory","ingredients","vendors","customers","discounts","finance","zatca","bills","devices")] + ["kitchen"]})

    # Plan features
    pg.goto(U + "/#/superadmin/maintenance/plans"); pg.wait_for_timeout(3000)
    body = pg.inner_text("main")
    check("Plan features: plans, features, limits and price load", "Limits and billing" in body and "Users" in body and "/ month" in body or "Free" in body, body[:400])
    pg.screenshot(path="/tmp/ayn-plan-features.png", full_page=True)

    # Feature lookup
    pg.goto(U + "/#/superadmin/maintenance/lookup"); pg.wait_for_timeout(3000)
    rows = pg.locator("tbody tr").count()
    check("Feature lookup: rows for Kitchen across types and plans", rows >= 3, rows)
    pg.screenshot(path="/tmp/ayn-lookup.png", full_page=True)

    # Devices
    serial = f"UI{int(time.time())}"
    pg.goto(U + "/#/superadmin/maintenance/devices"); pg.wait_for_timeout(3000)
    check("Devices: register loads (no error)", "Something went wrong" not in pg.inner_text("main") and not [f for f in failed if "/devices" in f], failed)
    pg.get_by_role("button", name=re.compile("Add")).first.click(); pg.wait_for_timeout(800)
    pg.get_by_placeholder("SU8A2F19C4B7").fill(serial)
    pg.locator("label:has-text('Model') input, input[placeholder='V2 Pro']").first.fill("Swan 1")
    pg.get_by_role("button", name=re.compile("^(Save|Add device|Save device)")).last.click(); pg.wait_for_timeout(1800)
    lst = api("GET", "/api/sa/devices")
    check("Devices: added on the server", any(d["serial"] == serial for d in lst), [d["serial"] for d in lst][:5])
    pg.screenshot(path="/tmp/ayn-devices.png", full_page=True)
    dev = next((d for d in lst if d["serial"] == serial), None)
    if dev: api("POST", f"/api/sa/devices/{dev['id']}/status", {"to": "retired", "reason": "QA browser test"})
    check("no failed API calls", not failed, failed[:4])
    check("no page errors", not errors, errors[:2])
    b.close()
print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}")
sys.exit(1 if fails else 0)
