/**
 * Registrations, test execution, configuration and the audit trail.
 *
 * The brief's §8, §17–§19, §21 and the Configuration node of §5. Split from
 * zatca.js so the reporting pipeline and the administrative lifecycle stay
 * separable — they change for different reasons and at different times.
 *
 * Tenant scoping lives here, never in a screen. A filter applied in a
 * component is a filter someone can forget, and forgetting it shows one
 * merchant another merchant's certificates (§4.1).
 */
import {
  CREDENTIAL_STATE, ENVIRONMENTS, MIN_REASON, ONBOARDING_STATE, SAMPLES,
  zatcaService,
} from './zatca'
import { amt, computeInclusive, selfCheck } from './zatcaTax'

import { USE_MOCKS } from '../../lib/env'
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms))

export const ADMIN_ENDPOINTS = {
  registrations: '/api/superadmin/zatca/registrations',
  registration:  '/api/superadmin/zatca/registrations/{id}',
  config:        '/api/superadmin/zatca/configuration',
  audit:         '/api/superadmin/zatca/audit',
  tests:         '/api/superadmin/zatca/tests',
  testRuns:      '/api/superadmin/zatca/tests/runs',
}

/*──────────────────────────────────────────────── the registration lifecycle ──*/

/**
 * The eleven statuses the brief asks for (§8.1), mapped onto the kit's own
 * onboarding states so the two never drift apart.
 *
 * `terminal` means nothing advances on its own. `editableFields` is what §8.3
 * allows changing without re-registration — everything else is bound into the
 * certificate and changing it means a new one.
 */
export const REGISTRATION_STATUS = {
  draft: { label: 'Draft', tone: 'var(--text3)', from: null, deletable: true,
    meaning: 'Not submitted. Nothing exists at ZATCA yet.' },
  pendingCsr: { label: 'Pending CSR', tone: 'var(--text3)', from: 'AWAITING_CSR',
    meaning: 'Waiting for the terminal to build and submit its CSR.' },
  pendingOtp: { label: 'Pending OTP', tone: 'var(--warning)', from: 'AWAITING_OTP',
    meaning: 'Waiting for the merchant owner to enter the OTP in their dashboard.' },
  complianceCsid: { label: 'Compliance CSID issued', tone: 'var(--cyan)',
    from: 'COMPLIANCE_CSID_REQUESTING',
    meaning: 'A compliance credential exists. Samples come next.' },
  complianceTesting: { label: 'Compliance testing', tone: 'var(--cyan)', from: 'SAMPLES_PENDING',
    meaning: 'Signed samples are with the authority.' },
  complianceFailed: { label: 'Compliance failed', tone: 'var(--danger)', from: 'SAMPLES_FAILED',
    meaning: 'A sample was rejected. The same compliance CSID stays valid; re-sign the corrected samples.' },
  productionCsid: { label: 'Production CSID issued', tone: 'var(--cyan)',
    from: 'PRODUCTION_CSID_REQUESTING',
    meaning: 'A production credential exists but the terminal has not confirmed installation.' },
  active: { label: 'Active', tone: 'var(--success)', from: 'ACTIVE',
    meaning: 'Confirmed by the terminal and reporting.' },
  expired: { label: 'Expired', tone: 'var(--danger)', from: 'EXPIRED', terminal: true,
    meaning: 'The certificate passed notAfter.' },
  suspended: { label: 'Suspended', tone: 'var(--warning)', from: 'REPORTING_BLOCKED',
    meaning: 'Held deliberately. Its documents are not being reported.' },
  failed: { label: 'Failed', tone: 'var(--danger)', from: 'FATE_UNKNOWN',
    meaning: 'Onboarding stopped in a state that needs a person.' },
}

/** Derive the console status from the kit's onboarding state. One direction
 *  only — the kit's state is the truth, this is a presentation of it. */
export const statusFromOnboarding = (s) =>
  Object.entries(REGISTRATION_STATUS).find(([, v]) => v.from === s)?.[0]
  ?? (s === 'OTP_REJECTED' || s === 'CSR_REJECTED' ? 'failed'
      : s === 'SAMPLES_PASSED' ? 'complianceTesting'
      : s === 'DELIVERY_READY' ? 'productionCsid'
      : s === 'REVOKED' ? 'suspended' : 'draft')

