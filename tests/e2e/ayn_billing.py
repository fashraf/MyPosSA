"""
Ayn → Billing in the browser (Ayn :5180 VITE_DATA_SOURCE=api → MyPosAPI :5301).
Moyasar keys (secret never shown back), plans matrix and price change with history, coupon, reminders (new rule,
run now), clients needing attention, and a client page: warning strip, Subscription tab, discount, extra days.
"""
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from ayn_login import ayn_token
import json, sys, time, urllib.request, uuid
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    if not ok: fails.append(name)
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read() or b"null")
at = ayn_token(API) if "API" in globals() else ayn_token()
past = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - 2 * 86400))
call("POST", "/api/sa/billing/clients/2/plan", {"plan": "Basic", "cycle": "monthly", "endsUtc": past, "reason": "QA expired for Ayn"}, at)
SK = "sk_test_" + uuid.uuid4().hex

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)

    pg.goto(U + "#/superadmin/billing/settings"); pg.wait_for_selector("[data-testid=billing-settings]", timeout=20000)
    pg.get_by_test_id("moyasar-secret").fill(SK); pg.get_by_test_id("billing-save").click(); pg.wait_for_timeout(1500)
    state = pg.get_by_test_id("moyasar-state").inner_text()
    check("Moyasar connected; only the last 4 characters shown", "Connected" in state and SK[-4:] in state and SK not in pg.content(), state)

    pg.goto(U + "#/superadmin/billing/plans"); pg.wait_for_selector("[data-testid=plan-matrix]", timeout=20000); pg.wait_for_timeout(800)
    m = pg.get_by_test_id("plan-matrix").inner_text()
    check("plans matrix: Free, Basic, Management with prices", all(x in m for x in ("Free", "Basic", "Management", "59 SAR/mo", "99 SAR/mo")), m[:200])
    pg.get_by_test_id("edit-Basic").click(); pg.get_by_test_id("plan-monthly").fill("64"); pg.get_by_test_id("plan-save").click(); pg.wait_for_timeout(1500)
    check("Basic price changed to 64", "64 SAR/mo" in pg.get_by_test_id("plan-matrix").inner_text())
    pg.get_by_test_id("edit-Basic").click(); pg.wait_for_timeout(300)
    check("price history kept", "Price history" in pg.get_by_test_id("plan-editor").inner_text())
    pg.get_by_test_id("plan-monthly").fill("59"); pg.get_by_test_id("plan-save").click(); pg.wait_for_timeout(1200)

    code = "AYN" + uuid.uuid4().hex[:5].upper()
    pg.goto(U + "#/superadmin/billing/coupons"); pg.wait_for_timeout(1500)
    pg.get_by_test_id("coupon-new").click(); pg.get_by_test_id("coupon-code").fill(code); pg.get_by_test_id("coupon-value").fill("15"); pg.get_by_test_id("coupon-save").click(); pg.wait_for_timeout(1500)
    check("coupon created", code in pg.locator("body").inner_text())

    pg.goto(U + "#/superadmin/billing/reminders"); pg.wait_for_selector("[data-testid=reminders]", timeout=20000); pg.wait_for_timeout(800)
    before = pg.locator("[data-testid=reminders] tbody tr").count()
    pg.get_by_test_id("rule-new").click()
    pg.get_by_test_id("rule-offset").fill("14"); pg.get_by_test_id("rule-title-en").fill("Two weeks left"); pg.get_by_test_id("rule-title-ar").fill("باقٍ أسبوعان")
    pg.get_by_test_id("rule-body-en").fill("{business}: {plan} ends on {date}."); pg.get_by_test_id("rule-body-ar").fill("{business}: تنتهي {plan} في {date}.")
    pg.get_by_test_id("rule-save").click(); pg.wait_for_timeout(1500)
    check("new reminder saved", pg.locator("body").inner_text().count("Two weeks left") >= 1)
    pg.get_by_test_id("rules-run").click(); pg.wait_for_timeout(2500)
    check("run now reports what was sent", "reminder(s) sent" in pg.locator("body").inner_text())

    pg.goto(U + "#/superadmin/billing"); pg.wait_for_timeout(2500)
    check("clients needing attention listed", "Need attention" in pg.locator("body").inner_text() and pg.locator("tbody tr").count() >= 1)
    pg.screenshot(path="/tmp/ayn_billing_clients.png", full_page=True)

    pg.goto(U + "#/superadmin/clients/2"); pg.wait_for_selector("[data-testid=client-sub-strip]", timeout=20000)
    check("client page: red strip says the subscription ended", pg.get_by_test_id("client-sub-strip").get_attribute("data-warning") == "expired" and "No new shifts" in pg.get_by_test_id("client-sub-strip").inner_text())
    pg.get_by_test_id("client-sub-strip").click(); pg.wait_for_selector("[data-testid=client-subscription]", timeout=20000); pg.wait_for_timeout(800)
    pg.get_by_text("% off", exact=True).first.click(); pg.get_by_test_id("disc-pct").fill("10"); pg.get_by_test_id("disc-save").click(); pg.wait_for_timeout(1500)
    s = call("GET", "/api/sa/billing/clients/2", token=at)["state"]
    check("10% discount saved for the client", s.get("discountPct") == 10, s.get("discountPct"))
    pg.get_by_test_id("days-n").fill("5"); pg.get_by_test_id("days-reason").fill("QA goodwill"); pg.get_by_test_id("days-save").click(); pg.wait_for_timeout(1500)
    pg.screenshot(path="/tmp/ayn_client_sub.png", full_page=True)
    check("extra days recorded in history", "5 free days added" in pg.get_by_test_id("client-subscription").inner_text())
    check("no page errors", not errs, errs)
    b.close()

call("PUT", "/api/sa/billing/clients/2/discount", {"note": "QA reset"}, at)
call("POST", "/api/sa/billing/clients/2/plan", {"plan": "Management", "trial": True, "reason": "QA reset"}, at)
print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}"); sys.exit(1 if fails else 0)
