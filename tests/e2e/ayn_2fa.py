"""Ayn two-step sign-in in the browser: password → QR set-up → recovery codes → Ayn; then password → code.
Needs the API on :5301 (RateLimiting__AuthPermitLimit=500) and Ayn on :5180 (VITE_DATA_SOURCE=api).
Reset first: dotnet PosApi.dll --reset-admin-2fa admin@possa.local"""
import base64, hashlib, hmac, re, struct, sys, time
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
EMAIL, PW = "admin@possa.local", "Script@2026"
fails = []
def check(n, ok, d=""):
    print(("PASS " if ok else "FAIL ") + n + ("" if ok else f" → {d}")); ok or fails.append(n)
def totp(secret, step=None):
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8)); step = int(time.time() // 30) if step is None else step
    h = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest(); o = h[-1] & 15
    return "%06d" % ((struct.unpack(">I", h[o:o + 4])[0] & 0x7fffffff) % 1000000)

def password_step(pg):
    pg.goto(U); pg.wait_for_timeout(1500)
    pg.locator("input[autocomplete=username]").fill(EMAIL); pg.locator("input[type=password]").fill(PW)
    pg.get_by_role("button", name=re.compile("Continue")).click(); pg.wait_for_timeout(1500)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, name in [(1440, 900, "desktop"), (390, 844, "phone")]:
        pg = b.new_page(viewport={"width": w, "height": h})
        if name == "phone":
            pg.goto(U); pg.evaluate("localStorage.clear()")
        password_step(pg)
        if pg.get_by_test_id("enroll").count():
            check(f"{name}: first sign-in shows the QR set-up", pg.locator("img[alt^='QR code']").is_visible())
            pg.get_by_text("Can't scan?").click()
            secret = re.sub(r"\s", "", pg.locator("details code").inner_text())
            pg.screenshot(path=f"/tmp/ayn-2fa-enroll-{name}.png")
            pg.get_by_test_id("totp-code").fill("000000"); pg.get_by_role("button", name="Confirm and sign in").click(); pg.wait_for_timeout(800)
            check(f"{name}: a wrong code is refused", "not correct" in pg.inner_text("body"))
            pg.get_by_test_id("totp-code").fill(totp(secret)); pg.get_by_role("button", name="Confirm and sign in").click(); pg.wait_for_timeout(1500)
            codes = pg.get_by_test_id("recovery-codes")
            check(f"{name}: 10 recovery codes shown", codes.count() == 1 and codes.locator("li").count() == 10)
            pg.screenshot(path=f"/tmp/ayn-2fa-recovery-{name}.png")
            pg.get_by_role("button", name=re.compile("I saved them")).click(); pg.wait_for_timeout(2500)
            check(f"{name}: signed in after set-up", "Welcome back" not in pg.inner_text("body"))
            open("/tmp/ayn-secret", "w").write(secret)
        else:
            secret = open("/tmp/ayn-secret").read().strip()
            check(f"{name}: later sign-ins ask only for the code", pg.get_by_text("Authenticator code").count() == 1 and pg.get_by_test_id("enroll").count() == 0)
            pg.screenshot(path=f"/tmp/ayn-2fa-verify-{name}.png")
            time.sleep(31 - time.time() % 30)   # a fresh code (the same one is refused twice)
            pg.get_by_test_id("totp-code").fill(totp(secret)); pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)
            check(f"{name}: signed in with the code", "Authenticator code" not in pg.inner_text("body"))
        pg.goto(U.rstrip("/") + "/#/superadmin/settings"); pg.wait_for_timeout(2500)
        body = pg.inner_text("body")
        check(f"{name}: administrators list shows owner, method and authenticator", "owner" in body.lower() and "signs in with" in body.lower() and "authenticator" in body.lower(), body[:200])
        pg.screenshot(path=f"/tmp/ayn-2fa-admins-{name}.png", full_page=True)
        pg.close()
    b.close()
print("\nALL PASS" if not fails else f"\n{len(fails)} FAILED"); sys.exit(1 if fails else 0)
