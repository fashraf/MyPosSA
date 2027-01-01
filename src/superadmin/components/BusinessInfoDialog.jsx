import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Building2, FileText, MapPin, UserRound } from 'lucide-react'
import { Drawer, Note } from '../ayn'
import { observability } from '../services'
import { useToast } from '../toast'

/*
 * Ayn → Client → Edit business information. A 65% window: the business's own details (as on its receipts), its tax
 * registration, address, and how Ayn reaches the client. Checked as you type (the server checks again), then
 * "Review changes" lists each field old → new before "Confirm and update". Every changed field is one audit row.
 */

/* HR-P0-03 / OPS-P0-03: one of the fixed business types, never free text ("Barber shop" fell back to the generic
   checkout). The server maps any old spelling to these ids too (BusinessTypes.cs). */
export const BUSINESS_TYPES = [['restaurant', 'Restaurant'], ['cafe', 'Café'], ['bakery', 'Bakery'], ['retail', 'Retail'], ['grocery', 'Grocery'],
  ['wholesale', 'Wholesale'], ['barber', 'Barber'], ['salon', 'Salon'], ['laundry', 'Laundry'], ['repair', 'Repair'],
  ['professional', 'Professional services'], ['education', 'Education'], ['other', 'Other']]

const GROUPS = [
  { title: 'Business', icon: Building2, note: 'As printed on receipts and invoices. The tills pick the change up within seconds.', keys: [
    ['nameEn', 'Business name (English)', { dir: 'ltr' }], ['nameAr', 'Business name (Arabic)', { dir: 'rtl' }],
    ['email', 'Business email', { dir: 'ltr', type: 'email', placeholder: 'info@example.sa' }], ['phone', 'Business phone', { dir: 'ltr', placeholder: '05XXXXXXXX or 011XXXXXXX' }],
    ['website', 'Website', { dir: 'ltr', placeholder: 'example.sa' }], ['businessType', 'Business type', { options: BUSINESS_TYPES }]] },
  { title: 'Tax and registration', icon: FileText, note: 'Used on ZATCA invoices. A wrong VAT number makes invoices invalid.', keys: [
    ['vatNumber', 'VAT number', { dir: 'ltr', inputMode: 'numeric', placeholder: '3XXXXXXXXXXXXX3' }], ['crNumber', 'CR number', { dir: 'ltr', inputMode: 'numeric', placeholder: '10 digits' }]] },
  { title: 'Address', icon: MapPin, keys: [
    ['street', 'Street'], ['district', 'District'], ['city', 'City'],
    ['postalCode', 'Postal code', { dir: 'ltr', inputMode: 'numeric', placeholder: '5 digits' }], ['country', 'Country', { dir: 'ltr', placeholder: 'SA' }]] },
  { title: 'Contact for Ayn', icon: UserRound, note: 'Who we call or email about the account. Does not change anyone\'s sign-in.', keys: [
    ['contactName', 'Contact person'], ['contactEmail', 'Contact email', { dir: 'ltr', type: 'email' }], ['contactPhone', 'Contact mobile', { dir: 'ltr', placeholder: '05XXXXXXXX' }]] },
]
const LABEL = Object.fromEntries(GROUPS.flatMap((g) => g.keys.map(([k, l]) => [k, l])))
const ORDER = GROUPS.flatMap((g) => g.keys.map(([k]) => k))
const MAX = { nameEn: 160, nameAr: 160, vatNumber: 15, crNumber: 10, email: 160, phone: 30, website: 160, street: 160, district: 120, city: 120, postalCode: 12, country: 2, contactName: 200, contactEmail: 200, contactPhone: 40, businessType: 60 }

const t = (v) => (v ?? '').toString().trim()
const digits = (v) => t(v).replace(/[\s\-()]/g, '')