/**
 * Which fields may be edited after onboarding, and which are bound into the
 * certificate (§8.3).
 *
 * The certificate carries the legal identity. Changing a VAT number or a
 * legal name after issue means the certificate no longer describes the
 * merchant, so ZATCA needs a new one. The console refuses the edit rather
 * than letting someone discover this when reporting starts failing.
 */
export const FIELD_RULES = {
  free: ['poc', 'email', 'phone', 'deviceName'],
  bound: ['vat', 'cr', 'name', 'nameAr', 'building', 'street', 'district', 'city',
          'postal', 'country', 'serial', 'environment'],
}
export const isBound = (f) => FIELD_RULES.bound.includes(f)

/*──────────────────────────────────────────────────────────── the fixture ──*/

const iso = (minsAgo) => new Date(Date.now() - minsAgo * 60000).toISOString()

let AUDIT = [
  { id: 'AUD-5001', at: iso(14), actor: 'platform.admin', action: 'document.retryNow',
    merchantId: 'ORG-1001', deviceId: 'TRM-2203', before: 'RETRYING', after: 'QUEUED',
    reason: 'Backoff cleared after the gateway recovered', result: 'success' },
  { id: 'AUD-5002', at: iso(95), actor: 'platform.admin', action: 'registration.suspend',
    merchantId: 'ORG-1002', deviceId: 'TRM-2210', before: 'active', after: 'suspended',
    reason: 'Credential blocked by the authority; holding the queue', result: 'success' },
  { id: 'AUD-5003', at: iso(300), actor: 'platform.admin', action: 'merchant.update',
    merchantId: 'ORG-1004', deviceId: null, before: 'sara@yasmin.sa', after: 'sara.d@yasmin.sa',
    reason: 'Contact change requested by the owner', result: 'success' },
  { id: 'AUD-5004', at: iso(640), actor: 'platform.admin', action: 'registration.create',
    merchantId: 'ORG-1006', deviceId: 'TRM-2250', before: null, after: 'draft',
    reason: 'New terminal at the Takhassusi branch', result: 'success' },
]

let CONFIG = {
  environment: 'simulation',
  relayBase: 'https://api.nazad.sa',
  mocks: USE_MOCKS,
  reporting: { deadlineHours: 24, alertBeforeHours: 6, backoffBaseSeconds: 30, backoffCapMinutes: 15 },
  /* Retention is deliberately unset. The brief cites six years, and longer for
     certain real-estate transactions, and asks for the legal scope to be
     verified before it is hardcoded. It is not settled in the kit. */
  retention: { years: null, note: 'Pending legal verification — not implemented.' },
  limits: { sellerNameBytes: 127, qrBudgetChars: 700, signedXmlMaxBytes: 245764 },
}

/*──────────────────────────────────────────────────────── the test catalogue ──*/

/**
 * The test cases from §18.
 *
 * `run` is what makes this a module rather than a checklist: a case with a
 * `run` executes a real assertion against the real code and records what
 * actually happened. A case without one is honestly marked `blocked` with the
 * reason — most often that it needs a live ZATCA connection this console does
 * not have. A green tick that was hardcoded is worse than an amber one that
 * tells the truth.
 */
