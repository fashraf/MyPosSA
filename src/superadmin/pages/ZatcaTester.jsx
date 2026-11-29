import { useMemo, useState } from 'react'
import { Copy, Play, Send, Terminal } from 'lucide-react'
import { ENVIRONMENTS, IS_SIMULATED, RELAY_ENDPOINTS, zatcaService } from '../services/zatca'
import { Async, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import SearchSelect from '../components/SearchSelect'
import { usePanel } from '../lib'
import { useToast } from '../toast'
import { SimulationBanner, ZATCA_NAV } from './Zatca'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/**
 * The request templates.
 *
 * Every path, method and body shape is from device-runtime-v1.yaml v1.2.0.
 * `body: null` means the route takes none. `refusals` lists what the spec
 * says can come back, so the operator reads a 409 as a documented outcome
 * rather than a mystery.
 *
 * All of these are device-scoped and authenticate with the device bearer
 * token, which the console does not hold and must never hold — it is issued
 * to a terminal at registration. The console sends through Central, which
 * does the call as the device. That is stated on screen, not assumed.
 */
const TEMPLATES = {
  onboarding: {
    ...RELAY_ENDPOINTS.onboarding,
    group: 'Onboarding',
    note: 'Reads the latest onboarding state for the terminal.',
    body: null,
    refusals: ['401 unauthorised', '503 zatca_vault_unavailable'],
  },
  onboardingCsr: {
    ...RELAY_ENDPOINTS.onboardingCsr,
    group: 'Onboarding',
    note: 'Starts onboarding. The CSR is built on the device from a key that never leaves the KeyStore.',
    body: { csrBase64: '<device CSR, base64>' },
    refusals: ['400 otp_rejected — a wrong OTP is 400, not 401', '409 onboarding_in_progress'],
  },
  sample: {
    ...RELAY_ENDPOINTS.sample,
    group: 'Onboarding',
    note: 'Submits one signed compliance sample. sampleId is simplified-invoice, -credit-note or -debit-note.',
    body: { uuid: '<uuid v4>', invoiceHash: '<base64, ≤88>', signedXmlBase64: '<signed XML, base64>' },
    refusals: ['409 sample_state_conflict', '502 authority_unreachable (retryable, retryAfterSeconds)'],
  },
  credential: {
    ...RELAY_ENDPOINTS.credential,
    group: 'Credential',
    note: 'Returns the production certificate only. There is no secret, envelope or transport key in this response.',
    body: null,
    refusals: ['404 no credential', '410 credential_revoked', '503 zatca_vault_unavailable'],
  },
  confirmation: {
    ...RELAY_ENDPOINTS.confirmation,
    group: 'Credential',
    note: 'The device proves it installed the certificate by signing the nonce with the CSR key.',
    body: { confirmationNonce: '<nonce from the credential response>', signatureBase64: '<ECDSA P-256>' },
    refusals: ['400 bad signature', '409 state conflict'],
  },
  upload: {
    ...RELAY_ENDPOINTS.upload,
    group: 'Reporting',
    note: 'Puts one signed simplified document into the 24-hour queue. Idempotent on terminal + credential + ICV + hash.',
    body: {
      credentialId: '<credential>', icv: 1, pih: '<base64(hex(sha256)), 88 chars>',
      uuid: '<uuid v4>', invoiceHash: '<base64(raw sha256), 44 chars>',
      documentType: 388, transactionFlags: '0200000',
      issuedAt: '<RFC3339>', signedXmlBase64: '<signed XML, base64>',
    },
    refusals: [
      '200 exact replay of an accepted document',
      '202 accepted into the queue',
      '409 icv_conflict — same ICV, different hash; the stored document is never overwritten',
      '409 uuid_conflict',
      '409 credential_not_active / credential_retired_grace_expired / credential_reporting_blocked',
      '422 document_mismatch — a declared field does not match the signed XML',
      '422 document_signature_invalid',
      '422 clearance_not_supported — flags 01…',
    ],
  },
  reportingPage: {
    ...RELAY_ENDPOINTS.reportingPage,
    group: 'Reporting',
    note: 'Pulls reporting status in upload order. `after` is an opaque per-device cursor.',
    body: null,
    query: { limit: 50 },
    refusals: ['400 bad cursor', '401 unauthorised'],
  },
}

/**
 * A Postman for this relay, and only this relay.
 *
 * Pointing it at FATOORA directly would be the wrong tool: nothing in this
 * platform talks to the authority except Central, so a tester that bypassed
 * Central would exercise a path that does not exist in production.
 */
export function ZatcaTester() {
  const toast = useToast()
  const devices = usePanel(() => zatcaService.devices(), [])

  const [key, setKey] = useState('upload')
  const [deviceId, setDeviceId] = useState(null)
  const [sampleId, setSampleId] = useState('simplified-invoice')
  const [body, setBody] = useState(() => JSON.stringify(TEMPLATES.upload.body, null, 2))
  const [sending, setSending] = useState(false)
  const [armed, setArmed] = useState(false)
  const [result, setResult] = useState(null)

  const tpl = TEMPLATES[key]
  const all = devices.data ?? []
  const device = all.find((d) => d.id === deviceId) ?? all[0]
  const production = device?.environment === 'core'

  const path = useMemo(() => (tpl.path ?? '')
    .replace('{deviceId}', device?.id ?? '{deviceId}')
    .replace('{sampleId}', sampleId), [tpl, device, sampleId])

  const pick = (k) => {
    setKey(k)
    setBody(TEMPLATES[k].body ? JSON.stringify(TEMPLATES[k].body, null, 2) : '')
    setResult(null)
    setArmed(false)
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ••••••••  (device token — held by Central, never by this console)',
    'Cache-Control': 'no-store',
  }

  const send = async () => {
    setSending(true)
    const started = performance.now()
    try {
      const out = await zatcaService.relayCall({
        endpoint: key, deviceId: device?.id, sampleId,
        body: tpl.body ? JSON.parse(body || '{}') : null,
      })
      setResult({ ...out, ms: Math.round(performance.now() - started), at: new Date().toISOString() })
    } catch (e) {
      setResult({ status: 0, simulated: IS_SIMULATED, error: e.message,
                  ms: Math.round(performance.now() - started), at: new Date().toISOString() })
      toast.error('Request failed', e.message)
    } finally { setSending(false); setArmed(false) }
  }

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`) }
    catch { toast.error('Could not reach the clipboard') }
  }

  const asCurl = `curl -X ${tpl.method} '${ENVIRONMENTS[device?.environment ?? 'simulation']?.relayBase ?? 'https://api.nazad.sa'}${path}' \\
  -H 'Authorization: Bearer $DEVICE_TOKEN' \\
  -H 'Content-Type: application/json'${tpl.body ? ` \\\n  -d '${body.replace(/\n\s*/g, '')}'` : ''}`

  const groups = [...new Set(Object.values(TEMPLATES).map((t) => t.group))]

  return (
    <div>
      <PageHeader title="Relay tester" icon={Terminal}
                  description="The device-runtime routes, with the request the spec defines and the refusals it documents." />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 230px) minmax(0, 1fr)' }}>
          {/* ── the operations ── */}
          <nav className="rounded-xl border overflow-hidden self-start" style={CARD}>
            {groups.map((g) => (
              <div key={g}>
                <p className="px-3 py-2 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                   style={{ color: 'var(--text3)', background: 'var(--bg2)',
                            borderBottom: '1px solid var(--border)' }}>{g}</p>
                {Object.entries(TEMPLATES).filter(([, t]) => t.group === g).map(([k, t]) => (
                  <button key={k} onClick={() => pick(k)}
                          className="w-full text-start px-3 py-2 flex items-center gap-2"
                          style={{ borderBottom: '1px solid var(--border)',
                                   background: key === k ? 'var(--primary-light)' : undefined,
                                   color: key === k ? 'var(--primary)' : 'var(--text2)' }}>
                    <span className="font-mono text-[length:calc(11px*var(--fz))] shrink-0 w-10"
                          style={{ color: key === k ? 'var(--primary)' : 'var(--text3)' }}>
                      {t.method}
                    </span>
                    <span className="text-[length:calc(12.5px*var(--fz))] truncate">{t.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="space-y-3 min-w-0">
            {/* ── the request ── */}
            <div className="rounded-xl border p-4 space-y-3" style={CARD}>
              <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
                     skeleton={<Skeleton rows={3} />}>
                <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <label className="block">
                    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Terminal</span>
                    <div className="mt-1">
                      <SearchSelect value={device?.id} onChange={setDeviceId} clearable={false}
                                    options={all.map((d) => ({
                                      value: d.id,
                                      label: `${d.name} · ${d.environment === 'core' ? 'Production' : 'Simulation'}` }))} />
                    </div>
                  </label>
                  {key === 'sample' && (
                    <label className="block">
                      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Sample</span>
                      <div className="mt-1">
                        <SearchSelect value={sampleId} onChange={setSampleId} clearable={false}
                                      options={['simplified-invoice', 'simplified-credit-note',
                                                'simplified-debit-note']
                                        .map((v) => ({ value: v, label: v }))} />
                      </div>
                    </label>
                  )}
                </div>
              </Async>

              <div className="rounded-lg border px-3 py-2 font-mono text-[length:calc(12.5px*var(--fz))] break-all"
                   style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
                <span className="font-bold" style={{ color: 'var(--primary)' }}>{tpl.method}</span>{' '}
                <span style={{ color: 'var(--text2)' }}>{path}</span>
              </div>

              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{tpl.note}</p>

              <div>
                <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1"
                   style={{ color: 'var(--text3)' }}>Headers</p>
                <dl className="rounded-lg border px-3 py-2"
                    style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
                  {Object.entries(headers).map(([k, v]) => (
                    <div key={k} className="flex gap-2 text-[length:calc(11.5px*var(--fz))] font-mono">
                      <dt style={{ color: 'var(--text3)' }}>{k}:</dt>
                      <dd className="min-w-0 break-all" style={{ color: 'var(--text2)' }}>{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
                  The device token is never sent to the browser. Central performs the call as the
                  terminal and returns what the terminal would have received.
                </p>
              </div>

              {tpl.body && (
                <div>
                  <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1"
                     style={{ color: 'var(--text3)' }}>Body</p>
                  <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10}
                            spellCheck={false}
                            className="w-full px-3 py-2 rounded-lg border text-[length:calc(11.5px*var(--fz))] font-mono outline-none resize-y"
                            style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                     color: 'var(--text2)' }} />
                </div>
              )}

              {/* Production is armed separately. A console that can report an
                  invoice to the live authority by one misplaced click is a
                  console that eventually does. */}
              {production && (
                <label className="rounded-lg border px-3 py-2 flex items-start gap-2 cursor-pointer"
                       style={{ background: 'var(--danger-light)', borderColor: 'var(--danger)' }}>
                  <input type="checkbox" checked={armed} onChange={(e) => setArmed(e.target.checked)}
                         className="mt-0.5" />
                  <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                    <strong>This terminal is on the production gateway.</strong> Tick to arm the
                    request. A reported document cannot be withdrawn.
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Ghost onClick={() => copy(asCurl, 'curl')} icon={Copy}>Copy as curl</Ghost>
                  {tpl.body && (
                    <Ghost onClick={() => setBody(JSON.stringify(tpl.body, null, 2))} icon={Play}>
                      Reset body
                    </Ghost>
                  )}
                </div>
                <button onClick={send} disabled={sending || !device || (production && !armed)}
                        className="px-4 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-2 disabled:opacity-50"
                        style={{ background: production ? 'var(--danger)' : 'var(--primary)',
                                 color: '#fff' }}>
                  <Send className="w-4 h-4" />
                  {sending ? 'Sending' : production ? 'Send to production' : 'Send'}
                </button>
              </div>
            </div>

            {/* ── the response ── */}
            {result && <Response result={result} onCopy={copy} />}

            {/* ── what the spec says can come back ── */}
            <div className="rounded-xl border p-4" style={CARD}>
              <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1.5"
                 style={{ color: 'var(--text3)' }}>Documented outcomes</p>
              <ul className="space-y-1">
                {tpl.refusals.map((r) => {
                  const code = r.slice(0, 3)
                  const ok = code.startsWith('2')
                  return (
                    <li key={r} className="flex gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                      <span className="font-mono font-bold shrink-0 w-8"
                            style={{ color: ok ? 'var(--success)' : 'var(--warning)' }}>{code}</span>
                      <span>{r.slice(4)}</span>
                    </li>
                  )
                })}
              </ul>
              <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
                Errors use the Problem shape:{' '}
                <span className="font-mono text-[length:calc(11.5px*var(--fz))]">
                  {'{ ok: false, error, message, retryAfterSeconds? }'}
                </span>. It is a closed schema — an unexpected field means a version mismatch.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Response({ result, onCopy }) {
  const tone = result.status >= 500 ? 'var(--danger)'
    : result.status >= 400 ? 'var(--warning)'
    : result.status >= 200 ? 'var(--success)' : 'var(--danger)'

  const text = JSON.stringify(result.body ?? { error: result.error }, null, 2)

  return (
    <div className="rounded-xl border overflow-hidden" style={CARD}>
      <header className="px-4 py-2.5 flex flex-wrap items-center gap-3"
              style={{ borderBottom: '1px solid var(--border)' }}>
        <span className="font-mono font-bold text-[length:calc(15px*var(--fz))]" style={{ color: tone }}>
          {result.status || 'ERR'}
        </span>
        <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
          {result.statusText ?? result.error}
        </span>
        <span className="text-[length:calc(12.5px*var(--fz))] font-mono ms-auto" style={{ color: 'var(--text3)' }}>
          {result.ms} ms
        </span>
        {result.simulated && (
          <span className="px-1.5 py-0.5 rounded text-[length:calc(11.5px*var(--fz))]"
                style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}>
            simulated — not a ZATCA answer
          </span>
        )}
        <Ghost onClick={() => onCopy(text, 'Response')} icon={Copy}>Copy</Ghost>
      </header>

      {result.correlationId && (
        <p className="px-4 py-1.5 text-[length:calc(12.5px*var(--fz))] font-mono"
           style={{ color: 'var(--text3)', borderBottom: '1px solid var(--border)' }}>
          correlation {result.correlationId}
        </p>
      )}

      <pre className="p-4 overflow-auto text-[length:calc(11.5px*var(--fz))] font-mono"
           style={{ maxHeight: '38vh', color: 'var(--text2)' }}>{text}</pre>
    </div>
  )
}

const Ghost = ({ onClick, icon: Icon, children }) => (
  <button onClick={onClick}
          className="px-2.5 py-1.5 rounded-lg text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
          style={{ color: 'var(--text2)' }}>
    <Icon className="w-3.5 h-3.5" />{children}
  </button>
)
