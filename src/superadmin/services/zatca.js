/**
 * ZATCA Phase 2 — the platform console's view of the Nazad relay.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * WHERE THIS COMES FROM
 *
 * Every state name, endpoint path, error code and rule in this file is taken
 * from the nazad-zatca-developer-kit. Nothing is invented:
 *
 *   01-api/device-runtime-v1.yaml      reporting + onboarding states, paths
 *   01-api/owner-dashboard-v1.yaml     the per-device owner view
 *   05-specs-and-design/DESIGN_CLOUD_RELAY.md    the worker, backoff, deadline
 *   05-specs-and-design/RUNBOOK_RELAY_OPERATOR.md  the operator decisions
 *
 * THE ONE THING TO UNDERSTAND BEFORE CHANGING THIS
 *
 * Central reports on its own. A worker claims QUEUED and RETRYING documents
 * whose next_attempt_at has passed and submits them, backing off 30s·2ⁿ with
 * jitter to a 15 minute cap. So this console never "sends" a document. It
 * does three different things depending on where the document is stuck, and
 * conflating them would produce a button that lies:
 *
 *   onDevice   signed on the terminal, never uploaded. Only the device can
 *              upload it. We can ask it to flush on its next poll.
 *   atCentral  the worker owns it. We can clear the backoff so it goes this
 *              cycle — nothing more.
 *   attention  a human must decide, with a reason and an audit row.
 *
 * REJECTED is frozen. ZATCA answered 400; the document is final and no
 * operator transition exists for it. The fix is a corrective credit note from
 * the terminal. Nothing in this file may resend one.
 * ──────────────────────────────────────────────────────────────────────────
 */

import { USE_MOCKS } from '../../lib/env'
const wait = (ms = 240) => new Promise((r) => setTimeout(r, ms))

/*──────────────────────────────────────────────────────── the environments ──*/

/**
 * ZATCA's two gateways, named as the kit names them.
 *
 * `core` is production. It is spelled out rather than left as a boolean so
 * nothing in the UI can be "nearly" production.
 */
export const ENVIRONMENTS = {
  simulation: { label: 'Simulation', tone: 'var(--warning)', guarded: false,
                base: 'https://gw-fatoora.zatca.gov.sa/e-invoicing/simulation',
                relayBase: 'https://api.nazad.sa' },
  core:       { label: 'Production', tone: 'var(--danger)',  guarded: true,
                base: 'https://gw-fatoora.zatca.gov.sa/e-invoicing/core',
                relayBase: 'https://api.nazad.sa' },
}

/**
 * Relay endpoints, from device-runtime-v1.yaml v1.2.0.
 *
 * These are device-scoped and carry a device bearer token — a console cannot
 * call them as itself. They are listed so the diagnostics screen can name the
 * operation a log row belongs to, and so nobody re-derives a path by guessing.
 */
export const RELAY_ENDPOINTS = {
  onboardingCsr: { method: 'POST', path: '/v1/device-runtime/devices/{deviceId}/zatca/onboarding/csr',
                   label: 'Submit CSR' },
  onboarding:    { method: 'GET',  path: '/v1/device-runtime/devices/{deviceId}/zatca/onboarding',
                   label: 'Read onboarding state' },
  sample:        { method: 'POST', path: '/v1/device-runtime/devices/{deviceId}/zatca/onboarding/compliance-samples/{sampleId}',
                   label: 'Submit compliance sample' },
  credential:    { method: 'GET',  path: '/v1/device-runtime/devices/{deviceId}/zatca/credential',
                   label: 'Fetch production certificate' },
  confirmation:  { method: 'POST', path: '/v1/device-runtime/devices/{deviceId}/zatca/credential/confirmations',
                   label: 'Confirm certificate installation' },
  upload:        { method: 'POST', path: '/v1/device-runtime/devices/{deviceId}/zatca/documents',
                   label: 'Upload signed document' },
  reportingPage: { method: 'GET',  path: '/v1/device-runtime/devices/{deviceId}/zatca/documents',
                   label: 'Pull reporting status' },
}

/**
 * What the console itself calls.
 *
 * The relay has no platform-wide admin API yet — the operator works through
 * `scripts/zatca-relay-operator.js`. These are the routes that have to be
 * added to Central for this console to run against it, named here so the
 * backend work is a list rather than a guess. Until they exist, every read
 * below falls back to the fixture.
 */
export const CONSOLE_ENDPOINTS = {
  summary:     '/api/superadmin/zatca/summary',
  merchants:   '/api/superadmin/zatca/merchants',
  devices:     '/api/superadmin/zatca/devices',
  documents:   '/api/superadmin/zatca/documents',
  attention:   '/api/superadmin/zatca/attention',
  logs:        '/api/superadmin/zatca/logs',
  retryNow:    '/api/superadmin/zatca/documents/retry-now',
  flushDevice: '/api/superadmin/zatca/devices/{deviceId}/flush',
  transition:  '/api/superadmin/zatca/documents/{documentId}/transition',
  /* One route that performs a device-runtime call as the terminal, so the
     console never needs to hold a device token. */
  relay:       '/api/superadmin/zatca/relay',
}

/*────────────────────────────────────────────────────────── the state sets ──*/

/**
 * Reporting states, from ZatcaReportingStatus.state.
 *
 * `tier` decides which of the three actions applies — it is the field the
 * sync centre groups by, so a state added later cannot slip into the wrong
 * action by default.
 *
 *   atCentral  the worker owns it; we may only clear its backoff
 *   attention  a human decides, through an audited transition
 *   settled    nothing to do
 */
