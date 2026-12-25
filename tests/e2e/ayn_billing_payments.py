"""
Ayn → Billing, payments (Ayn :5180 api mode → MyPosAPI :5301 with MOYASAR_BASE_URL=:5393; a fake Moyasar runs here).
Moyasar & rules: a cut-short key is refused, a key Moyasar refuses is reported at once, Test connection, payment
methods (cards with mada/Visa/Mastercard, Apple Pay with its domain file, STC Pay). Payments: a paid invoice opens a
drawer with our invoice and receipt numbers, Moyasar's ids, the bank reference and every step. Payment log: errors.
"""
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from ayn_login import ayn_token
import base64, json, sys, threading, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
SK = "sk_test_" + uuid.uuid4().hex
PK = "pk_test_" + uuid.uuid4().hex
payments = {}
class Fake(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        out = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(out)
    def do_GET(self):
        if self.headers.get("Authorization") != "Basic " + base64.b64encode((SK + ":").encode()).decode(): return self._send(401, {"type": "authentication_error", "message": "Invalid authorization credentials"})
        path = self.path.split("?")[0]
        if path == "/v1/payments": return self._send(200, {"payments": []})
        pid = path.rsplit("/", 1)[-1]
        self._send(200, payments[pid]) if pid in payments else self._send(404, {"message": "Object not found"})
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(("127.0.0.1", 5393), Fake).serve_forever, daemon=True).start()

fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    if not ok: fails.append(name)
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read() or b"null")
at = ayn_token(API) if "API" in globals() else ayn_token()
call("PUT", "/api/sa/billing/settings", {"config": {"trialDays": 15, "graceHours": 24, "keepPriceDays": 7, "publishableKey": PK, "returnBaseUrl": "https://pos.example.sa", "checkoutMode": "form",
     "methods": ["creditcard"], "networks": ["mada"]}, "clearSecret": True}, at)

