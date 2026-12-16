"""
Ayn: terms of use (versions, a new draft with the 10-point summary and both texts, publish), the cancellation policy
(rules, fee, worked examples, the text clients read), and cancellations & refunds (send, paid by transfer, refuse).
Menu: Settings → Legal, Money → Payments → Cancellations & refunds; the search finds "terms", "refund", "شروط".
Ayn :5180 (api mode) → MyPosAPI :5301 (MOYASAR_BASE_URL=:5393; the refund is sent to a fake Moyasar here).
"""
import base64, json, subprocess, sys, threading, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright

U = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5180/"
API = "http://127.0.0.1:5301"
SK = "sk_test_" + uuid.uuid4().hex
payments, refunds = {}, []
class Fake(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        out = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(out)
    def _ok(self): return self.headers.get("Authorization") == "Basic " + base64.b64encode((SK + ":").encode()).decode()
    def do_GET(self):
        if not self._ok(): return self._send(401, {"message": "Invalid authorization credentials"})
        path = self.path.split("?")[0]
        if path == "/v1/payments": return self._send(200, {"payments": []})
        pid = path.rsplit("/", 1)[-1]
        self._send(200, payments[pid]) if pid in payments else self._send(404, {"message": "Object not found"})
    def do_POST(self):
        if not self._ok(): return self._send(401, {"message": "Invalid authorization credentials"})
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        parts = self.path.split("/")
        if len(parts) == 5 and parts[4] == "refund" and parts[3] in payments:
            refunds.append((parts[3], body.get("amount"))); return self._send(200, payments[parts[3]])
        self._send(404, {"message": "Object not found"})
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(("127.0.0.1", 5393), Fake).serve_forever, daemon=True).start()

fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {str(detail)[:300]}"))
    if not ok: fails.append(name)
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return json.loads(e.read() or b"null")
def sql(q): return subprocess.run(["sudo", "-u", "postgres", "psql", "-d", "MYPOS_CONTROL", "-Atc", q], capture_output=True, text=True).stdout.strip()

at = call("POST", "/api/sa/auth/login", {"email": "admin@possa.local", "password": "Script@2026", "otp": "1234"})["accessToken"]
call("PUT", "/api/sa/billing/settings", {"config": {"trialDays": 15, "graceHours": 24, "keepPriceDays": 7, "publishableKey": "pk_test_" + "q" * 30, "checkoutMode": "form",
     "methods": ["creditcard", "stcpay"], "networks": ["mada", "visa"]}, "secretKey": SK, "webhookSecret": "wh_x"}, at)
for d in call("GET", "/api/sa/legal", token=at)["versions"]:
    if d["doc"]["status"] == "draft": call("DELETE", f"/api/sa/legal/{d['doc']['docId']}", token=at)

# Two cancellations with a refund each (yearly plans, 40 days in), made through the API.
l = call("POST", "/api/auth/login", {"identifier": "khalid@najd.sa", "password": "Nazad@1234"})
ct = call("POST", "/api/auth/verify", {"challengeId": l["challengeId"], "code": "1234"})["accessToken"]
def cancelled_yearly():
    sql("update control.billing_invoice set status='cancelled' where status='pending' and tenant_id=1")
    sql("update control.billing_invoice set period_end_utc = now() - interval '1 day' where tenant_id=1 and status='paid' and period_end_utc > now()")
    sql("update control.tenant set cancel_at_period_end=false where tenant_id=1")
    call("POST", "/api/sa/billing/clients/1/plan", {"plan": "Free", "reason": "QA Ayn"}, at)
    co = call("POST", "/api/business/billing/checkout", {"plan": "Basic", "cycle": "annual", "returnUrl": "http://localhost:5174"}, ct)
    pid = str(uuid.uuid4()); f = co["form"]
    payments[pid] = {"id": pid, "status": "paid", "amount": f["amount"], "fee": 100, "currency": "SAR", "description": f["description"], "metadata": f["metadata"],
                     "source": {"type": "creditcard", "company": "mada", "number": "4201-32XX-XXXX-1010", "reference_number": "1", "message": "APPROVED", "authorization_code": "A"}}
    call("POST", f"/api/business/billing/invoices/{co['invoiceId']}/payment", {"stage": "completed", "paymentId": pid, "status": "paid", "method": "creditcard"}, ct)
    sql(f"update control.billing_invoice set period_start_utc = now() - interval '40 days', period_end_utc = now() - interval '40 days' + interval '1 year', paid_at_utc = now() - interval '400 days' where invoice_id={co['invoiceId']}")
    sql("update control.tenant set subscription_ends = now() + interval '300 days' where tenant_id=1")
    q = call("GET", "/api/business/billing/cancel", token=ct)["quote"]
    call("POST", "/api/business/billing/cancel", {"mode": "now", "reason": "switching", "comment": "QA Ayn", "confirmRefundH": q["refundH"]}, ct)
    return pid, q["refundH"]
call("PUT", "/api/sa/billing/cancellation-policy", {"moneyBackDays": 7, "monthly": "period_end", "annual": "used_months", "countMonthAfterDays": 15, "feePct": 10,
     "feeFixedH": 0, "minRefundH": 1000, "reviewRefunds": True, "dataDays": 90}, at)