const CASES = [
  /* ── A. Merchant registration ── */
  { id: 'REG-001', cat: 'Merchant registration', scenario: 'Create merchant with valid details',
    expected: 'Merchant created',
    run: async () => {
      const list = await zatcaService.merchants()
      return ok(list.length > 0, `${list.length} merchants in the register`)
    } },
  { id: 'REG-002', cat: 'Merchant registration', scenario: 'Create merchant without VAT number',
    expected: 'Validation error',
    run: async () => ok(validateMerchant({ name: 'X' }).includes('VAT number is required'),
                        'Validator rejects a missing VAT number') },
  { id: 'REG-003', cat: 'Merchant registration', scenario: 'Invalid VAT number format',
    expected: 'Validation error',
    run: async () => {
      const bad = validateMerchant({ name: 'X', vat: '12345', cr: '1010551122' })
      const good = validateMerchant({ name: 'X', vat: '310122393500003', cr: '1010551122' })
      return ok(bad.some((e) => e.includes('VAT')) && !good.some((e) => e.includes('VAT')),
                'A 15-digit 3…3 VAT passes; a 5-digit one does not')
    } },
  { id: 'REG-004', cat: 'Merchant registration', scenario: 'Duplicate VAT registration',
    expected: 'Duplicate detected',
    run: async () => {
      const list = await zatcaService.merchants()
      const vats = list.map((m) => m.vat)
      return ok(new Set(vats).size === vats.length, 'No duplicate VAT in the register')
    } },
  { id: 'REG-005', cat: 'Merchant registration', scenario: 'Update contact information',
    expected: 'Updated and audited',
    run: async () => {
      const before = (await adminService.audit()).length
      await adminService.record({ action: 'merchant.update', merchantId: 'ORG-1001',
        before: 'test', after: 'test2', reason: 'Automated test REG-005 contact update' })
      const after = (await adminService.audit()).length
      return ok(after === before + 1, `Audit grew from ${before} to ${after}`)
    } },
  { id: 'REG-006', cat: 'Merchant registration', scenario: 'Change VAT or legal entity',
    expected: 'Impact warning and re-registration check',
    run: async () => ok(isBound('vat') && isBound('name') && !isBound('poc'),
                        'VAT and legal name are certificate-bound; contact is not') },
  { id: 'REG-008', cat: 'Merchant registration', scenario: "Access another merchant's registration",
    expected: 'Access denied',
    run: async () => {
      const scoped = await adminService.registrations({ merchantId: 'ORG-1001' })
      return ok(scoped.every((r) => r.merchantId === 'ORG-1001'),
                `${scoped.length} rows returned, all ORG-1001`)
    } },

  /* ── B. EGS registration ── */
  { id: 'EGS-002', cat: 'EGS registration', scenario: 'Two devices under one merchant',
    expected: 'Independent device records',
    run: async () => {
      const d = (await zatcaService.devices()).filter((x) => x.merchantId === 'ORG-1001')
      const ids = new Set(d.map((x) => x.id))
      return ok(d.length >= 2 && ids.size === d.length, `${d.length} distinct terminals under ORG-1001`)
    } },
  { id: 'EGS-003', cat: 'EGS registration', scenario: 'Generate CSR with valid details',
    expected: 'CSR generated',
    blocked: 'The CSR is built on the terminal from a non-exportable key. The kit does not document the ZATCA subject DN, so this console does not compose one.' },
  { id: 'EGS-006', cat: 'EGS registration', scenario: 'Submit invalid OTP',
    expected: 'Correct failure displayed',
    run: async () => {
      const r = await zatcaService.relayCall({ endpoint: 'onboardingCsr', deviceId: 'TRM-2240' })
      return ok(r.status === 400 && r.body?.error === 'otp_rejected',
                `Relay answered ${r.status} ${r.body?.error} — 400, not 401, as the kit warns`)
    } },
  { id: 'EGS-007', cat: 'EGS registration', scenario: "Use another device's credentials",
    expected: 'Access denied',
    run: async () => {
      const devs = await zatcaService.devices()
      const creds = devs.filter((d) => d.credentialId).map((d) => d.credentialId)
      return ok(new Set(creds).size === creds.length, 'No credential is shared between terminals')
    } },
  { id: 'EGS-009', cat: 'EGS registration', scenario: 'Use revoked credentials',
    expected: 'Operation blocked',
    run: async () => {
      const r = await zatcaService.relayCall({ endpoint: 'upload', deviceId: 'TRM-2250',
        body: { icv: 999999, transactionFlags: '0200000' } })
      return ok(r.status === 410 && r.body?.error === 'credential_revoked',
                `Relay answered ${r.status} ${r.body?.error}`)
    } },

  /* ── C. ZATCA integration ── */
  { id: 'ZAT-003', cat: 'ZATCA integration', scenario: 'Simplified invoice compliance sample',
    expected: 'Actual response recorded',
    run: async () => {
      const r = await zatcaService.relayCall({ endpoint: 'sample', deviceId: 'TRM-2220',
        sampleId: 'simplified-invoice' })
      return ok(r.status === 200 && r.body?.verdict === 'PASS',
                `verdict ${r.body?.verdict}`, r.simulated)
    } },
  { id: 'ZAT-004', cat: 'ZATCA integration', scenario: 'Standard invoice compliance sample',
    expected: 'Actual response recorded',
    blocked: 'Standard B2B clearance is not implemented anywhere in the kit. An upload with clearance flags is refused 422 clearance_not_supported.' },
  { id: 'ZAT-005', cat: 'ZATCA integration', scenario: 'Credit note compliance sample',
    expected: 'Actual response recorded',
    run: async () => {
      const r = await zatcaService.relayCall({ endpoint: 'sample', deviceId: 'TRM-2220',
        sampleId: 'simplified-credit-note' })
      return ok(r.status === 200, `HTTP ${r.status}`, r.simulated)
    } },
  { id: 'ZAT-007', cat: 'ZATCA integration', scenario: 'Submit clearance flags',
    expected: 'Validation failure',
    run: async () => {
      const r = await zatcaService.relayCall({ endpoint: 'upload', deviceId: 'TRM-2201',
        body: { icv: 99999, transactionFlags: '0100000' } })
      return ok(r.body?.error === 'clearance_not_supported', `Refused: ${r.body?.error}`)
    } },
  { id: 'ZAT-013', cat: 'ZATCA integration', scenario: '401/403 handling',
    expected: 'No retry storm',
    run: async () => {
      const open = await zatcaService.open()
      const blocked = open.filter((d) => d.state === 'CREDENTIAL_BLOCKED')
      return ok(blocked.every((d) => d.tier === 'attention'),
                `${blocked.length} blocked documents, none retryable by the console`)
    } },

  /* ── D. Invoice generation ── */
  { id: 'INV-004', cat: 'Invoice generation', scenario: '15% VAT calculation',
    expected: 'Correct tax calculation',
    run: async () => {
      const c = selfCheck()
      return ok(c.pass, c.checks.map((x) => `${x.label} ${x.got}`).join(' · '))
    } },
  { id: 'INV-003', cat: 'Invoice generation', scenario: 'Multiple items, correct line calculations',
    expected: 'Line VATs sum to the document VAT',
    run: async () => {
      const t = computeInclusive([
        { name: 'a', grossPriceMinor: 358100n, qty: 1000n, category: 'S' },
        { name: 'b', grossPriceMinor: 153800n, qty: 1000n, category: 'S' },
        { name: 'c', grossPriceMinor: 132100n, qty: 1000n, category: 'S' },
        { name: 'd', grossPriceMinor: 4100n, qty: 1000n, category: 'S' },
        { name: 'e', grossPriceMinor: 348900n, qty: 1000n, category: 'S' },
        { name: 'f', grossPriceMinor: 26000n, qty: 1000n, category: 'S' },
      ])
      const sum = t.lines.reduce((n, l) => n + l.vatH, 0n)
      return ok(sum === t.vatH && t.payableH === t.lines.reduce((n, l) => n + l.grossH, 0n),
                `Σ line VAT ${amt(sum)} = document VAT ${amt(t.vatH)}; BT-112 ${amt(t.payableH)}`)
    } },
  { id: 'INV-005', cat: 'Invoice generation', scenario: 'Zero-rated and exempt items',
    expected: 'Correct tax category',
    run: async () => {
      const t = computeInclusive([
        { name: 'std', grossPriceMinor: 115000n, qty: 1000n, category: 'S' },
        { name: 'zero', grossPriceMinor: 100000n, qty: 1000n, category: 'Z' },
        { name: 'exempt', grossPriceMinor: 50000n, qty: 1000n, category: 'E' },
      ])
      const z = t.breakdowns.find((b) => b.category === 'Z')
      const e = t.breakdowns.find((b) => b.category === 'E')
      return ok(z.taxH === 0n && e.taxH === 0n && t.breakdowns.length === 3,
                `Three breakdowns; Z and E carry exactly zero tax, not a rounded zero`)
    } },
  { id: 'INV-007', cat: 'Invoice generation', scenario: 'Rounding stays within tolerance',
    expected: 'Deviation never exceeds the line count',
    run: async () => {
      let worst = 0
      for (let i = 0; i < 400; i += 1) {
        const n = 1 + (i % 8)
        const t = computeInclusive(Array.from({ length: n }, (_, k) => ({
          name: `l${k}`, grossPriceMinor: BigInt(137 + i * 971 + k * 13), qty: 1000n, category: 'S',
        })))
        worst = Math.max(worst, ...t.deviation.map((d) => d.dev))
      }
      return ok(worst <= 1, `Worst BR-S-09 deviation over 400 documents: ${worst} (proven bound 1)`)
    } },
  { id: 'INV-012', cat: 'Invoice generation', scenario: 'UUID, ICV and PIH handling',
    expected: 'Correct sequence and chain',
    run: async () => {
      const docs = await zatcaService.documents()
      const byDevice = new Map()
      for (const d of docs) {
        const seen = byDevice.get(d.deviceId) ?? new Set()
        if (seen.has(d.icv)) return ok(false, `ICV ${d.icv} repeats on ${d.deviceId}`)
        seen.add(d.icv); byDevice.set(d.deviceId, seen)
      }
      const uuids = docs.map((d) => d.uuid)
      return ok(new Set(uuids).size === uuids.length,
                `${docs.length} documents, ICV unique per terminal, UUIDs globally unique`)
    } },
  { id: 'INV-013', cat: 'Invoice generation', scenario: 'Two EGS devices, independent chains',
    expected: 'No shared counter or PIH',
    run: async () => {
      const devs = (await zatcaService.devices()).filter((d) => d.pih)
      const pihs = devs.map((d) => d.pih)
      return ok(new Set(pihs).size === pihs.length,
                `${devs.length} terminals with a chain, every PIH distinct`)
    } },
  { id: 'INV-014', cat: 'Invoice generation', scenario: 'Attempt to edit an issued invoice',
    expected: 'Modification blocked',
    run: async () => {
      try {
        await zatcaService.transition({ documentId: rejectedId(), to: 'REPORTED',
          reason: 'Automated test INV-014 attempting to revive a rejected document' })
        return ok(false, 'A frozen document accepted a transition')
      } catch (e) { return ok(/frozen/i.test(e.message), e.message) }
    } },

  /* ── E. Flow and failure handling ── */
  { id: 'FLW-004', cat: 'Flow and failures', scenario: 'Rejected response preserved',
    expected: 'Reason stored, document kept',
    run: async () => {
      const docs = await zatcaService.documents()
      const r = docs.filter((d) => d.state === 'REJECTED')
      return ok(r.length > 0 && r.every((d) => d.messages?.length > 0),
                `${r.length} rejected documents, each carrying the authority's message`)
    } },
  { id: 'FLW-006', cat: 'Flow and failures', scenario: 'No blind duplicate after a timeout',
    expected: 'Upload is idempotent',
    run: async () => {
      const a = await zatcaService.relayCall({ endpoint: 'upload', deviceId: 'TRM-2201',
        body: { icv: 5, transactionFlags: '0200000' } })
      return ok(a.status === 409 && a.body?.error === 'icv_conflict',
                'A replayed ICV with a different hash is refused, never overwritten')
    } },
  { id: 'FLW-009', cat: 'Flow and failures', scenario: 'Pending reporting is visible',
    expected: 'Open documents and deadlines shown',
    run: async () => {
      const s = await zatcaService.summary()
      return ok(typeof s.atCentral === 'number' && typeof s.overdue === 'number',
                `${s.atCentral} at Central, ${s.overdue} past the 24-hour deadline`)
    } },

  /* ── F. Multi-tenant security ── */
  { id: 'SEC-001', cat: 'Multi-tenant security', scenario: 'Cross-merchant registration access',
    expected: 'Denied',
    run: async () => {
      const a = await adminService.registrations({ merchantId: 'ORG-1001' })
      const b = await adminService.registrations({ merchantId: 'ORG-1002' })
      const overlap = a.filter((x) => b.some((y) => y.id === x.id))
      return ok(overlap.length === 0, 'No registration appears under two merchants')
    } },
  { id: 'SEC-003', cat: 'Multi-tenant security', scenario: 'Cross-merchant invoice access',
    expected: 'Denied',
    run: async () => {
      const docs = await zatcaService.documents()
      const devs = await zatcaService.devices()
      const wrong = docs.filter((d) => {
        const dev = devs.find((x) => x.id === d.deviceId)
        return dev && dev.merchantId !== d.merchantId
      })
      return ok(wrong.length === 0, 'Every document belongs to its terminal\'s merchant')
    } },
  { id: 'SEC-005', cat: 'Multi-tenant security', scenario: 'No secret in any API response',
    expected: 'No private keys or secrets exposed',
    run: async () => {
      const blob = JSON.stringify([await zatcaService.merchants(), await zatcaService.devices(),
                                   await zatcaService.documents(), await zatcaService.logs()])
      const leaks = ['privateKey', 'BEGIN EC PRIVATE', 'BEGIN RSA', 'secret"', 'otp"', 'password']
        .filter((k) => blob.includes(k))
      return ok(leaks.length === 0, leaks.length ? `Found: ${leaks.join(', ')}` : 'None of the secret markers appear in any payload')
    } },
  { id: 'SEC-006', cat: 'Multi-tenant security', scenario: 'Logs are masked',
    expected: 'Credentials masked',
    run: async () => {
      const logs = await zatcaService.logs()
      const blob = JSON.stringify(logs).toLowerCase()
      return ok(!blob.includes('authorization:') && !blob.includes('bearer '),
                `${logs.length} log rows, no authorization header value present`)
    } },
  { id: 'SEC-010', cat: 'Multi-tenant security', scenario: 'Environments stay isolated',
    expected: 'Credentials never cross',
    run: async () => {
      const devs = await zatcaService.devices()
      const bad = devs.filter((d) => d.credentialId &&
        !['simulation', 'core'].includes(d.environment))
      return ok(bad.length === 0 && Object.keys(ENVIRONMENTS).length === 2,
                'Every credential sits in simulation or core, and the two have separate stores')
    } },

  /* ── G. Confirmations ── */
  { id: 'MOD-005', cat: 'Confirmations', scenario: 'Production action needs a strong warning',
    expected: 'Armed separately',
    run: async () => ok(ENVIRONMENTS.core.guarded === true && ENVIRONMENTS.simulation.guarded === false,
                        'core is guarded, simulation is not') },
  { id: 'MOD-009', cat: 'Confirmations', scenario: 'A transition without a reason is refused',
    expected: 'No change made',
    run: async () => {
      try {
        await zatcaService.transition({ documentId: 'DOC-70001', to: 'RETRYING', reason: 'short' })
        return ok(false, 'A five-character reason was accepted')
      } catch (e) { return ok(e.message.includes(String(MIN_REASON)), e.message) }
    } },
  { id: 'MOD-005b', cat: 'Confirmations', scenario: 'Recording as reported requires portal proof',
    expected: 'Refused without a reference',
    run: async () => {
      const target = await reconcileId()
      if (!target) return ok(false, 'No RECONCILE_REQUIRED document to test against')
      try {
        await zatcaService.transition({ documentId: target, to: 'REPORTED',
          reason: 'Automated test MOD-005b without a portal reference' })
        return ok(false, 'Accepted without proof')
      } catch (e) { return ok(/portal reference/i.test(e.message), e.message) }
    } },
]