export const REPORTING_STATE = {
  QUEUED: { label: 'Queued', tone: 'var(--text3)', tier: 'atCentral',
    meaning: 'Uploaded to Central. The reporting worker will take it.' },

  SUBMITTING: { label: 'Submitting', tone: 'var(--cyan)', tier: 'settled',
    meaning: 'A worker holds a lease on it and may be mid-call to ZATCA. Leave it alone.' },

  RETRYING: { label: 'Retrying', tone: 'var(--warning)', tier: 'atCentral',
    meaning: 'ZATCA answered 429, 5xx or nothing. Backing off 30s·2ⁿ, capped at 15 minutes.' },

  LATE: { label: 'Late', tone: 'var(--danger)', tier: 'atCentral',
    meaning: 'Past its 24-hour deadline. The worker keeps trying; the owner should be told.' },

  REPORTED: { label: 'Reported', tone: 'var(--success)', tier: 'settled',
    meaning: 'Accepted by ZATCA.' },

  REPORTED_WITH_WARNINGS: { label: 'Reported (warnings)', tone: 'var(--success)', tier: 'settled',
    meaning: 'Accepted, with authority warnings worth reading.' },

  REJECTED: { label: 'Rejected', tone: 'var(--danger)', tier: 'settled', frozen: true,
    meaning: 'ZATCA answered 400. Final and frozen — the terminal issues a corrective note; this is never resent.' },

  CREDENTIAL_BLOCKED: { label: 'Credential blocked', tone: 'var(--danger)', tier: 'attention',
    meaning: 'ZATCA answered 401/403 for the credential. Its whole queue is held to avoid a retry storm.' },

  RECONCILE_REQUIRED: { label: 'Reconcile required', tone: 'var(--warning)', tier: 'attention',
    meaning: 'ZATCA answered 409. Look the UUID up in the portal before deciding.' },

  CLOSED_UNREPORTED: { label: 'Closed unreported', tone: 'var(--text3)', tier: 'settled',
    meaning: 'Frozen by an operator: it can no longer be reported and never will be.' },
}

/** States the worker owns and whose backoff a nudge can clear. */
export const RETRYABLE_NOW = Object.entries(REPORTING_STATE)
  .filter(([, v]) => v.tier === 'atCentral').map(([k]) => k)

/** States that need a person. */
export const NEEDS_ATTENTION = Object.entries(REPORTING_STATE)
  .filter(([, v]) => v.tier === 'attention').map(([k]) => k)

/** Onboarding states, from ZatcaOnboardingState. */
export const ONBOARDING_STATE = {
  AWAITING_OTP:               { label: 'Awaiting OTP', tone: 'var(--warning)', step: 1 },
  COMPLIANCE_CSID_REQUESTING: { label: 'Requesting compliance CSID', tone: 'var(--cyan)', step: 2 },
  SAMPLES_PENDING:            { label: 'Samples pending', tone: 'var(--cyan)', step: 3 },
  SAMPLES_FAILED:             { label: 'Samples failed', tone: 'var(--danger)', step: 3 },
  SAMPLES_PASSED:             { label: 'Samples passed', tone: 'var(--success)', step: 3 },
  PRODUCTION_CSID_REQUESTING: { label: 'Requesting production CSID', tone: 'var(--cyan)', step: 4 },
  DELIVERY_READY:             { label: 'Certificate ready', tone: 'var(--cyan)', step: 5 },
  ACTIVE:                     { label: 'Active', tone: 'var(--success)', step: 5 },
  REPORTING_BLOCKED:          { label: 'Reporting blocked', tone: 'var(--danger)', step: 5 },
  OTP_REJECTED:               { label: 'OTP rejected', tone: 'var(--danger)', step: 1,
                                meaning: 'ZATCA answered HTTP 400. The OTP is never retried — the owner enters a new one.' },
  CSR_REJECTED:               { label: 'CSR rejected', tone: 'var(--danger)', step: 2 },
  FATE_UNKNOWN:               { label: 'Fate unknown', tone: 'var(--danger)', step: 4,
                                meaning: 'The production-CSID call timed out. Reconcile — never call again blind.' },
  REVOKED:                    { label: 'Revoked', tone: 'var(--danger)', step: 5 },
  EXPIRED:                    { label: 'Expired', tone: 'var(--danger)', step: 5 },
}

/** Credential states, from ZatcaCredentialDelivery.state. */
export const CREDENTIAL_STATE = {
  DELIVERY_READY:    { label: 'Delivery ready', tone: 'var(--cyan)' },
  ACTIVE:            { label: 'Active', tone: 'var(--success)' },
  REPORTING_BLOCKED: { label: 'Reporting blocked', tone: 'var(--danger)' },
  RETIRED:           { label: 'Retired', tone: 'var(--text3)' },
  REVOKED:           { label: 'Revoked', tone: 'var(--danger)' },
}

/** The five wizard stages, mapped onto the states above. */
export const ONBOARDING_STEPS = [
  { key: 'otp',        label: 'OTP', states: ['AWAITING_OTP', 'OTP_REJECTED'] },
  { key: 'compliance', label: 'Compliance CSID', states: ['COMPLIANCE_CSID_REQUESTING', 'CSR_REJECTED'] },
  { key: 'samples',    label: 'Samples', states: ['SAMPLES_PENDING', 'SAMPLES_FAILED', 'SAMPLES_PASSED'] },
  { key: 'production', label: 'Production CSID', states: ['PRODUCTION_CSID_REQUESTING', 'FATE_UNKNOWN'] },
  { key: 'active',     label: 'Active', states: ['DELIVERY_READY', 'ACTIVE', 'REPORTING_BLOCKED', 'REVOKED', 'EXPIRED'] },
]

/**
 * The compliance samples ZATCA requires, from ZatcaOnboarding.samplesRequired.
 *
 * Simplified only. Standard B2B clearance is not built — an upload with
 * clearance flags is refused with 422 clearance_not_supported.
 */