sql("update control.billing_refund set status='rejected', message='QA: cleared before the run' where status in ('review','failed','manual','processing')")
pid1, r1 = cancelled_yearly(); pid2, r2 = cancelled_yearly()

errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("dialog", lambda d: d.accept("Bank transfer QA-77") if d.type == "prompt" else d.accept())
    pg.goto(U); pg.evaluate(f"localStorage.setItem('possa.token', '{at}')"); pg.reload(); pg.wait_for_timeout(1500)

    # ---------------- menu + search
    f = pg.locator("aside:visible [data-testid=menu-filter] input")
    for q, want in [("terms", "/superadmin/legal"), ("شروط", "/superadmin/legal"), ("refund", "/superadmin/billing/cancellations"), ("cancellation policy", "/superadmin/billing/cancel-policy")]:
        f.fill(q); pg.wait_for_timeout(200)
        hits = pg.locator("aside:visible [data-hit]").evaluate_all("e => e.map(x => x.dataset.hit)")
        check(f"menu finds '{q}'", want in hits[:2], hits)
    f.fill("")

    # ---------------- terms of use
    pg.goto(U + "#/superadmin/legal"); pg.wait_for_selector("[data-testid=legal]", timeout=20000); pg.wait_for_timeout(800)
    check("terms: version in use, accepted by, versions table", "Version in use" in pg.locator("main").inner_text() and pg.locator("tbody tr").count() >= 1)
    pg.get_by_test_id("legal-new").click(); pg.wait_for_selector("[data-testid=legal-editor]", timeout=15000); pg.wait_for_timeout(600)
    check("new version: a draft copied from the one in use, 10 points with icons", pg.locator("[data-testid=legal-points] > div").count() == 10)
    pg.get_by_test_id("legal-note").fill("QA: new article 34")
    body = pg.get_by_test_id("legal-body"); body.fill(body.input_value() + "\n\n## Article 34 QA\n\n1. A QA clause.\n")
    pg.screenshot(path="/tmp/ayn_legal_editor.png", full_page=True)
    pg.get_by_test_id("legal-save").click(); pg.wait_for_timeout(800)
    pg.get_by_test_id("legal-publish").click(); pg.wait_for_selector("[data-testid=legal]", timeout=15000); pg.wait_for_timeout(800)
    pub = call("GET", "/api/legal/terms")
    check("published: clients now get the new version with the new article", "Article 34 QA" in pub["bodyEn"] and pub["changeNote"] == "QA: new article 34", pub.get("version"))

    # ---------------- cancellation policy
    pg.goto(U + "#/superadmin/billing/cancel-policy"); pg.wait_for_selector("[data-testid=cancel-policy]", timeout=20000); pg.wait_for_timeout(800)
    text = pg.get_by_test_id("cancel-policy").inner_text()
    check("policy: rules, examples, text in both languages", "Worked examples" in text and "Cancellation and refund policy" in text and "سياسة الإلغاء والاسترداد" in text)
    pg.get_by_test_id("policy-fee").fill("5"); pg.get_by_test_id("policy-save").click(); pg.wait_for_timeout(1200)
    check("saving updates the examples and the text (fee 5%)", "fee of 5%" in pg.get_by_test_id("cancel-policy").inner_text() and call("GET", "/api/sa/billing/cancellation-policy", token=at)["policy"]["feePct"] == 5)
    pg.screenshot(path="/tmp/ayn_policy.png", full_page=True)
    call("PUT", "/api/sa/billing/cancellation-policy", {"moneyBackDays": 7, "monthly": "period_end", "annual": "used_months", "countMonthAfterDays": 15, "feePct": 10,
         "feeFixedH": 0, "minRefundH": 1000, "reviewRefunds": True, "dataDays": 90}, at)

    # ---------------- cancellations & refunds
    pg.goto(U + "#/superadmin/billing/cancellations"); pg.wait_for_selector("[data-testid=cancellations]", timeout=20000); pg.wait_for_timeout(1200)
    check("refunds waiting: both, with the reason", pg.get_by_test_id("refund-send").count() >= 2 and "Moving to another system" in pg.get_by_test_id("cancellations").inner_text())
    pg.screenshot(path="/tmp/ayn_cancellations.png", full_page=True)
    pg.get_by_test_id("refund-send").first.click(); pg.wait_for_timeout(2000)
    check("Send refund → back to the original payment through Moyasar", len(refunds) == 1 and refunds[0][1] in (r1, r2), refunds)
    pg.get_by_test_id("refund-manual").first.click(); pg.wait_for_timeout(2000)
    check("Paid by transfer → numbered, with the note", sql("select count(*) > 0 from control.billing_refund where message like '%QA-77%' and status='refunded' and refund_no > 900000 and done_at_utc > now() - interval '5 minutes'") == "t")
    check("nothing left waiting", call("GET", "/api/sa/billing/cancellations", token=at)["waiting"] == 0 and pg.get_by_test_id("refund-send").count() == 0)
    b.close()
check("no script errors", not errors, errors)
print("ALL PASS" if not fails else f"{len(fails)} FAILED")
sys.exit(1 if fails else 0)
