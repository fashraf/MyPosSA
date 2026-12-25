"""
Ayn → AI menu import, in the browser (Ayn :5180 with VITE_DATA_SOURCE=api → MyPosAPI :5301; SMTP sink on :1025 → /tmp/mailsink).
Settings and prices save; the dashboard shows cards and the upload table; a row opens the inspection drawer (file,
extracted items, corrections); a client's Menu import tab shows the allowance, adds items by hand on the client's
behalf, and deletes the menu with an emailed code. Run after the API e2e (tests/menu_ai) so there is data.
"""
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from ayn_login import ayn_token
import glob, json, random, re, sys, time, urllib.request
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
n = random.randint(1000, 9999)
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    if not ok: fails.append(name)
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read() or b"null")

at = ayn_token(API) if "API" in globals() else ayn_token()
call("PUT", "/api/sa/ai-menu/clients/2", {"enabled": True}, at)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)

    pg.goto(U + "#/superadmin/client-settings/ai"); pg.wait_for_selector("[data-testid=ai-menu-settings]", timeout=20000)
    pg.locator("[data-testid=cfg-max]").fill("12"); pg.get_by_test_id("cfg-save").click(); pg.wait_for_timeout(1200)
    check("settings saved", call("GET", "/api/sa/ai-menu/config", token=at)["config"]["maxUploads"] == 12)
    check("price table shown", pg.get_by_test_id("ai-pricing").locator("tbody tr").count() >= 3)
    pg.screenshot(path="/tmp/ayn_ai_settings.png", full_page=True)

    pg.goto(U + "#/superadmin/ai-menu"); pg.wait_for_selector("[data-testid=ai-stats]", timeout=30000); pg.wait_for_timeout(1500)
    stats = pg.get_by_test_id("ai-stats").inner_text()
    check("dashboard cards: files, cost, accuracy", "Files read" in stats and "Claude cost" in stats and "Accuracy" in stats, stats[:200])
    rows = pg.locator("[data-testid=ai-menu-dashboard] tbody tr")
    check("upload table has rows", rows.count() > 0, rows.count())
    pg.screenshot(path="/tmp/ayn_ai_dashboard.png", full_page=True)
    pg.get_by_test_id("failed-only").check(); pg.wait_for_timeout(1500)
    pg.get_by_test_id("failed-only").uncheck(); pg.wait_for_timeout(1500)
    rows.first.click(); pg.wait_for_selector("[data-testid=upload-detail]", timeout=20000); pg.wait_for_timeout(1500)
    check("detail drawer: file and extracted items", pg.get_by_test_id("upload-file").count() == 1 and pg.get_by_test_id("extracted-items").locator("tbody tr").count() > 0)
    pg.screenshot(path="/tmp/ayn_ai_detail.png", full_page=True)
    pg.keyboard.press("Escape")

    pg.goto(U + "#/superadmin/clients/2"); pg.wait_for_timeout(3000)
    pg.locator("[data-tab='Menu import']").first.click(); pg.wait_for_selector("[data-testid=client-menu-import]", timeout=20000)
    check("client tab shows the allowance", "/ 12" in pg.get_by_test_id("client-allowance").inner_text(), pg.get_by_test_id("client-allowance").inner_text())
    pg.get_by_test_id("ayn-manual").click(); pg.wait_for_selector("[data-testid=ayn-review]")
    row = pg.get_by_test_id("ayn-row").first
    row.locator("[data-field=nameEn]").fill(f"Ayn tea {n}"); row.locator("[data-field=nameAr]").fill(f"شاي عين {n}"); row.locator("[data-field=price]").fill("6")
    pg.get_by_test_id("ayn-confirm").click(); pg.wait_for_timeout(2500)
    hist = pg.get_by_test_id("client-menu-import").inner_text()
    check("added by hand on the client's behalf; shown in Imports", "1 added" in hist, hist[-300:])

    # Delete the menu: reason → code by email → delete
    pg.wait_for_selector("[data-testid=delete-summary]", timeout=20000)
    pg.get_by_test_id("delete-reason").fill("QA: start the menu again")
    before = set(glob.glob("/tmp/mailsink/*.eml"))
    pg.get_by_test_id("delete-ask").click(); pg.wait_for_selector("[data-testid=delete-code]", timeout=20000); time.sleep(1.2)
    mails = sorted(set(glob.glob("/tmp/mailsink/*.eml")) - before)
    code = re.search(rb"letter-spacing:6px\"><b>(\d{6})</b>", open(mails[-1], "rb").read()).group(1).decode() if mails else ""
    check("code emailed", len(code) == 6, mails)
    pg.get_by_test_id("delete-code").fill(code); pg.get_by_test_id("delete-run").click(); pg.wait_for_timeout(2500)
    check("menu archived and the result shown", "Archived" in pg.get_by_test_id("delete-menu").inner_text(), pg.get_by_test_id("delete-menu").inner_text()[-300:])
    pg.screenshot(path="/tmp/ayn_ai_client.png", full_page=True)
    check("no page errors", not errs, errs)
    b.close()

print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}"); sys.exit(1 if fails else 0)
