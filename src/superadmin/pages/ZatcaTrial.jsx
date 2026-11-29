import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, Check, Copy, Download, FileCode2, FlaskConical, Plus, QrCode,
  ShieldCheck, Trash2, X,
} from 'lucide-react'
import {
  PAYMENT_MEANS, TAX_CATEGORY, amt, buildUbl, computeInclusive, qrPayload,
  selfCheck, SELLER_NAME_MAX_BYTES,
} from '../services/zatcaTax'
import { zatcaService } from '../services/zatca'
import { Async, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import SearchSelect from '../components/SearchSelect'
import { usePanel } from '../lib'
import { useToast } from '../toast'
import { SimulationBanner, ZATCA_NAV } from './Zatca'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/** Minor units are 1/10000 SAR, so a typed "12.50" is 125000. */
const toMinor = (text) => {
  const n = Number(String(text).replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? BigInt(Math.round(n * 10000)) : 0n
}
const toQty = (text) => {
  const n = Number(String(text).replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? BigInt(Math.round(n * 1000)) : 0n
}

const BLANK = () => ({ key: Math.random().toString(36).slice(2),
                       name: '', price: '', qty: '1', category: 'S' })

/**
 * The trial document.
 *
 * It composes and prices a document exactly as the terminal would, shows the
 * UBL that would be signed, and stops there. Three things it deliberately
 * does not do:
 *
 *   It does not sign. The device key lives in the Android KeyStore and cannot
 *   be exported — by design. A browser that could produce a complete signed
 *   document would be a browser holding a merchant's private key.
 *
 *   It does not take an ICV from a live chain. A trial that consumed a real
 *   counter would put a hole in a production hash chain, and the hole only
 *   surfaces when ZATCA rejects the next real sale.
 *
 *   It does not submit. There is no "send to ZATCA" button here, because the
 *   only legitimate path to the authority is a document the terminal signed.
 */
export function ZatcaTrial() {
  const toast = useToast()
  const merchants = usePanel(() => zatcaService.merchants(), [])
  const devices = usePanel(() => zatcaService.devices(), [])

  const [merchantId, setMerchantId] = useState(null)
  const [deviceId, setDeviceId] = useState(null)
  const [type, setType] = useState(388)
  const [means, setMeans] = useState(48)
  const [lines, setLines] = useState([
    { ...BLANK(), name: 'Shirt — wash and press', price: '23.00', qty: '3' },
    { ...BLANK(), name: 'Thobe — dry clean', price: '35.50', qty: '1' },
  ])
  const [origin, setOrigin] = useState('')
  const [tab, setTab] = useState('receipt')
  const [built, setBuilt] = useState(null)

  const merchant = (merchants.data ?? []).find((m) => m.id === merchantId)
  const mine = (devices.data ?? []).filter((d) => d.merchantId === merchantId)
  const device = mine.find((d) => d.id === deviceId)

  /* Default to the first merchant, and reset the terminal when the merchant
     changes — a terminal from another merchant would sign with the wrong
     credential, which is the one mistake tenant isolation exists to stop. */
  useEffect(() => {
    if (!merchantId && merchants.data?.length) setMerchantId(merchants.data[0].id)
  }, [merchants.data, merchantId])
  useEffect(() => { setDeviceId(mine[0]?.id ?? null) }, [merchantId, devices.data])

  const priced = useMemo(() => {
    const usable = lines
      .filter((l) => l.name.trim() && toMinor(l.price) > 0n && toQty(l.qty) > 0n)
      .map((l) => ({ name: l.name.trim(), grossPriceMinor: toMinor(l.price),
                     qty: toQty(l.qty), category: l.category }))
    return usable.length ? computeInclusive(usable) : null
  }, [lines])

  const nameBytes = merchant
    ? new TextEncoder().encode(merchant.name).length : 0

  const build = () => {
    if (!merchant || !device || !priced) return
    const now = new Date().toISOString().slice(0, 19)
    const uuid = crypto.randomUUID()
    const qr = qrPayload({
      sellerName: merchant.name, vat: merchant.vat, timestamp: now,
      totalH: priced.grossH, vatH: priced.vatH,
    })

    const doc = {
      /* TEST- prefixed and ICV 0: this document is not in any chain. The
         terminal assigns the real ICV when it signs a real sale. */
      number: `TEST-${device.id}-${String(Date.now()).slice(-6)}`,
      uuid, icv: 0, pih: device.pih, issuedAt: now,
      documentType: type, paymentMeans: means,
      /* A credit or debit note must say which document it corrects. */
      originalInvoice: type === 388 ? null : (origin.trim() || null),
    }

    /* The priced result travels with the built document rather than being
       recomputed by each view — two views deriving the same totals twice is
       two chances for them to disagree. */
    setBuilt({ doc, qr, totals: priced,
               xml: buildUbl({ merchant, device, doc, totals: priced, qr }),
               check: selfCheck(), at: new Date().toISOString() })
    setTab('receipt')
    toast.success('Trial document composed',
                  'Priced and shaped as the terminal would. Not signed, not submitted.')
  }

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`) }
    catch { toast.error('Could not reach the clipboard') }
  }

  const download = (text, filename, mime = 'application/xml') => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }))
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }

  const setLine = (key, patch) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  return (
    <div>
      <PageHeader title="Trial document" icon={FlaskConical}
                  description="Price and shape a document exactly as the terminal would, without making a sale." />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        {/* Said once, at the top, rather than as a badge someone can miss. */}
        <div className="rounded-lg border px-3 py-2 flex items-start gap-2 mb-3"
             style={{ background: 'var(--card2)', borderColor: 'var(--border)' }}>
          <ShieldCheck className="w-4 h-4 mt-px shrink-0" style={{ color: 'var(--primary)' }} />
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            Nothing here is signed, counted or sent. The document number is <span className="font-mono">TEST-</span>
            prefixed and its ICV is <span className="font-mono">0</span>, so it cannot enter a
            terminal's hash chain. Signing needs the device key, which lives in the Android
            KeyStore and cannot be exported.
          </p>
        </div>

        <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 420px) minmax(0, 1fr)' }}>
          {/* ── the composer ── */}
          <div className="rounded-xl border p-4 space-y-3" style={CARD}>
            <Async loading={merchants.loading || devices.loading}
                   error={merchants.error ?? devices.error}
                   onRetry={() => { merchants.retry(); devices.retry() }}
                   skeleton={<Skeleton rows={4} />}>
              <Field label="Merchant">
                <SearchSelect value={merchantId} onChange={setMerchantId} clearable={false}
                              options={(merchants.data ?? []).map((m) => ({ value: m.id, label: m.name }))} />
              </Field>

              <Field label="Terminal"
                     hint={mine.length === 0 ? 'This merchant has no registered terminal.' : null}>
                <SearchSelect value={deviceId} onChange={setDeviceId} clearable={false}
                              options={mine.map((d) => ({ value: d.id, label: d.name }))} />
              </Field>

              {device && (
                <div className="rounded-lg border px-3 py-2 text-[length:calc(12.5px*var(--fz))] space-y-0.5"
                     style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                              color: 'var(--text3)' }}>
                  <p>Environment <span style={{ color: 'var(--text2)' }}>
                    {device.environment === 'core' ? 'Production' : 'Simulation'}</span></p>
                  <p>Live chain is at ICV <span className="font-mono" style={{ color: 'var(--text2)' }}>
                    {device.icv}</span> — untouched by this</p>
                  {!device.credentialId && (
                    <p style={{ color: 'var(--warning)' }}>
                      Not onboarded, so a real document could not be signed on it yet.
                    </p>
                  )}
                </div>
              )}

              {merchant && nameBytes > SELLER_NAME_MAX_BYTES && (
                <Warn>
                  The seller name is {nameBytes} UTF-8 bytes. It is capped at{' '}
                  {SELLER_NAME_MAX_BYTES} at provisioning so the QR's TLV length never needs the
                  BER long form, which the guideline text and the SDK encoder disagree about.
                </Warn>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Field label="Document">
                  <SearchSelect value={type} onChange={(v) => setType(Number(v))} clearable={false}
                                options={[{ value: 388, label: 'Simplified invoice (388)' },
                                          { value: 381, label: 'Credit note (381)' },
                                          { value: 383, label: 'Debit note (383)' }]} />
                </Field>
                {type !== 388 && (
                  <Field label="Original invoice">
                    <Input value={origin} onChange={setOrigin}
                           placeholder="Invoice number this note references" />
                  </Field>
                )}
                <Field label="Payment means">
                  <SearchSelect value={means} onChange={(v) => setMeans(Number(v))} clearable={false}
                                options={Object.entries(PAYMENT_MEANS)
                                  .map(([k, v]) => ({ value: Number(k), label: `${v} (${k})` }))} />
                </Field>
              </div>
            </Async>

            <div>
              <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1.5"
                 style={{ color: 'var(--text3)' }}>Lines</p>
              <p className="text-[length:calc(12.5px*var(--fz))] mb-2" style={{ color: 'var(--text3)' }}>
                Prices are VAT-inclusive shelf prices, as a Saudi till quotes them.
              </p>

              <div className="space-y-2">
                {lines.map((l) => (
                  <div key={l.key} className="grid gap-1.5"
                       style={{ gridTemplateColumns: '1fr 74px 56px 72px 28px' }}>
                    <Input value={l.name} onChange={(v) => setLine(l.key, { name: v })}
                           placeholder="Item" />
                    <Input value={l.price} onChange={(v) => setLine(l.key, { price: v })}
                           placeholder="0.00" mono />
                    <Input value={l.qty} onChange={(v) => setLine(l.key, { qty: v })}
                           placeholder="1" mono />
                    <select value={l.category}
                            onChange={(e) => setLine(l.key, { category: e.target.value })}
                            className="px-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                            style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                     color: 'var(--text)' }}>
                      {Object.keys(TAX_CATEGORY).map((k) => <option key={k} value={k}>{k}</option>)}
                    </select>
                    <button onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                            disabled={lines.length === 1}
                            className="grid place-items-center rounded-lg disabled:opacity-30"
                            style={{ color: 'var(--text3)' }} aria-label="Remove line">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button onClick={() => setLines((ls) => [...ls, BLANK()])}
                      className="mt-2 px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                      style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                               color: 'var(--text)' }}>
                <Plus className="w-3.5 h-3.5" /> Add line
              </button>

              <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
                Discounts are not offered: the engine refuses them with{' '}
                <span className="font-mono">DISCOUNT_NOT_SUPPORTED</span> on tax invoices today.
              </p>
            </div>

            {/* The live totals, before anything is built. */}
            {priced && (
              <div className="rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                {[['Taxable (BT-109)', priced.taxableH],
                  ['VAT (BT-110)', priced.vatH],
                  ['Payable (BT-112)', priced.payableH]].map(([label, v], i) => (
                  <div key={label} className="flex items-center justify-between px-3 py-1.5"
                       style={{ borderTop: i ? '1px solid var(--border)' : undefined,
                                background: i === 2 ? 'var(--bg2)' : undefined }}>
                    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
                    <span className="text-[length:calc(12.5px*var(--fz))] font-mono font-bold"
                          style={{ color: 'var(--text)' }}>SAR {amt(v)}</span>
                  </div>
                ))}
              </div>
            )}

            <button onClick={build} disabled={!merchant || !device || !priced}
                    className="w-full py-2.5 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Compose trial document
            </button>
          </div>

          {/* ── the output ── */}
          <div className="rounded-xl border overflow-hidden" style={CARD}>
            {!built ? (
              <div className="py-16 flex flex-col items-center gap-2 text-center px-6">
                <FileCode2 className="w-5 h-5" style={{ color: 'var(--text3)' }} />
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                  Nothing composed yet
                </p>
                <p className="text-[length:calc(12.5px*var(--fz))] max-w-sm" style={{ color: 'var(--text3)' }}>
                  Pick a merchant and a terminal, enter a line or two, then compose.
                </p>
              </div>
            ) : (
              <>
                <header className="flex items-center justify-between gap-3 px-4"
                        style={{ borderBottom: '1px solid var(--border)' }}>
                  <div className="flex">
                    {[['receipt', 'Receipt'], ['xml', 'XML'], ['technical', 'Technical']]
                      .map(([k, label]) => (
                      <button key={k} onClick={() => setTab(k)}
                              className="px-4 py-2.5 text-[length:calc(12.5px*var(--fz))] font-medium"
                              style={tab === k
                                ? { color: 'var(--primary)', borderBottom: '2px solid var(--primary)' }
                                : { color: 'var(--text3)' }}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Ghost onClick={() => copy(built.xml, 'XML')} icon={Copy}>Copy XML</Ghost>
                    <Ghost onClick={() => download(built.xml, `${built.doc.number}.xml`)}
                           icon={Download}>Download</Ghost>
                  </div>
                </header>

                {tab === 'receipt' && <Receipt built={built} merchant={merchant} device={device} />}

                {tab === 'xml' && (
                  <pre className="p-4 overflow-auto text-[length:calc(11.5px*var(--fz))] leading-relaxed font-mono"
                       style={{ maxHeight: '64vh', color: 'var(--text2)' }}>{built.xml}</pre>
                )}

                {tab === 'technical' && (
                  <Technical built={built} device={device} onCopy={copy} />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/*────────────────────────────────────────────────────────────── the views ──*/

function Receipt({ built, merchant, device }) {
  const t = built.doc
  return (
    <div className="p-5 grid place-items-center" style={{ background: 'var(--bg2)' }}>
      <div className="w-full max-w-[330px] px-5 py-5 text-[length:calc(12.5px*var(--fz))]"
           style={{ background: '#fff', color: '#111', fontFamily: 'ui-monospace, monospace' }}>
        <p className="text-center font-bold">{merchant.name}</p>
        <p className="text-center" dir="rtl">{merchant.nameAr}</p>
        <p className="text-center mt-1">VAT {merchant.vat}</p>
        <p className="text-center">CR {merchant.cr}</p>
        <p className="text-center mt-0.5" style={{ fontSize: 11 }}>
          {merchant.building} {merchant.street}, {merchant.district}, {merchant.city}
        </p>

        <p className="text-center my-2 py-1 font-bold"
           style={{ border: '1px dashed #999' }}>
          {t.documentType === 388 ? 'SIMPLIFIED TAX INVOICE' : 'CREDIT NOTE'}
          <br />فاتورة ضريبية مبسطة
        </p>

        <div style={{ fontSize: 11 }}>
          <Row k="No." v={t.number} />
          <Row k="Date" v={t.issuedAt.replace('T', ' ')} />
          <Row k="Terminal" v={device.name} />
        </div>

        <div className="my-2" style={{ borderTop: '1px dashed #999' }} />

        {built.totals.lines.map((l, i) => (
          <div key={i} className="mb-1">
            <p>{l.name}</p>
            <div className="flex justify-between" style={{ fontSize: 11 }}>
              <span>{Number(l.qty) / 1000} × {amt(l.grossH * 1000n / l.qty)}</span>
              <span>{amt(l.grossH)}</span>
            </div>
          </div>
        ))}

        <div className="my-2" style={{ borderTop: '1px dashed #999' }} />

        <Row k="Total excl. VAT" v={amt(built.totals.taxableH)} />
        <Row k="VAT 15%" v={amt(built.totals.vatH)} />
        <div className="flex justify-between font-bold mt-1 pt-1"
             style={{ borderTop: '1px solid #111' }}>
          <span>Total / الإجمالي</span><span>SAR {amt(built.totals.grossH)}</span>
        </div>

        <div className="mt-3 grid place-items-center">
          <QrBlock payload={built.qr} />
          <p className="mt-1" style={{ fontSize: 10, color: '#666' }}>
            QR carries tags 1–5 only
          </p>
        </div>
      </div>
    </div>
  )
}

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-2">
    <span style={{ color: '#555' }}>{k}</span>
    <span className="text-end" style={{ wordBreak: 'break-all' }}>{v}</span>
  </div>
)

/**
 * A stand-in for the QR symbol.
 *
 * Drawing a real one would need an encoder, and a wrong symbol that scans to
 * the wrong thing is worse than an honest placeholder. The payload is shown
 * in full on the technical tab, where it can be checked.
 */
function QrBlock() {
  return (
    <div className="grid place-items-center"
         style={{ width: 104, height: 104, border: '1px dashed #999', color: '#666' }}>
      <QrCode className="w-7 h-7" />
      <span style={{ fontSize: 9 }}>payload below</span>
    </div>
  )
}

function Technical({ built, device, onCopy }) {
  const facts = [
    ['UUID', built.doc.uuid],
    ['Document number', built.doc.number],
    ['ICV used', `${built.doc.icv} — trial documents take no counter`],
    ['Live chain ICV', `${device.icv} (unchanged)`],
    ['PIH carried', built.doc.pih ?? 'none — this terminal has signed nothing yet'],
    ['Document type', built.doc.documentType],
    ['Transaction flags', '0200000 — simplified'],
    ['Signature', 'Not applied. The device signs; the key cannot leave the KeyStore.'],
    ['Invoice hash', 'Computed by the signer over the canonicalised document.'],
  ]

  return (
    <div className="p-4 space-y-4" style={{ maxHeight: '64vh', overflowY: 'auto' }}>
      <section>
        <H>Document</H>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-start gap-3 py-1.5"
                 style={{ borderBottom: '1px solid var(--border)' }}>
              <dt className="text-[length:calc(12.5px*var(--fz))] w-[150px] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
              <dd className="text-[length:calc(12.5px*var(--fz))] font-mono min-w-0 flex-1"
                  style={{ color: 'var(--text2)', wordBreak: 'break-all' }}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <H right={<Ghost onClick={() => onCopy(built.qr, 'QR payload')} icon={Copy}>Copy</Ghost>}>
          QR payload
        </H>
        <p className="text-[length:calc(12.5px*var(--fz))] mb-1.5" style={{ color: 'var(--text3)' }}>
          BER-TLV, base64. Tags 1 seller, 2 VAT, 3 timestamp, 4 total, 5 VAT amount. Tags 6–9
          (hash, signature, public key, certificate signature) are added by the signer, so this
          payload is incomplete by construction.
        </p>
        <pre className="p-2.5 rounded-lg text-[length:calc(11.5px*var(--fz))] font-mono overflow-auto"
             style={{ background: 'var(--bg2)', color: 'var(--text2)',
                      whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{built.qr}</pre>
        <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
          {built.qr.length} characters. Budget against 700 — the guideline prose and the
          schematron disagree (700 vs 1000), so the smaller holds.
        </p>
      </section>

      <section>
        <H>Rounding</H>
        <p className="text-[length:calc(12.5px*var(--fz))] mb-1.5" style={{ color: 'var(--text3)' }}>
          VAT is extracted once per breakdown from the summed gross, never per line. The figure
          below is what BR-CO-17 / BR-S-09 measure; the tolerance is one halala per line and on
          this path it is proven never to exceed 1 whatever the line count.
        </p>
        {built.totals.deviation.map((d) => (
          <div key={d.category} className="flex items-center justify-between px-3 py-1.5 rounded-lg"
               style={{ background: 'var(--bg2)' }}>
            <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
              Category {d.category}
            </span>
            <span className="text-[length:calc(12.5px*var(--fz))] font-mono"
                  style={{ color: d.dev <= built.totals.toleranceH ? 'var(--success)' : 'var(--danger)' }}>
              deviation {d.dev} / tolerance {built.totals.toleranceH}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between px-3 py-1.5 mt-1 rounded-lg"
             style={{ background: 'var(--bg2)' }}>
          <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
            BT-112 equals the cash collected
          </span>
          <span className="text-[length:calc(12.5px*var(--fz))] font-mono" style={{ color: 'var(--success)' }}>
            {amt(built.totals.payableH)} = {amt(built.totals.lines.reduce((n, l) => n + l.grossH, 0n))}
          </span>
        </div>
      </section>

      <section>
        <H>Engine self-check</H>
        <p className="text-[length:calc(12.5px*var(--fz))] mb-1.5" style={{ color: 'var(--text3)' }}>
          The same arithmetic run against the kit's own SDK-validated sample,{' '}
          <span className="font-mono text-[length:calc(11.5px*var(--fz))]">{built.check.source}</span>.
        </p>
        <ul className="space-y-0.5">
          {built.check.checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))]">
              {c.pass
                ? <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--success)' }} />
                : <X className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--danger)' }} />}
              <span style={{ color: 'var(--text2)' }}>{c.label}</span>
              <span className="font-mono ms-auto"
                    style={{ color: c.pass ? 'var(--text3)' : 'var(--danger)' }}>
                {c.got}{!c.pass && ` ≠ ${c.want}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

/*──────────────────────────────────────────────────────────── small atoms ──*/

const H = ({ children, right }) => (
  <div className="flex items-center justify-between gap-2 mb-1.5">
    <h4 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
        style={{ color: 'var(--text3)' }}>{children}</h4>
    {right}
  </div>
)

const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
    <div className="mt-1">{children}</div>
    {hint && <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>{hint}</span>}
  </label>
)

const Input = ({ value, onChange, placeholder, mono }) => (
  <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
         className={`w-full min-w-0 px-2.5 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none ${mono ? 'font-mono' : ''}`}
         style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
)

const Ghost = ({ onClick, icon: Icon, children }) => (
  <button onClick={onClick}
          className="px-2.5 py-1.5 rounded-lg text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
          style={{ color: 'var(--text2)' }}>
    <Icon className="w-3.5 h-3.5" />{children}
  </button>
)

const Warn = ({ children }) => (
  <div className="rounded-lg border px-3 py-2 flex items-start gap-2"
       style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
    <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" style={{ color: 'var(--warning)' }} />
    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{children}</p>
  </div>
)