export const SAMPLES = [
  { id: 'simplified-invoice',     documentType: 388, label: 'Simplified invoice' },
  { id: 'simplified-credit-note', documentType: 381, label: 'Simplified credit note' },
  { id: 'simplified-debit-note',  documentType: 383, label: 'Simplified debit note' },
]

export const DOCUMENT_TYPE = { 388: 'Invoice', 381: 'Credit note', 383: 'Debit note' }

/**
 * The transitions an operator may apply, from RUNBOOK_RELAY_OPERATOR.md.
 *
 * `proof` marks the ones the tool and the service refuse without a ZATCA
 * portal reference. Every transition needs a reason of at least ten
 * characters and appends a row to zatca_operator_transitions, which is
 * append-only.
 */
export const TRANSITIONS = {
  RECONCILE_REQUIRED: [
    { to: 'REPORTED', proof: true,
      label: 'ZATCA holds it as reported',
      hint: 'Sets reported_at now. The audit row keeps the portal reference.' },
    { to: 'RETRYING', proof: false,
      label: 'ZATCA has no record',
      hint: 'The worker sends it again.' },
  ],
  CREDENTIAL_BLOCKED: [
    { to: 'RETRYING', proof: false,
      label: 'Credential is active again',
      hint: 'Resolve the credential first; this releases its held queue.' },
  ],
  /* Documents of a REVOKED credential are settled once, and only while the
     credential is REVOKED. They cannot go back to RETRYING: ZATCA will not
     accept a document under a credential other than the one that signed it. */
  REVOKED_CREDENTIAL: [
    { to: 'REPORTED', proof: true,
      label: 'Reported before the revocation',
      hint: 'Refused without a portal reference. Keep the screenshot it names.' },
    { to: 'CLOSED_UNREPORTED', proof: false, danger: true,
      label: 'Can no longer be reported',
      hint: 'Freezes it for good. Record the ZATCA ticket in the reason. The merchant issues corrective documents on the terminal.' },
  ],
}

export const MIN_REASON = 10

/*──────────────────────────────────────────────────── the one network path ──*/

async function call(path, mockFn) {
  if (USE_MOCKS) { await wait(); return mockFn() }
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' } })
  if (!res.ok) throw new Error(`${path} failed (${res.status})`)
  return res.json()
}

/**
 * An action that changes something.
 *
 * Always returns `simulated`, so a caller cannot read a fixture result as a
 * real one by forgetting to check a field that was not there.
 */
async function act(path, body, mockFn) {
  if (USE_MOCKS) { await wait(380); return { ...mockFn(), simulated: true } }

  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(payload.message ?? `${path} failed (${res.status})`)
  return { ...payload, simulated: false }
}

/** Nothing in this console has ever reached the real ZATCA. */
export const IS_SIMULATED = USE_MOCKS

/*──────────────────────────────────────────────────────────── the fixture ──*/

const iso = (minsAgo) => new Date(Date.now() - minsAgo * 60000).toISOString()
const DAY = 24 * 60

const MERCHANTS = [
  { id: 'ORG-1001', name: 'Rawdah Laundry', nameAr: 'مغسلة الروضة', vat: '310122393500003',
    cr: '1010551122', city: 'Riyadh', district: 'Al Olaya', street: 'King Fahd Rd',
    building: '7821', postal: '12214', country: 'SA', poc: 'Khalid Al-Harbi',
    email: 'ops@rawdah.sa', phone: '+966 55 120 4411',
    environment: 'core', status: 'active', onboarding: 'ACTIVE', notAfter: '2027-03-14' },

  { id: 'ORG-1002', name: 'Qas Barber Shop', nameAr: 'حلاق قص', vat: '311004471900003',
    cr: '1010887344', city: 'Jeddah', district: 'Al Rawdah', street: 'Prince Sultan St',
    building: '4412', postal: '23434', country: 'SA', poc: 'Faisal Noor',
    email: 'faisal@qas.sa', phone: '+966 50 884 7720',
    environment: 'core', status: 'active', onboarding: 'REPORTING_BLOCKED', notAfter: '2026-12-02' },

  { id: 'ORG-1003', name: 'Hadaf Mini Market', nameAr: 'هدف ميني ماركت', vat: '310998112200003',
    cr: '1010223988', city: 'Dammam', district: 'Al Faisaliyah', street: 'Ibn Khaldun St',
    building: '2210', postal: '32241', country: 'SA', poc: 'Noura Al-Qahtani',
    email: 'noura@hadaf.sa', phone: '+966 56 331 9002',
    environment: 'simulation', status: 'active', onboarding: 'SAMPLES_PENDING', notAfter: null },

  { id: 'ORG-1004', name: 'Yasmin Flowers', nameAr: 'ورود الياسمين', vat: '312004556700003',
    cr: '1010664120', city: 'Riyadh', district: 'Al Malqa', street: 'Anas Ibn Malik Rd',
    building: '9034', postal: '13521', country: 'SA', poc: 'Sara Al-Dossari',
    email: 'sara@yasmin.sa', phone: '+966 53 229 8810',
    environment: 'simulation', status: 'active', onboarding: 'AWAITING_OTP', notAfter: null },

  { id: 'ORG-1005', name: 'Safwa Auto Care', nameAr: 'صفوة العناية بالسيارات', vat: '310771209800003',
    cr: '1010990233', city: 'Khobar', district: 'Al Aqrabiyah', street: 'Dhahran St',
    building: '1180', postal: '34429', country: 'SA', poc: 'Majed Al-Otaibi',
    email: 'majed@safwa.sa', phone: '+966 54 772 3388',
    environment: 'core', status: 'active', onboarding: 'OTP_REJECTED', notAfter: null },

  { id: 'ORG-1006', name: 'Lamar Perfumes', nameAr: 'عطور لمار', vat: '311556200400003',
    cr: '1010447711', city: 'Riyadh', district: 'Al Nakheel', street: 'Takhassusi St',
    building: '3390', postal: '12382', country: 'SA', poc: 'Dalal Al-Shehri',
    email: 'dalal@lamar.sa', phone: '+966 55 990 1123',
    environment: 'core', status: 'active', onboarding: 'FATE_UNKNOWN', notAfter: null },
]