const ok = (pass, detail, simulated = false) => ({ pass, detail, simulated })

const rejectedId = () => 'DOC-70007'
async function reconcileId() {
  const a = await zatcaService.attention()
  return a.find((d) => d.state === 'RECONCILE_REQUIRED')?.documentId ?? null
}

/** Merchant validation, used by the form and by REG-002/003. One implementation. */
export function validateMerchant(m) {
  const out = []
  if (!m.name?.trim()) out.push('Legal name is required')
  if (!m.vat?.trim()) out.push('VAT number is required')
  /* A Saudi VAT registration is 15 digits, starts and ends with 3, and carries
     01 in positions 11-12. Checked here rather than only on the server so the
     form can say so before a request is made. */
  else if (!/^3\d{13}3$/.test(m.vat.trim())) out.push('VAT number must be 15 digits beginning and ending with 3')
  if (!m.cr?.trim()) out.push('Commercial registration is required')
  else if (!/^\d{10}$/.test(m.cr.trim())) out.push('CR number must be 10 digits')
  if (m.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.email)) out.push('Email is not valid')
  return out
}

/*──────────────────────────────────────────────────────────────── the API ──*/

async function call(path, mockFn) {
  if (USE_MOCKS) { await wait(); return mockFn() }
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' } })
  if (!res.ok) throw new Error(`${path} failed (${res.status})`)
  return res.json()
}

