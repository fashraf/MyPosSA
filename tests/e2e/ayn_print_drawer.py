"""Ayn → Orders & printing: bill print time on the till, failures in red with the reason, the cash drawer per order,
"no sale" openings, the step bars and the API calls (with SQL) behind one order. Desktop and phone.
Needs API :5301 with orders from MyPosAPI tests/orders/e2e_print_drawer_log.py, Ayn :5180 (VITE_DATA_SOURCE=api)."""
import base64, hashlib, hmac, os, re, struct, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ayn_login import ayn_token
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
fails = []
def check(n, ok, d=""):
    print(("PASS " if ok else "FAIL ") + n + ("" if ok else f" → {d}")); ok or fails.append(n)
def code(secret):
    time.sleep(31 - time.time() % 30)
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8))
    h = hmac.new(key, struct.pack(">Q", int(time.time() // 30)), hashlib.sha1).digest(); o = h[-1] & 15
    return "%06d" % ((struct.unpack(">I", h[o:o + 4])[0] & 0x7fffffff) % 1000000)

ayn_token()
secret = open("/tmp/ayn-totp-admin@possa.local").read().strip()
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, name in [(1440, 900, "desktop"), (390, 844, "phone")]:
        pg = b.new_page(viewport={"width": w, "height": h})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(U); pg.wait_for_timeout(1500)
        pg.locator("input[autocomplete=username]").fill("admin@possa.local"); pg.locator("input[type=password]").fill("Script@2026")
        pg.get_by_role("button", name=re.compile("Continue")).click(); pg.wait_for_timeout(1200)
        pg.get_by_test_id("totp-code").fill(code(secret)); pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)
        pg.goto(U.rstrip("/") + "/#/superadmin/orders/speed"); pg.wait_for_timeout(3500)
        body = pg.inner_text("body")
        check(f"{name}: bill print card (on the till)", "Bill print (on the till)" in body and "under 1 s" in body, body[:400])
        check(f"{name}: cash drawer card", "Cash drawer" in body and "without a sale" in body)
        check(f"{name}: slow reason explained", "sending to the printer" in body.lower())
        check(f"{name}: 'no sale' openings listed", "Cash drawer opened without a sale" in body and "No sale (button)" in body)
        check(f"{name}: a failed drawer shows red", pg.locator("text=failed").count() >= 1)
        pg.screenshot(path=f"/tmp/ayn-print-{name}.png", full_page=True)
        # Open the order whose first print failed (it has a retry).
        row = pg.locator("tr", has_text="failed first").first
        if row.count() == 0:
            row = pg.locator("tbody tr").first
        row.click(); pg.wait_for_timeout(800)
        exp = pg.inner_text("body")
        check(f"{name}: order shows each print and the drawer, failure with its reason", "Out of paper" in exp and "Cash drawer" in exp and pg.get_by_test_id("device-event").count() >= 2, exp[-600:])
        check(f"{name}: step bars", "Draw receipt" in exp or "App printing" in exp)
        pg.get_by_test_id("load-calls").first.click(); pg.wait_for_timeout(1500)
        calls = pg.get_by_test_id("order-calls")
        check(f"{name}: API calls behind the order with their timings", calls.count() == 1 and "/api/sales" in calls.inner_text())
        calls.locator("summary").first.click(); pg.wait_for_timeout(300)
        check(f"{name}: SQL of a call shown", calls.locator("code").count() >= 1)
        pg.screenshot(path=f"/tmp/ayn-print-order-{name}.png", full_page=True)
        check(f"{name}: no page errors", not errors, errors[:2])
        pg.close()
    b.close()
print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}")
sys.exit(1 if fails else 0)