/**
 * Terminals.
 *
 * One ICV/PIH chain per device — invoices and credit notes share it. `onDevice`
 * is the terminal's own durable queue: signed documents that never reached
 * Central. No console action can report those; only the device can upload them.
 *
 * `blockedBy` records a known cause of a device being unreachable. The Zain IoT
 * SIM case is from the kit: those SIMs block ZATCA and the Nazad cloud, so the
 * invoices simply sit there until the host is allow-listed.
 */
const DEVICES = [
  { id: 'TRM-2201', merchantId: 'ORG-1001', name: 'Rawdah — Counter 1', serial: 'SUNMI-V2-884120',
    environment: 'core', credentialId: 'CRD-7741', credentialState: 'ACTIVE', generation: 2,
    notAfter: '2027-03-14', icv: 18422, pih: 'NWZmMGQxZjY4YjQ0ZTkxYzRkMmE4ODEwZmYyMzA5OTFhYmNkM2YyMQ==',
    lastUploadAt: iso(14), lastContactAt: iso(14), online: true, onDevice: 0, blockedBy: null },

  { id: 'TRM-2202', merchantId: 'ORG-1001', name: 'Rawdah — Counter 2', serial: 'SUNMI-V2-884121',
    environment: 'core', credentialId: 'CRD-7742', credentialState: 'ACTIVE', generation: 1,
    notAfter: '2027-03-14', icv: 9043, pih: 'MmFjODgxMjRjN2ExNGFiNzkwMTIyMzM0NTU2Njc3ODg5OWFhYmJjYw==',
    lastUploadAt: iso(3 * DAY), lastContactAt: iso(3 * DAY), online: false, onDevice: 37,
    blockedBy: 'Zain IoT SIM — ZATCA and the Nazad cloud are not allow-listed' },

  { id: 'TRM-2203', merchantId: 'ORG-1001', name: 'Rawdah — Delivery handheld', serial: 'SUNMI-V2-884199',
    environment: 'core', credentialId: 'CRD-7743', credentialState: 'ACTIVE', generation: 1,
    notAfter: '2027-03-14', icv: 2210, pih: 'ODdiMjAxOWVmMzQyMWQ2MDExMjIzMzQ0NTU2Njc3ODg5OWFhYmJjYw==',
    lastUploadAt: iso(38), lastContactAt: iso(12), online: true, onDevice: 4, blockedBy: null },

  { id: 'TRM-2210', merchantId: 'ORG-1002', name: 'Qas — Till', serial: 'PAX-A920-220114',
    environment: 'core', credentialId: 'CRD-8810', credentialState: 'REPORTING_BLOCKED', generation: 3,
    notAfter: '2026-12-02', icv: 44021, pih: 'YTkwMjExZmQ4OGMzNzdlMjAwMTEyMjMzNDQ1NTY2Nzc4ODk5YWE=',
    lastUploadAt: iso(6), lastContactAt: iso(6), online: true, onDevice: 0, blockedBy: null },

  { id: 'TRM-2211', merchantId: 'ORG-1002', name: 'Qas — Chair 2', serial: 'PAX-A920-220118',
    environment: 'core', credentialId: 'CRD-8811', credentialState: 'ACTIVE', generation: 1,
    notAfter: '2026-12-02', icv: 12880, pih: 'ZTExOTIyYmMwMDQ1OWEzMTAwMTEyMjMzNDQ1NTY2Nzc4ODk5YWE=',
    lastUploadAt: iso(5 * DAY), lastContactAt: iso(5 * DAY), online: false, onDevice: 112,
    blockedBy: 'No network since the shop moved premises' },

  { id: 'TRM-2220', merchantId: 'ORG-1003', name: 'Hadaf — Lane 1', serial: 'SUNMI-T2-991200',
    environment: 'simulation', credentialId: null, credentialState: null, generation: 1,
    notAfter: null, icv: 0, pih: null,
    lastUploadAt: null, lastContactAt: iso(70), online: true, onDevice: 0, blockedBy: null },

  { id: 'TRM-2230', merchantId: 'ORG-1004', name: 'Yasmin — Shop', serial: 'SUNMI-V2-773001',
    environment: 'simulation', credentialId: null, credentialState: null, generation: 1,
    notAfter: null, icv: 0, pih: null,
    lastUploadAt: null, lastContactAt: null, online: false, onDevice: 0, blockedBy: null },

  { id: 'TRM-2240', merchantId: 'ORG-1005', name: 'Safwa — Bay 1', serial: 'INGENICO-551022',
    environment: 'core', credentialId: null, credentialState: null, generation: 1,
    notAfter: null, icv: 0, pih: null,
    lastUploadAt: null, lastContactAt: iso(10 * DAY), online: false, onDevice: 0, blockedBy: null },

  { id: 'TRM-2250', merchantId: 'ORG-1006', name: 'Lamar — Counter', serial: 'SUNMI-V2-662110',
    environment: 'core', credentialId: 'CRD-9930', credentialState: 'REVOKED', generation: 2,
    notAfter: '2026-11-30', icv: 5521, pih: 'NGYyMjExYWE5OTAwNTVjYzAwMTEyMjMzNDQ1NTY2Nzc4ODk5YWE=',
    lastUploadAt: iso(2 * DAY), lastContactAt: iso(40), online: true, onDevice: 0, blockedBy: null },
]