/** The same rules as the server (which checks again). */
export function check(v) {
  const e = {}
  if (!t(v.nameEn) && !t(v.nameAr)) e.nameEn = 'Enter the business name.'
  for (const [k, max] of Object.entries(MAX)) if (t(v[k]).length > max) e[k] = `At most ${max} characters.`
  if (t(v.vatNumber) && !/^3\d{13}3$/.test(t(v.vatNumber))) e.vatNumber = 'A Saudi VAT number is 15 digits beginning and ending with 3.'
  if (t(v.crNumber) && !/^\d{10}$/.test(t(v.crNumber))) e.crNumber = 'A CR number is 10 digits.'
  for (const k of ['email', 'contactEmail']) if (t(v[k]) && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(t(v[k]))) e[k] = 'Enter a valid email address (name@example.com).'
  for (const k of ['phone', 'contactPhone']) if (t(v[k]) && !/^(\+?966|0)?(5\d{8}|1\d{7,8}|9200\d{5}|800\d{7})$/.test(digits(v[k]))) e[k] = 'Enter a Saudi number: 05XXXXXXXX, +9665XXXXXXXX, a landline (011…) or 9200/800.'
  if (t(v.website) && !/^(https?:\/\/)?([A-Za-z0-9-]+\.)+[A-Za-z]{2,}(\/\S*)?$/.test(t(v.website))) e.website = 'Enter a web address like example.sa.'
  if (t(v.postalCode) && !/^\d{5}$/.test(t(v.postalCode))) e.postalCode = 'A Saudi postal code is 5 digits.'
  if (t(v.country) && !/^[A-Za-z]{2}$/.test(t(v.country))) e.country = 'Use the 2-letter country code (SA).'
  return e
}

/** How the server will store it, so the review shows the real new value. */
function tidy(k, v) {
  const s = t(v)
  if (!s) return ''
  if (k === 'email' || k === 'contactEmail') return s.toLowerCase()
  if (k === 'country') return s.toUpperCase()
  if (k === 'phone' || k === 'contactPhone') { const d = digits(s); return /^(\+?966)5\d{8}$/.test(d) ? `0${d.slice(-9)}` : d }
  return s
}

