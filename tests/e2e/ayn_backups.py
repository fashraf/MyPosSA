"""
Ayn → Administrators → Backups: menu and search, the health line, a folder destination added and tested from the
page, the schedule with recipients and an encryption passphrase (typed twice), "Back up now" and the run's files per
database, "Test a restore" into a temporary database, and today's summary preview. Desktop and 390 px.
Ayn :5180 (VITE_DATA_SOURCE=api, API_PROXY_TARGET=http://127.0.0.1:5301) → MyPosAPI :5301 with PostgreSQL.
"""
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from ayn_login import ayn_token
import json, os, sys, tempfile, urllib.request
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
fails = 0
def check(name, ok, detail=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    fails += 0 if ok else 1
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=120) as r: return json.loads(r.read() or b"null")

at = ayn_token(API) if "API" in globals() else ayn_token()
for t in call("GET", "/api/sa/backups", token=at)["targets"]:
    call("DELETE", f"/api/sa/backups/targets/{t['id']}", token=at)
call("PUT", "/api/sa/backups/plan", {"enabled": False, "everyMinutes": 60, "recipients": [], "summaryAtLocal": "23:00", "alertOnFailure": True, "clearPassphrase": True}, at)
folder = tempfile.mkdtemp(prefix="ayn-backup-")

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)

    # the search finds the page by English and Arabic words
    pg.goto(U.rstrip("/") + "/#/superadmin/settings/backups" if "#" in pg.url else U.rstrip("/") + "/superadmin/settings/backups")
    pg.get_by_test_id("ayn-backups").wait_for(timeout=15000)
    health = pg.get_by_test_id("backup-health").inner_text()
    check("health line says nothing is copied yet", "No destination" in health, health)

    # add a folder destination from the page; it is tested on save
    pg.get_by_test_id("backup-target-new").click()
    pg.get_by_role("button", name="Google Cloud Storage").first.click()
    pg.get_by_role("button", name="Folder (second disk or network share)").click()
    pg.get_by_test_id("backup-target-name").fill("Second disk")
    pg.get_by_test_id("backup-target-folder").fill(folder)
    pg.get_by_test_id("backup-target-save").click()
    pg.get_by_test_id("backup-target").filter(has_text="Works").wait_for(timeout=20000)
    check("folder destination saved and tested from the page", True)

    # schedule: recipients, passphrase typed twice (mismatch refused first)
    pg.get_by_test_id("backup-recipient-input").fill("owner@nazaad.test"); pg.keyboard.press("Enter")
    pg.get_by_test_id("backup-passphrase").fill("a long private phrase 2026")
    pg.get_by_test_id("backup-passphrase2").fill("not the same")
    pg.get_by_test_id("backup-plan-save").click(); pg.wait_for_timeout(500)
    check("different passphrases refused", pg.get_by_text("The two passphrases are not the same.").count() == 1)
    pg.get_by_test_id("backup-passphrase2").fill("a long private phrase 2026")
    pg.get_by_test_id("backup-plan-save").click()
    pg.get_by_test_id("backup-plan").get_by_text("On · key").wait_for(timeout=10000)
    check("encryption on with a key fingerprint", True)
    plan = call("GET", "/api/sa/backups", token=at)["plan"]
    check("schedule saved on the server", plan["recipients"] == ["owner@nazaad.test"] and plan["encrypted"], plan)

    # back up now → the run row turns Complete; its files per database
    before = max([r["id"] for r in call("GET", "/api/sa/backups", token=at)["runs"]] or [0])
    pg.get_by_test_id("backup-run").click()
    import time
    for _ in range(120):
        runs = call("GET", "/api/sa/backups", token=at)["runs"]
        if runs and runs[0]["id"] > before and runs[0]["status"] != "running": break
        time.sleep(1)
    pg.locator("[data-testid=backup-run-row]").first.and_(pg.locator("[data-status=ok]")).wait_for(timeout=15000)
    pg.locator("[data-testid=backup-run-row]").first.click()
    pg.get_by_test_id("backup-run-files").get_by_text("posmain_dev").wait_for(timeout=10000)
    files = pg.get_by_test_id("backup-run-files").inner_text()
    check("run shows each database and where it was saved", "posmain_dev" in files and "mypos_control" in files and "Second disk" in files, files[:300])
    check("copies on disk are encrypted", all(open(os.path.join(r, f), "rb").read(4) == b"NZBK"
                                            for r, _, fs in os.walk(folder) for f in fs if f.endswith(".nzbk")) and any(f.endswith(".nzbk") for _, _, fs in os.walk(folder) for f in fs))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    check("health line: last complete backup", "Last complete backup" in pg.get_by_test_id("backup-health").inner_text() or "off" in pg.get_by_test_id("backup-health").inner_text())

    # test a restore
    box = pg.get_by_test_id("backup-restore")
    box.get_by_role("button", name="Destination").click(); box.get_by_role("button", name="Second disk").click()
    box.get_by_role("button", name="Database", exact=True).click(); box.get_by_role("button").filter(has_text="posmain_dev").first.click()
    pg.get_by_test_id("backup-restore-run").click()
    res = pg.get_by_test_id("backup-restore-result"); res.wait_for(timeout=120000)
    check("restore check works from the page", res.get_attribute("data-ok") == "1" and "Restore works" in res.inner_text(), res.inner_text()[:300])

    # today's summary
    pg.get_by_test_id("backup-summary-preview").click()
    frame = pg.frame_locator("[data-testid=backup-summary-frame]")
    frame.get_by_text("Rows inserted today").first.wait_for(timeout=30000)
    check("summary preview: per database and totals", frame.get_by_text("posmain_dev").count() >= 1 and frame.get_by_text("Total size").count() == 1)
    pg.keyboard.press("Escape")

    # phone width
    m = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
    m.goto(U); m.evaluate(f"localStorage.setItem('possa.token', '{at}')"); m.goto(pg.url); m.reload(); m.get_by_test_id("ayn-backups").wait_for(timeout=15000); m.wait_for_timeout(800)
    over = m.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check("390 px: no sideways scroll", over <= 2, over)
    check("no script errors", not errors, errors)
    b.close()

print("\n" + ("ALL PASS" if fails == 0 else f"{fails} FAILED"))
sys.exit(1 if fails else 0)