/**
 * Documents.
 *
 * `deadlineAt = issuedAt + 24h`, as Central computes it. `onDevice` rows have
 * no documentId because Central has never seen them — the ICV is the only
 * handle, and that is the honest way to show something we do not hold.
 */
function build() {
  const out = []
  let n = 0

  const push = (d, over) => {
    n += 1
    const issuedAt = over.issuedAt
    return out.push({
      documentId: over.onDevice ? null : `DOC-${70000 + n}`,
      uuid: `${(n * 7919).toString(16).padStart(8, '0')}-4a2e-4f17-9b${(n % 90) + 10}-${String(500000 + n)}`,
      merchantId: d.merchantId, merchantName: MERCHANTS.find((m) => m.id === d.merchantId)?.name,
      deviceId: d.id, deviceName: d.name,
      credentialId: d.credentialId, environment: d.environment,
      invoiceHash: `${(n * 104729).toString(16).padStart(10, '0')}LmQ9ZmE=`,
      deadlineAt: new Date(new Date(issuedAt).getTime() + 24 * 3600e3).toISOString(),
      pihGap: false, attempts: 0, reportedAt: null, messages: [],
      ...over,
    })
  }

  for (const d of DEVICES) {
    if (d.icv === 0) continue
    const settled = 5

    for (let i = 0; i < settled; i += 1) {
      const type = i === 3 ? 381 : 388
      push(d, {
        icv: d.icv - settled + i, documentType: type,
        totalH: 1500 + i * 2350, issuedAt: iso(60 * (i + 4)),
        state: i === 1 ? 'REPORTED_WITH_WARNINGS' : 'REPORTED',
        attempts: 1, reportedAt: iso(60 * (i + 4) - 2),
        messages: i === 1
          ? [{ type: 'WARNING', code: 'BR-KSA-F-06', category: 'rounding',
               message: 'Rounding amount differs from the computed value by 0.01' }]
          : [],
      })
    }

    /* Open at Central. */
    const atCentral = d.credentialState === 'REPORTING_BLOCKED' ? 14
      : d.credentialState === 'REVOKED' ? 6
      : d.online ? 3 : 0

    for (let i = 0; i < atCentral; i += 1) {
      const blocked = d.credentialState === 'REPORTING_BLOCKED'
      const revoked = d.credentialState === 'REVOKED'
      /* One past its deadline, one the gateway answered 409 to, one rejected —
         so every tier of the sync centre has something in it. */
      const state = blocked ? 'CREDENTIAL_BLOCKED'
        : revoked ? (i === 0 ? 'LATE' : i === 1 ? 'RECONCILE_REQUIRED' : 'QUEUED')
        : i === 0 ? 'RETRYING' : i === 1 ? 'REJECTED' : 'QUEUED'

      push(d, {
        icv: d.icv + i + 1, documentType: i === 2 ? 381 : 388,
        totalH: 900 + i * 1750,
        issuedAt: state === 'LATE' ? iso(30 * 60) : iso(20 * (i + 1) + 5),
        state,
        attempts: state === 'RETRYING' ? 4 : state === 'REJECTED' ? 1 : 0,
        pihGap: revoked && i === 2,
        messages: state === 'REJECTED'
          ? [{ type: 'ERROR', code: 'BR-KSA-16', category: 'invoice',
               message: 'Invoice counter value is not sequential for this credential' }]
          : state === 'RETRYING'
          ? [{ type: 'ERROR', code: 'AUTHORITY_UNREACHABLE', category: 'transport',
               message: 'Gateway returned 503; next attempt in 8 min' }]
          : [],
      })
    }

    /* Still on the terminal. Central has never seen these. */
    for (let i = 0; i < d.onDevice; i += 1) {
      push(d, {
        onDevice: true,
        icv: d.icv + atCentral + i + 1, documentType: i % 11 === 0 ? 381 : 388,
        totalH: 1100 + i * 820,
        /* Spread across the last few days, so some are already past 24h. */
        issuedAt: iso(40 * (i + 1) + 120),
        state: 'QUEUED', attempts: 0,
      })
    }
  }

  return out.sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt))
}

let DOCS = build()

const LOGS = [
  { id: 'LOG-9001', at: iso(14), merchantId: 'ORG-1001', deviceId: 'TRM-2201',
    endpoint: 'upload', status: 202, ms: 412, code: null,
    message: 'Document accepted into the reporting queue', correlationId: 'c9f1-8821-ab02' },
  { id: 'LOG-9002', at: iso(38), merchantId: 'ORG-1001', deviceId: 'TRM-2203',
    endpoint: 'reportingPage', status: 200, ms: 119, code: null,
    message: 'Reporting status page returned (12 rows)', correlationId: 'c9f1-8821-ab19' },
  { id: 'LOG-9003', at: iso(96), merchantId: 'ORG-1002', deviceId: 'TRM-2210',
    endpoint: 'upload', status: 409, ms: 221, code: 'credential_not_active',
    message: 'Credential is REPORTING_BLOCKED; keep the document and retry later', correlationId: 'd220-1192-77a1' },
  { id: 'LOG-9004', at: iso(140), merchantId: 'ORG-1003', deviceId: 'TRM-2220',
    endpoint: 'sample', status: 200, ms: 980, code: null,
    message: 'simplified-invoice — PASS', correlationId: 'e118-3302-5510' },
  { id: 'LOG-9005', at: iso(300), merchantId: 'ORG-1005', deviceId: 'TRM-2240',
    endpoint: 'onboardingCsr', status: 400, ms: 150, code: 'otp_rejected',
    message: 'ZATCA rejected the OTP (HTTP 400). The owner must enter a new one; the OTP is never retried.',
    correlationId: 'f771-9921-0034' },
  { id: 'LOG-9006', at: iso(430), merchantId: 'ORG-1002', deviceId: 'TRM-2211',
    endpoint: 'upload', status: 409, ms: 90, code: 'icv_conflict',
    message: 'Same ICV with a different hash — the stored document was not overwritten', correlationId: 'a004-2231-9980' },
  { id: 'LOG-9007', at: iso(620), merchantId: 'ORG-1006', deviceId: 'TRM-2250',
    endpoint: 'credential', status: 503, ms: 40, code: 'zatca_vault_unavailable',
    message: 'Central cannot read its key store; nothing was stored', correlationId: 'b991-4420-1180' },
]