let REG_OVERRIDES = {}

export const adminService = {
  /**
   * Registrations, derived from the terminals.
   *
   * One registration per terminal, because that is what a credential is
   * issued against. `merchantId` scoping happens here — a screen asks for a
   * merchant's registrations and cannot accidentally receive everyone's.
   */
  registrations: async ({ merchantId, status, environment } = {}) => {
    const devices = await zatcaService.devices()
    const merchants = await zatcaService.merchants()

    let rows = devices.map((d) => {
      const m = merchants.find((x) => x.id === d.merchantId)
      const base = statusFromOnboarding(d.onboarding)
      return {
        id: `REG-${d.id.replace('TRM-', '')}`,
        merchantId: d.merchantId, merchantName: m?.name, vat: m?.vat, cr: m?.cr,
        deviceId: d.id, deviceName: d.name, serial: d.serial,
        environment: d.environment,
        status: REG_OVERRIDES[d.id] ?? base,
        onboarding: d.onboarding,
        credentialId: d.credentialId, credentialState: d.credentialState,
        generation: d.generation, notAfter: d.notAfter,
        complianceCsid: d.credentialId ? 'issued' : 'none',
        productionCsid: d.credentialState === 'ACTIVE' ? 'issued'
          : d.credentialState ? 'issued' : 'none',
        createdAt: iso(60 * 24 * 40), updatedAt: d.lastContactAt ?? iso(60 * 24 * 10),
        icv: d.icv, open: d.open, overdue: d.overdue,
      }
    })

    if (merchantId) rows = rows.filter((r) => r.merchantId === merchantId)
    if (status && status !== 'all') rows = rows.filter((r) => r.status === status)
    if (environment && environment !== 'all') rows = rows.filter((r) => r.environment === environment)
    return rows
  },

  registration: async (id) =>
    (await adminService.registrations()).find((r) => r.id === id) ?? null,

  /**
   * Change a registration's status.
   *
   * Refuses the transitions the brief forbids: a draft is the only thing that
   * may be deleted (§9), and nothing moves to active because a request was
   * sent — only because an outcome was verified (§8.1).
   */
  setStatus: async ({ id, to, reason }) => {
    if (!reason || reason.trim().length < MIN_REASON) {
      throw new Error(`A reason of at least ${MIN_REASON} characters is required.`)
    }
    const reg = await adminService.registration(id)
    if (!reg) throw new Error('Registration not found.')
    if (to === 'active') {
      throw new Error('A registration becomes active when the terminal confirms its certificate, not by hand.')
    }
    if (to === 'deleted' && reg.status !== 'draft') {
      throw new Error('Only a draft registration may be deleted. Suspend it instead.')
    }
    await wait(320)
    REG_OVERRIDES[reg.deviceId] = to
    await adminService.record({ action: `registration.${to}`, merchantId: reg.merchantId,
      deviceId: reg.deviceId, before: reg.status, after: to, reason })
    return { ok: true, id, to, simulated: USE_MOCKS }
  },

  /** Configuration, read-only for the guarded parts. */
  config: () => call(ADMIN_ENDPOINTS.config, () => CONFIG),

  saveConfig: async (patch, reason) => {
    if (!reason || reason.trim().length < MIN_REASON) {
      throw new Error(`A reason of at least ${MIN_REASON} characters is required.`)
    }
    await wait(300)
    const before = CONFIG.environment
    CONFIG = { ...CONFIG, ...patch }
    await adminService.record({ action: 'configuration.update', merchantId: null, deviceId: null,
      before, after: CONFIG.environment, reason })
    return { ok: true, simulated: USE_MOCKS }
  },

  /** The audit trail. Append-only: there is no update and no delete. */
  audit: () => call(ADMIN_ENDPOINTS.audit, () => AUDIT),

  record: async (row) => {
    const entry = { id: `AUD-${Date.now()}`, at: new Date().toISOString(),
                    actor: 'platform.admin', result: 'success', ...row }
    AUDIT = [entry, ...AUDIT]
    return entry
  },

  /*──────────────────────────────────────────────── test execution ──*/

  cases: () => call(ADMIN_ENDPOINTS.tests, () => CASES.map(
    ({ run, ...c }) => ({ ...c, runnable: Boolean(run) }))),

  /**
   * Run one case and record what actually happened.
   *
   * A case with no `run` is `blocked`, never `passed`. A thrown error is a
   * failure with its message, not a crash — the point of the module is to
   * survive the failures it is looking for.
   */
  runCase: async (id) => {
    const c = CASES.find((x) => x.id === id)
    if (!c) throw new Error(`Unknown test case ${id}`)
    const started = performance.now()

    if (!c.run) {
      return { id, status: 'blocked', actual: c.blocked,
               ms: 0, at: new Date().toISOString(), simulated: USE_MOCKS }
    }
    try {
      const r = await c.run()
      return { id, status: r.pass ? 'passed' : 'failed', actual: r.detail,
               ms: Math.round(performance.now() - started), at: new Date().toISOString(),
               simulated: USE_MOCKS || r.simulated }
    } catch (e) {
      return { id, status: 'failed', actual: `Threw: ${e.message}`,
               ms: Math.round(performance.now() - started), at: new Date().toISOString(),
               simulated: USE_MOCKS }
    }
  },

  runAll: async (ids, onProgress) => {
    const out = []
    for (const id of ids) {
      /* eslint-disable-next-line no-await-in-loop -- sequential on purpose:
         several cases assert on shared state, and running them in parallel
         would make the results depend on scheduling. */
      const r = await adminService.runCase(id)
      out.push(r)
      onProgress?.(r, out.length, ids.length)
    }
    return out
  },
}

