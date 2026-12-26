"""Ayn → Administrators: Edit (details + new password) → Review changes → Confirm and update; Make owner shown to
the owner; no Google sign-in. API :5301 (RateLimiting__AuthPermitLimit=500), Ayn :5180 (VITE_DATA_SOURCE=api)."""
import base64, hashlib, hmac, os, re, struct, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ayn_login import ayn_token
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
fails = []
def check(n, ok, d=""):
    print(("PASS " if ok else "FAIL ") + n + ("" if ok else f" → {d}")); ok or fails.append(n)
def code(secret):
    time.sleep(31 - time.time() % 30)   # a fresh code: each one works once
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8))
    h = hmac.new(key, struct.pack(">Q", int(time.time() // 30)), hashlib.sha1).digest(); o = h[-1] & 15
    return "%06d" % ((struct.unpack(">I", h[o:o + 4])[0] & 0x7fffffff) % 1000000)

ayn_token()   # makes sure the account has its authenticator (key kept by the helper)
secret = open("/tmp/ayn-totp-admin@possa.local").read().strip()
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, name in [(1440, 900, "desktop"), (390, 844, "phone")]:
        pg = b.new_page(viewport={"width": w, "height": h})
        pg.goto(U); pg.wait_for_timeout(1500)
        check(f"{name}: no Google button", pg.get_by_test_id("google-signin").count() == 0 and "Sign in with Google" not in pg.inner_text("body"))
        pg.locator("input[autocomplete=username]").fill("admin@possa.local"); pg.locator("input[type=password]").fill("Script@2026")
        pg.get_by_role("button", name=re.compile("Continue")).click(); pg.wait_for_timeout(1200)
        pg.get_by_test_id("totp-code").fill(code(secret)); pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)
        pg.goto(U.rstrip("/") + "/#/superadmin/settings"); pg.wait_for_timeout(2500)
        body = pg.inner_text("body").lower()
        check(f"{name}: Edit and Make owner offered to the owner", "make owner" in body and pg.locator("[data-testid^=edit-]").count() >= 1)
        target = pg.locator("tr", has_text="mutaf").first if pg.locator("tr", has_text="mutaf").count() else None
        rows = pg.locator("[data-testid^=edit-]")
        rows.nth(rows.count() - 1).click(); pg.wait_for_timeout(600)
        old = pg.get_by_test_id("edit-name").input_value()
        check(f"{name}: Review is off until something changes", pg.get_by_test_id("admin-edit-review").is_disabled())
        pg.get_by_test_id("edit-name").fill(old + " X"); pg.get_by_test_id("edit-password").fill("short")
        check(f"{name}: a weak password blocks Review", pg.get_by_test_id("admin-edit-review").is_disabled())
        pg.get_by_test_id("edit-password").fill("Better2026pass")
        pg.get_by_test_id("admin-edit-review").click(); pg.wait_for_timeout(400)
        summary = pg.get_by_test_id("admin-edit-summary").inner_text()
        check(f"{name}: confirmation lists name and password", "Name" in summary and "Password" in summary and "Better2026pass" not in summary, summary)
        pg.screenshot(path=f"/tmp/ayn-edit-confirm-{name}.png")
        pg.get_by_test_id("admin-edit-confirm").click(); pg.wait_for_timeout(1500)
        pg.screenshot(path=f"/tmp/ayn-edit-after-{name}.png")
        check(f"{name}: saved and listed", (old + " X") in pg.inner_text("body"), pg.inner_text("body")[:300])
        # put the name back
        rows = pg.locator("[data-testid^=edit-]"); rows.nth(rows.count() - 1).click(); pg.wait_for_timeout(500)
        pg.get_by_test_id("edit-name").fill(old); pg.get_by_test_id("admin-edit-review").click(); pg.get_by_test_id("admin-edit-confirm").click(); pg.wait_for_timeout(1200)
        pg.close()
    b.close()
print("\nALL PASS" if not fails else f"\n{len(fails)} FAILED"); sys.exit(1 if fails else 0)