/*───────────────────────────────────────────────────────── derived figures ──*/

const deviceOf = (id) => DEVICES.find((d) => d.id === id)
const merchantOf = (id) => MERCHANTS.find((m) => m.id === id)

/** Minutes left before the 24h reporting deadline; negative once past it. */
export const minutesToDeadline = (doc) =>
  Math.round((new Date(doc.deadlineAt) - Date.now()) / 60000)

/** Central alerts the owner at deadline − 6h. Same threshold here. */
export const atRisk = (doc) => {
  const m = minutesToDeadline(doc)
  return m > 0 && m <= 6 * 60
}
export const overdue = (doc) => minutesToDeadline(doc) <= 0

/** Which of the three tiers a document sits in. */
export const tierOf = (doc) =>
  doc.onDevice ? 'onDevice' : (REPORTING_STATE[doc.state]?.tier ?? 'settled')

function summary() {
  const open = DOCS.filter((d) => tierOf(d) !== 'settled')
  const onDevice = DOCS.filter((d) => d.onDevice)
  const atCentral = DOCS.filter((d) => tierOf(d) === 'atCentral')
  const attention = DOCS.filter((d) => tierOf(d) === 'attention')

  return {
    merchants: MERCHANTS.length,
    merchantsActive: MERCHANTS.filter((m) => m.onboarding === 'ACTIVE').length,
    merchantsOnboarding: MERCHANTS.filter(
      (m) => !['ACTIVE', 'REVOKED', 'EXPIRED'].includes(m.onboarding)).length,

    devices: DEVICES.length,
    devicesOnline: DEVICES.filter((d) => d.online).length,
    devicesOffline: DEVICES.filter((d) => !d.online).length,
    certsExpiring: DEVICES.filter((d) => d.notAfter &&
      new Date(d.notAfter) - Date.now() < 60 * 864e5).length,

    documents: DOCS.length,
    reported: DOCS.filter((d) => d.state.startsWith('REPORTED')).length,
    rejected: DOCS.filter((d) => d.state === 'REJECTED').length,

    /* The three tiers, which is what the sync centre acts on. */
    onDevice: onDevice.length,
    atCentral: atCentral.length,
    attention: attention.length,

    /* The deadline is the figure that actually matters: a document past 24h is
       a compliance breach whoever is at fault. */
    atRisk: open.filter(atRisk).length,
    overdue: open.filter(overdue).length,

    openValueH: open.reduce((n, d) => n + d.totalH, 0),
    oldestOpenAt: open.length
      ? open.reduce((a, b) => (new Date(a.issuedAt) < new Date(b.issuedAt) ? a : b)).issuedAt
      : null,

    simulated: IS_SIMULATED,
  }
}

/**
 * Fixture answers for the relay tester.
 *
 * Shapes are from device-runtime-v1.yaml. The refusals matter more than the
 * successes: an upload onto a REPORTING_BLOCKED credential really does come
 * back 409 credential_not_active, and the tester should show that rather
 * than a cheerful 202 that would never happen.
 */