export default function BusinessInfoDialog({ clientId, clientName, onClose }) {
  const toast = useToast()
  const [loaded, setLoaded] = useState(null)
  const [values, setValues] = useState({})
  const [touched, setTouched] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [review, setReview] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState(null)

  const load = () => {
    setLoadError(null)
    observability.business(clientId)
      .then((r) => { setLoaded(r); setValues(Object.fromEntries(ORDER.map((k) => [k, r.values?.[k] ?? '']))); setTouched({}); setServerErrors({}); setReview(false) })
      .catch((e) => setLoadError(e.message))
  }
  useEffect(load, [clientId])

  const errors = useMemo(() => ({ ...check(values), ...serverErrors }), [values, serverErrors])
  const changes = useMemo(() => (loaded ? ORDER
    .filter((k) => tidy(k, values[k]) !== tidy(k, loaded.values?.[k]))
    .map((k) => [k, loaded.values?.[k] ?? '', tidy(k, values[k])]) : []), [values, loaded])
  const problems = Object.keys(errors).length

  const set = (k, v) => { setValues((s) => ({ ...s, [k]: v })); setServerErrors(({ [k]: _drop, ...rest }) => rest) }
  const toReview = () => { setTouched(Object.fromEntries(ORDER.map((k) => [k, true]))); if (!problems && changes.length) setReview(true) }

  const save = async () => {
    setBusy(true)
    try {
      const sent = Object.fromEntries(changes.map(([k]) => [k, t(values[k])]))
      const r = await observability.saveBusiness(clientId, loaded.version, sent, reason.trim() || null)
      toast.success('Business information updated', `${clientName}: ${r.changes?.length ?? changes.length} change${(r.changes?.length ?? changes.length) === 1 ? '' : 's'} recorded in the audit log`)
      onClose(true)
    } catch (e) {
      const fields = e.body?.errors
      if (fields) { setServerErrors(Object.fromEntries(Object.entries(fields).map(([k, m]) => [k, Array.isArray(m) ? m[0] : String(m)]))); setReview(false) }
      toast.error(e.code === 'changed' ? 'Changed by someone else' : 'Could not save', e.message)
      if (e.code === 'changed') load()
    } finally { setBusy(false) }
  }

  const btn = 'h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-semibold disabled:opacity-50'
  const field = 'mt-1 w-full h-9 px-3 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))] outline-none focus:ring-2'
  return (
    <Drawer open size={65} onClose={() => onClose(false)} title={`Business information · ${clientName}`}
            subtitle={review ? 'Check each change, then confirm.' : 'Checked as you type. Nothing is saved until you confirm.'}
            actions={review
              ? <span className="inline-flex gap-2">
                  <button onClick={() => setReview(false)} className={`${btn} border`} style={{ borderColor: 'var(--border)' }} data-testid="biz-back">Back to edit</button>
                  <button onClick={save} disabled={busy} className={btn} style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }} data-testid="biz-confirm">{busy ? 'Saving…' : 'Confirm and update'}</button>
                </span>
              : <button onClick={toReview} disabled={!loaded || !changes.length} className={btn} style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }} data-testid="biz-review">
                  {changes.length ? `Review ${changes.length} change${changes.length === 1 ? '' : 's'}` : 'No changes yet'}
                </button>}>
      {loadError && <Note tone="bad" title="Could not load the business information">{loadError} <button className="underline" onClick={load}>Try again</button></Note>}
      {!loaded && !loadError && <p style={{ color: 'var(--text3)' }}>Loading…</p>}
      {loaded && review && (
        <div className="space-y-4" data-testid="biz-review-list">
          <div className="ayn-card p-4">
            <div className="ayn-heading">You are about to change {changes.length} field{changes.length === 1 ? '' : 's'}</div>
            <div className="mt-2 rounded-lg border divide-y" style={{ borderColor: 'var(--border)' }}>
              {changes.map(([k, from, to]) => (
                <div key={k} className="grid grid-cols-[minmax(9rem,14rem)_minmax(0,1fr)] gap-3 px-3 py-2 text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)' }} data-testid="biz-change">
                  <span style={{ color: 'var(--text3)' }}>{LABEL[k]}</span>
                  <span className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="line-through break-all" style={{ color: 'var(--text3)' }}>{from || '—'}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" style={{ color: 'var(--text3)' }} />
                    <b className="break-all" style={{ color: 'var(--text)' }}>{to || '—'}</b>
                  </span>
                </div>
              ))}
            </div>
            {changes.some(([k]) => k === 'vatNumber' || k === 'crNumber') && (
              <Note tone="warn" title="Tax registration changes">New invoices use the new number at once. Invoices already issued keep the old one.</Note>
            )}
          </div>
          <label className="block">
            <span className="text-[length:calc(12px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Reason (kept in the audit log)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Client asked by email on 28 Dec" className={field} style={{ borderColor: 'var(--border)' }} data-testid="biz-reason" />
          </label>
          <p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Each field is recorded with its old and new value, your name and the time.</p>
        </div>
      )}
      {loaded && !review && (
        <div className="grid gap-4 lg:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title} className="ayn-card p-4 space-y-3">
              <div className="flex items-center gap-2"><g.icon className="w-4 h-4" style={{ color: 'var(--text3)' }} /><div className="ayn-heading">{g.title}</div></div>
              {g.note && <p className="-mt-1 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{g.note}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                {g.keys.map(([k, label, o = {}]) => {
                  const err = (touched[k] || serverErrors[k]) && errors[k]
                  const changed = tidy(k, values[k]) !== tidy(k, loaded.values?.[k])
                  return (
                    <label key={k} className="block min-w-0">
                      <span className="text-[length:calc(12px*var(--fz))] font-semibold flex items-center gap-1.5" style={{ color: 'var(--text2)' }}>
                        {label}{changed && <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--primary)' }} title="Changed" />}
                      </span>
                      {o.options ? (
                        <select value={values[k] ?? ''} onChange={(e) => set(k, e.target.value)} className={field} data-testid={`biz-${k}`}
                                style={{ borderColor: 'var(--border)' }}>
                          {!o.options.some(([v]) => v === (values[k] ?? '')) && <option value={values[k] ?? ''}>{values[k] ? `${values[k]} (not a known type)` : 'Choose…'}</option>}
                          {o.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      ) : (
                      <input value={values[k] ?? ''} onChange={(e) => set(k, e.target.value)} onBlur={() => setTouched((s) => ({ ...s, [k]: true }))}
                             dir={o.dir} type={o.type ?? 'text'} inputMode={o.inputMode} placeholder={o.placeholder} maxLength={MAX[k] + 10}
                             aria-invalid={!!err} className={field} data-testid={`biz-${k}`}
                             style={{ borderColor: err ? 'var(--danger)' : 'var(--border)' }} />
                      )}
                      {err && <span className="mt-1 block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--danger)' }} data-testid={`biz-err-${k}`}>{err}</span>}
                    </label>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </Drawer>
  )
}
