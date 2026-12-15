"""
Ayn: payments dashboard (paid / processing / failed / cancelled, why, whose side, quick fix), the reason card in a
payment, the payments card on the overview, the menu in sections with "Find in menu" (typos and Arabic), and the
search (Ctrl+K) opening a subscription invoice by its number. Ayn :5180 api mode → MyPosAPI :5301.
Needs at least one failed payment on the server (tests/billing/e2e_payment_diagnosis.py in MyPosAPI makes some).
"""
import json, sys, urllib.request
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    if not ok: fails.append(name)
req = urllib.request.Request(API + "/api/sa/auth/login", method="POST", data=json.dumps({"email": "admin@possa.local", "password": "Script@2026", "otp": "1234"}).encode(), headers={"Content-Type": "application/json"})
at = json.loads(urllib.request.urlopen(req, timeout=60).read())["accessToken"]
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)

    pg.goto(U + "#/superadmin/billing/invoices"); pg.wait_for_selector("[data-testid=payments-dashboard]", timeout=20000); pg.wait_for_timeout(1500)
    text = pg.locator("[data-testid=payments-dashboard]").inner_text()
    check("dashboard shows paid / processing / failed / cancelled", all(w in text for w in ["Paid", "Processing", "Failed", "Cancelled", "Success rate"]), text[:200])
    check("why payments fail lists reasons with whose side", pg.locator("[data-testid=payments-reasons] [data-side]").count() > 0)
    rows = pg.locator("[data-testid=payments-attention] tbody tr")
    if rows.count() and "Nothing" not in rows.first.inner_text():
        rows.first.click(); pg.wait_for_selector("[data-testid=payment-drawer]", timeout=10000); pg.wait_for_timeout(600)
        card = pg.locator("[data-testid=diagnosis-card]")
        check("a failed payment explains why, whose side and the quick fix", card.count() == 1 and "Quick fix" in card.inner_text() and "Why" in card.inner_text())
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=15000) as dl:
        pg.locator("[data-testid=payments-csv]").click()
    check("CSV export downloads", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

    pg.goto(U + "#/superadmin"); pg.wait_for_selector("[data-testid=overview-payments]", timeout=20000); pg.wait_for_timeout(1500)
    check("overview has the payments card", "paid" in pg.locator("[data-testid=overview-payments]").inner_text())
    sections = pg.locator("aside:visible [data-section]").evaluate_all("e => e.map(x => x.dataset.section)")
    check("menu is in sections", sections[:3] == ["Home", "Clients", "Money"] and "Compliance" in sections and "Settings" in sections, sections)
    f = pg.locator("aside:visible [data-testid=menu-filter] input")
    for q, want in [("zatka", "/superadmin/zatca"), ("مدفوعات", "/superadmin/billing/invoices"), ("moyasar", "/superadmin/billing/settings"), ("coupn", "/superadmin/billing/coupons")]:
        f.fill(q); pg.wait_for_timeout(200)
        hits = pg.locator("aside:visible [data-hit]").evaluate_all("e => e.map(x => x.dataset.hit)")
        check(f"find in menu: {q}", hits[:1] == [want], hits)
    f.fill("zatka"); f.press("Enter"); pg.wait_for_timeout(600)
    check("Enter opens the first match", pg.url.endswith("#/superadmin/zatca"), pg.url)

    pg.goto(U + "#/superadmin/billing/invoices"); pg.wait_for_selector("[data-testid=payments-dashboard]", timeout=20000); pg.wait_for_timeout(800)
    first = pg.locator("[data-testid=payments-dashboard] table").last.locator("tbody tr").first.locator("td").first.inner_text().strip()
    pg.keyboard.press("Control+k"); pg.wait_for_timeout(300); pg.keyboard.type(first); pg.wait_for_timeout(1200)
    check("search: a number offers the subscription invoice first", f"Subscription invoice {first}" in pg.locator("[role=option]").first.inner_text())
    pg.keyboard.press("Enter")
    try: pg.wait_for_selector("[data-testid=payment-drawer]", timeout=8000); check("search opens the payment", True)
    except Exception as e: check("search opens the payment", False, e)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    pg.keyboard.press("Control+k"); pg.wait_for_timeout(300); pg.keyboard.type("payment failed"); pg.wait_for_timeout(900)
    check("search: 'payment failed' → payments dashboard", "Payments dashboard" in pg.locator("[role=option]").first.inner_text())

    pg.set_viewport_size({"width": 360, "height": 720}); pg.goto(U + "#/superadmin/billing/invoices"); pg.wait_for_selector("[data-testid=payments-dashboard]"); pg.wait_for_timeout(1200)
    check("phone: no sideways scroll", pg.evaluate("document.documentElement.scrollWidth") <= 362)
    b.close()
check("no script errors", not errors, errors)
print("ALL PASS" if not fails else f"{len(fails)} FAILED")
sys.exit(1 if fails else 0)