function fixtureResponse(endpoint, dev, sampleId, body) {
  const problem = (status, error, message, extra = {}) => ({
    status, statusText: error, body: { ok: false, error, message, ...extra },
  })

  switch (endpoint) {
    case 'onboarding':
      return { status: 200, statusText: 'OK', body: {
        onboardingId: `ONB-${dev.id}`, generation: dev.generation,
        environment: dev.environment,
        state: merchantOf(dev.merchantId)?.onboarding ?? 'AWAITING_OTP',
        complianceCertificateBase64: dev.credentialId ? 'MIIB…(compliance certificate)' : null,
        samplesRequired: SAMPLES.map((s) => ({
          sampleId: s.id, documentType: s.documentType, transactionFlags: '0200000',
          verdict: dev.credentialState === 'ACTIVE' ? 'PASS' : null,
        })),
        lastAuthorityCode: null,
        renewsCredentialId: dev.generation > 1 ? `${dev.credentialId}-prev` : null,
      } }

    case 'onboardingCsr':
      if (merchantOf(dev.merchantId)?.onboarding === 'OTP_REJECTED') {
        return problem(400, 'otp_rejected',
          'ZATCA rejected the OTP. It is never retried — the owner enters a new one.')
      }
      return { status: 202, statusText: 'Accepted', body: {
        onboardingId: `ONB-${dev.id}`, state: 'COMPLIANCE_CSID_REQUESTING' } }

    case 'sample':
      return { status: 200, statusText: 'OK', body: {
        sampleId, verdict: 'PASS', messages: [] } }

    case 'credential':
      if (!dev.credentialId) {
        return problem(404, 'credential_not_found', 'This terminal has no credential yet.')
      }
      if (dev.credentialState === 'REVOKED') {
        return problem(410, 'credential_revoked', 'The credential was revoked.',
          { credentialId: dev.credentialId, generation: dev.generation })
      }
      return { status: 200, statusText: 'OK', body: {
        credentialId: dev.credentialId, generation: dev.generation,
        environment: dev.environment, state: dev.credentialState,
        certificateBase64: 'MIIC…(production certificate — no secret in this response)',
        serial: '1477403chars…', notAfter: dev.notAfter,
        confirmationNonce: 'b7c1…', renewalWindowStart: dev.notAfter,
      } }

    case 'confirmation':
      return { status: 200, statusText: 'OK', body: {
        credentialId: dev.credentialId, state: 'ACTIVE', confirmedAt: new Date().toISOString() } }

    case 'upload': {
      if (!dev.credentialId) {
        return problem(409, 'credential_not_active', 'This terminal has no active credential.')
      }
      if (dev.credentialState === 'REPORTING_BLOCKED') {
        return problem(409, 'credential_reporting_blocked',
          'Keep the document and retry later.', { retryAfterSeconds: 900,
            credentialId: dev.credentialId })
      }
      if (dev.credentialState === 'REVOKED') {
        return problem(410, 'credential_revoked',
          'The credential was revoked; this document cannot be reported under another.',
          { credentialId: dev.credentialId, generation: dev.generation })
      }
      if (body?.transactionFlags && !/^02\d{5}$/.test(body.transactionFlags)) {
        return problem(422, 'clearance_not_supported',
          'Standard B2B clearance is not implemented. Simplified flags are 02xxxxx.')
      }
      if (Number(body?.icv) && Number(body.icv) <= dev.icv) {
        return problem(409, 'icv_conflict',
          `ICV ${body.icv} already exists for this credential with a different hash. The stored document is never overwritten.`)
      }
      const issued = body?.issuedAt ?? new Date().toISOString()
      return { status: 202, statusText: 'Accepted', body: {
        documentId: `DOC-${Date.now().toString(36)}`, reportingState: 'QUEUED',
        deadlineAt: new Date(new Date(issued).getTime() + 24 * 3600e3).toISOString() } }
    }

    case 'reportingPage': {
      const mine = DOCS.filter((d) => d.deviceId === dev.id && !d.onDevice).slice(0, 3)
      return { status: 200, statusText: 'OK', body: {
        items: mine.map((d) => ({
          documentId: d.documentId, credentialId: d.credentialId, icv: d.icv,
          uuid: d.uuid, invoiceHash: d.invoiceHash, state: d.state,
          attempts: d.attempts, deadlineAt: d.deadlineAt, reportedAt: d.reportedAt,
          pihGap: d.pihGap, messages: d.messages,
        })),
        nextCursor: mine.length ? `cur_${mine[mine.length - 1].icv}` : null,
      } }
    }

    default:
      return problem(501, 'not_implemented', 'No fixture for this operation.')
  }
}

/*──────────────────────────────────────────────────────────────── the API ──*/

const decorate = (d) => {
  const dev = deviceOf(d.deviceId) ?? {}
  return {
    ...d,
    tier: tierOf(d),
    deviceOnline: Boolean(dev.online),
    deviceBlockedBy: dev.blockedBy ?? null,
    credentialState: dev.credentialState ?? null,
    minutesLeft: minutesToDeadline(d),
    atRisk: atRisk(d),
    overdue: overdue(d),
    frozen: Boolean(REPORTING_STATE[d.state]?.frozen),
  }
}