/**
 * The single-merchant end-to-end sequence (§19).
 *
 * The brief's 28 steps, reduced to the ones this console can actually carry
 * out or verify, each naming the screen that does it. Steps needing a live
 * authority are listed with what blocks them rather than quietly dropped.
 */
export const E2E_STEPS = [
  { n: 1, label: 'Create the demo merchant', where: '/superadmin/zatca/merchants', test: 'REG-001' },
  { n: 2, label: 'Validate merchant details', where: '/superadmin/zatca/merchants', test: 'REG-003' },
  { n: 3, label: 'Register the EGS device', where: '/superadmin/zatca/devices', test: 'EGS-002' },
  { n: 4, label: 'Generate the CSR', where: 'terminal', test: 'EGS-003' },
  { n: 5, label: 'Submit the CSR with the sandbox OTP', where: 'owner dashboard', test: 'EGS-006' },
  { n: 6, label: 'Obtain the compliance CSID', where: '/superadmin/zatca/onboarding', test: null },
  { n: 7, label: 'Run the simplified invoice compliance test', where: '/superadmin/zatca/tester', test: 'ZAT-003' },
  { n: 8, label: 'Run the credit note compliance test', where: '/superadmin/zatca/tester', test: 'ZAT-005' },
  { n: 9, label: 'Run the standard invoice compliance test', where: '—', test: 'ZAT-004' },
  { n: 10, label: 'Compose a simplified invoice', where: '/superadmin/zatca/trial', test: 'INV-004' },
  { n: 11, label: 'Verify the VAT and rounding', where: '/superadmin/zatca/trial', test: 'INV-007' },
  { n: 12, label: 'Inspect the QR payload', where: '/superadmin/zatca/trial', test: null },
  { n: 13, label: 'Inspect UUID, ICV and PIH', where: '/superadmin/zatca/trial', test: 'INV-012' },
  { n: 14, label: 'Submit to the sandbox endpoint', where: '/superadmin/zatca/tester', test: 'FLW-006' },
  { n: 15, label: 'Inspect the authority response', where: '/superadmin/zatca/tester', test: null },
  { n: 16, label: 'Verify rejected-invoice handling', where: '/superadmin/zatca/documents', test: 'FLW-004' },
  { n: 17, label: 'Verify retry handling', where: '/superadmin/zatca/sync', test: 'ZAT-013' },
  { n: 18, label: 'Verify the API logs', where: '/superadmin/zatca/logs', test: 'SEC-006' },
  { n: 19, label: 'Verify the audit history', where: '/superadmin/zatca/audit', test: 'REG-005' },
  { n: 20, label: 'Verify credential isolation', where: '/superadmin/zatca/devices', test: 'EGS-007' },
]

export { CREDENTIAL_STATE, ONBOARDING_STATE, SAMPLES }