# a paid mada payment for client 1, made the way POSMAIN does it
call("POST", "/api/sa/billing/clients/1/plan", {"plan": "Free", "reason": "QA Ayn payments"}, at)
l = call("POST", "/api/auth/login", {"identifier": "khalid@najd.sa", "password": "Nazad@1234"})
ct = call("POST", "/api/auth/verify", {"challengeId": l["challengeId"], "code": "1234"})["accessToken"]

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)
    pg.goto(U + "#/superadmin/billing/settings"); pg.wait_for_selector("[data-testid=billing-settings]", timeout=20000); pg.wait_for_timeout(800)

    pg.get_by_test_id("moyasar-secret").fill("sk_test_abc"); pg.get_by_test_id("billing-save").click(); pg.wait_for_timeout(1500)
    check("a cut-short secret key is refused with a clear message", "looks wrong" in pg.locator("body").inner_text())
    pg.get_by_test_id("moyasar-secret").fill("sk_test_" + "w" * 32); pg.get_by_test_id("billing-save").click(); pg.wait_for_timeout(2000)
    res = pg.get_by_test_id("moyasar-test-result")
    check("a key Moyasar refuses: said at once, in red", res.get_attribute("data-ok") == "false" and "refused" in res.inner_text(), res.inner_text() if res.count() else "none")
    pg.get_by_test_id("moyasar-secret").fill("  " + SK + "  "); pg.get_by_test_id("billing-save").click(); pg.wait_for_timeout(2000)
    check("the right key (pasted with spaces): accepted", pg.get_by_test_id("moyasar-test-result").get_attribute("data-ok") == "true" and "Connected (test" in pg.get_by_test_id("moyasar-state").inner_text())
    pg.get_by_test_id("moyasar-test").click(); pg.wait_for_timeout(1500)
    check("Test connection button", "accepted" in pg.get_by_test_id("moyasar-test-result").inner_text())

    pg.get_by_test_id("method-applepay").check(); pg.get_by_test_id("method-stcpay").check(); pg.get_by_test_id("network-visa").check(); pg.get_by_test_id("network-mastercard").check()
    pg.get_by_test_id("applepay-file").fill("7B2270737049642233A" + "0" * 40)
    pg.get_by_test_id("methods-save").click(); pg.wait_for_timeout(1500)
    s = call("GET", "/api/sa/billing/settings", token=at)
    check("methods saved: cards (mada, Visa, Mastercard), Apple Pay with its file, STC Pay", s["config"]["methods"] == ["creditcard", "applepay", "stcpay"]
          and s["config"]["networks"] == ["mada", "visa", "mastercard"] and s["config"]["applePayAssociation"].startswith("7B22"), s["config"])
    pg.screenshot(path="/tmp/ayn_moyasar_settings.png", full_page=True)

    co = call("POST", "/api/business/billing/checkout", {"plan": "Basic", "cycle": "monthly", "returnUrl": "http://localhost:5174"}, ct)
    f = co["form"]
    bad = str(uuid.uuid4())
    payments[bad] = {"id": bad, "status": "failed", "amount": f["amount"], "currency": "SAR", "description": f["description"], "metadata": f["metadata"],
                     "source": {"type": "creditcard", "company": "mada", "number": "4201-32XX-XXXX-1010", "message": "Insufficient funds"}}
    call("POST", f"/api/business/billing/invoices/{co['invoiceId']}/payment", {"stage": "returned", "paymentId": bad, "status": "failed"}, ct)
    good = str(uuid.uuid4())
    payments[good] = {"id": good, "status": "paid", "amount": f["amount"], "fee": 115, "currency": "SAR", "description": f["description"], "metadata": f["metadata"],
                      "source": {"type": "creditcard", "company": "mada", "number": "4201-32XX-XXXX-1010", "reference_number": "125478454231", "authorization_code": "A1B2C3", "message": "APPROVED", "token": "tok_secret"}}
    call("POST", f"/api/business/billing/invoices/{co['invoiceId']}/payment", {"stage": "completed", "paymentId": good, "status": "paid"}, ct)

    pg.goto(U + "#/superadmin/billing/invoices"); pg.wait_for_timeout(2500)
    pg.locator("tbody tr", has_text=co["invoiceId"]).first.click(); pg.wait_for_selector("[data-testid=payment-drawer]", timeout=15000); pg.wait_for_timeout(500)
    dr = pg.get_by_test_id("payment-drawer").inner_text()
    check("payment drawer: our invoice, receipt, Moyasar payment, bank reference, authorisation, fee", all(x in dr for x in (co["invoiceId"], "Receipt", good, "125478454231", "A1B2C3", "1.15")), dr[:400])
    kinds = pg.locator("[data-testid=payment-steps] [data-step]").evaluate_all("els => els.map(e => e.dataset.step)")
    check("payment steps from both sides, the declined attempt in red", kinds[0] == "checkout.created" and "activated" in kinds
          and pg.locator("[data-testid=payment-steps] [data-ok=false]").count() >= 1, kinds)
    pg.get_by_text("Show data").first.click(); pg.wait_for_timeout(300)
    raw = pg.get_by_test_id("payment-drawer").inner_text()
    check("raw data shown without the card token or keys", "tok_secret" not in raw and SK not in raw)
    pg.screenshot(path="/tmp/ayn_payment_drawer.png")
    pg.keyboard.press("Escape")

    pg.goto(U + "#/superadmin/billing/log"); pg.wait_for_selector("[data-testid=payment-log] tbody tr", timeout=15000); pg.wait_for_timeout(1500)
    log = pg.get_by_test_id("payment-log").inner_text()
    check("payment log: errors listed (Moyasar refused the key, the declined card)", "refused the secret key" in log and "Insufficient funds" in log, log[:400])
    check("no page errors", not errs, errs)
    b.close()

call("POST", "/api/sa/billing/clients/1/plan", {"plan": "Management", "cycle": "annual", "endsUtc": "2027-12-31T00:00:00Z", "reason": "QA reset"}, at)
print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}"); sys.exit(1 if fails else 0)