export const zatcaService = {
  summary: () => call(CONSOLE_ENDPOINTS.summary, summary),

  merchants: () => call(CONSOLE_ENDPOINTS.merchants, () => MERCHANTS.map((m) => {
    const devices = DEVICES.filter((d) => d.merchantId === m.id)
    const docs = DOCS.filter((d) => d.merchantId === m.id)
    const open = docs.filter((d) => tierOf(d) !== 'settled')
    return {
      ...m,
      devices: devices.length,
      devicesOffline: devices.filter((d) => !d.online).length,
      open: open.length,
      overdue: open.filter(overdue).length,
    }
  })),

  merchant: (id) => call(`${CONSOLE_ENDPOINTS.merchants}/${id}`, () => merchantOf(id) ?? null),

  devices: () => call(CONSOLE_ENDPOINTS.devices, () => DEVICES.map((d) => {
    const docs = DOCS.filter((x) => x.deviceId === d.id)
    const open = docs.filter((x) => tierOf(x) !== 'settled')
    return {
      ...d,
      merchantName: merchantOf(d.merchantId)?.name,
      /* Onboarding belongs to the credential, not the merchant. A merchant
         with one blocked credential and one healthy one must not show both
         terminals as blocked — that is how an engineer gets sent to the
         wrong till. The merchant's state is only the fallback for a terminal
         that has no credential of its own yet. */
      onboarding: d.credentialState && CREDENTIAL_STATE[d.credentialState]
        ? ({ ACTIVE: 'ACTIVE', REPORTING_BLOCKED: 'REPORTING_BLOCKED',
             REVOKED: 'REVOKED', DELIVERY_READY: 'DELIVERY_READY' }[d.credentialState]
           ?? merchantOf(d.merchantId)?.onboarding)
        : merchantOf(d.merchantId)?.onboarding,
      offlineMinutes: d.lastContactAt
        ? Math.round((Date.now() - new Date(d.lastContactAt)) / 60000) : null,
      open: open.length,
      atCentral: open.filter((x) => tierOf(x) === 'atCentral').length,
      overdue: open.filter(overdue).length,
    }
  })),

  documents: () => call(CONSOLE_ENDPOINTS.documents, () => DOCS.map(decorate)),

  /** Everything not yet settled — what the sync centre works on. */
  open: () => call(CONSOLE_ENDPOINTS.documents, () =>
    DOCS.filter((d) => tierOf(d) !== 'settled').map(decorate)),

  /** The operator's queue, matching `zatca-relay-operator.js attention`. */
  attention: () => call(CONSOLE_ENDPOINTS.attention, () =>
    DOCS.filter((d) => tierOf(d) === 'attention').map(decorate)),

  logs: () => call(CONSOLE_ENDPOINTS.logs, () => LOGS.map((l) => ({
    ...l,
    merchantName: merchantOf(l.merchantId)?.name,
    deviceName: deviceOf(l.deviceId)?.name,
    endpointLabel: RELAY_ENDPOINTS[l.endpoint]?.label ?? l.endpoint,
  }))),

  /**
   * Act on a selection.
   *
   * The caller passes the rows it showed the operator. This sorts them into
   * the three tiers and applies the only action each one allows, then reports
   * what it did and — just as important — what it refused and why. A silent
   * skip would let an operator believe 112 documents were sent when none were.
   */
  run: async (ids) => {
    const chosen = DOCS.filter((d) => ids.includes(d.documentId ?? `${d.deviceId}:${d.icv}`))

    const onDevice  = chosen.filter((d) => d.onDevice)
    const atCentral = chosen.filter((d) => tierOf(d) === 'atCentral')
    const refused   = chosen.filter((d) => !d.onDevice && tierOf(d) !== 'atCentral')

    /* Tier 1 — the terminal holds them. All we can do is ask it to flush when
       it next polls, and it will not poll at all while it is unreachable. */
    const flushed = [...new Set(onDevice.map((d) => d.deviceId))]
      .map((id) => ({ deviceId: id, name: deviceOf(id)?.name,
                      online: Boolean(deviceOf(id)?.online),
                      documents: onDevice.filter((d) => d.deviceId === id).length }))

    for (const f of flushed) {
      /* eslint-disable-next-line no-await-in-loop */
      await act(CONSOLE_ENDPOINTS.flushDevice.replace('{deviceId}', f.deviceId), {}, () => ({ ok: true }))
    }

    /* Tier 2 — clear the backoff. The worker does the rest on its next cycle. */
    let nudged = []
    if (atCentral.length) {
      await act(CONSOLE_ENDPOINTS.retryNow,
        { documentIds: atCentral.map((d) => d.documentId) }, () => ({ ok: true }))
      nudged = atCentral.map((d) => d.documentId)

      DOCS = DOCS.map((d) => (nudged.includes(d.documentId)
        ? { ...d, state: d.state === 'LATE' ? 'LATE' : 'QUEUED', nextAttemptAt: new Date().toISOString() }
        : d))
    }

    return {
      at: new Date().toISOString(),
      simulated: IS_SIMULATED,
      flushed,
      flushedOffline: flushed.filter((f) => !f.online).length,
      nudged: nudged.length,
      refused: refused.map((d) => ({
        id: d.documentId, icv: d.icv, state: d.state,
        why: REPORTING_STATE[d.state]?.frozen
          ? 'Frozen — ZATCA answered 400. A corrective note is the only route.'
          : REPORTING_STATE[d.state]?.tier === 'attention'
          ? 'Needs an operator decision, not a retry.'
          : 'A worker holds a lease on it right now.',
      })),
    }
  },

  /**
   * Perform one device-runtime call, as the terminal.
   *
   * The console holds no device token and must not: it is issued to a
   * terminal at registration and stored server-side only as a lookup hash.
   * Central makes the call and hands back what the terminal would have
   * received, so the tester exercises the production path rather than a
   * parallel one that only exists in a test tool.
   *
   * The fixture answers with shapes from device-runtime-v1.yaml, including
   * the refusals, because a tester that only ever shows 200 teaches nobody
   * what a 409 looks like.
   */
  relayCall: async ({ endpoint, deviceId, sampleId, body }) => {
    const ep = RELAY_ENDPOINTS[endpoint]
    if (!ep) throw new Error(`Unknown operation ${endpoint}`)
    const dev = deviceOf(deviceId)
    if (!dev) throw new Error('Pick a terminal first.')

    if (USE_MOCKS) {
      await wait(560)
      return { simulated: true, correlationId: `sim-${Date.now().toString(36)}`,
               ...fixtureResponse(endpoint, dev, sampleId, body) }
    }

    const path = `${CONSOLE_ENDPOINTS.relay}`
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, deviceId, sampleId, body }),
    })
    const payload = await res.json().catch(() => ({}))
    return { simulated: false, status: res.status, statusText: res.statusText,
             correlationId: res.headers.get('x-correlation-id'), body: payload }
  },

  /**
   * An audited operator transition.
   *
   * Mirrors `zatca-relay-operator.js transition`: a reason of at least ten
   * characters, a portal reference where the runbook demands one, and an
   * append-only audit row. Validated here as well as on the server, so the
   * screen cannot offer a decision the service would refuse.
   */
  transition: async ({ documentId, to, reason, proof }) => {
    if (!reason || reason.trim().length < MIN_REASON) {
      throw new Error(`A reason of at least ${MIN_REASON} characters is required.`)
    }
    const doc = DOCS.find((d) => d.documentId === documentId)
    if (!doc) throw new Error('Document not found.')
    if (REPORTING_STATE[doc.state]?.frozen) {
      throw new Error('This document is frozen. No operator transition exists for it.')
    }
    if (to === 'REPORTED' && !proof?.trim()) {
      throw new Error('A ZATCA portal reference is required to record it as reported.')
    }

    const out = await act(
      CONSOLE_ENDPOINTS.transition.replace('{documentId}', documentId),
      { to, reason, zatcaProof: proof ?? null },
      () => ({ ok: true }))

    DOCS = DOCS.map((d) => (d.documentId === documentId
      ? { ...d, state: to, reportedAt: to === 'REPORTED' ? new Date().toISOString() : d.reportedAt }
      : d))

    return { ...out, documentId, to, at: new Date().toISOString() }
  },
}
