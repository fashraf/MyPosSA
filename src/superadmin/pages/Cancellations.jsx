import { useCallback, useEffect, useState } from 'react'
import { Ban, Banknote, RefreshCw, Save, Send } from 'lucide-react'
import { billing } from '../services'
import { useToast } from '../toast'
import { Note, Panel, StatCard, num, when } from '../ayn'
import DataTable from '../../lib/DataTable'

const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full'
const st = { borderColor: 'var(--border)', color: 'var(--text)' }
const small = 'text-[length:calc(12px*var(--fz))]'
const sar = (h) => (h == null ? '—' : `${(Number(h) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} SAR`)
const Btn = ({ primary, danger, children, ...rest }) => (
  <button {...rest} className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 font-medium disabled:opacity-50 border text-[length:calc(12.5px*var(--fz))]"
    style={primary ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' } : danger ? { ...st, color: 'var(--danger)' } : st}>{children}</button>
)
const Field = ({ label, hint, children }) => (
  <label className="block space-y-1"><span className={small} style={{ color: 'var(--text2)' }}>{label}</span>{children}
    {hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}</label>
)

export const REASONS = {
  too_expensive: 'Too expensive', missing_feature: 'Missing a feature', hard_to_use: 'Hard to use', closing_business: 'Closing or pausing the business',
  switching: 'Moving to another system', temporary: 'Only needed it for a while', support: 'Support did not help enough', other: 'Something else',
}
const REFUND = {
  review: { label: 'Waiting for you', color: 'var(--warning)' }, sending: { label: 'Sending…', color: 'var(--cyan)' }, processing: { label: 'Sending', color: 'var(--cyan)' },
  refunded: { label: 'Refunded', color: 'var(--success)' }, failed: { label: 'Moyasar refused', color: 'var(--danger)' },
  manual: { label: 'Pay back by transfer', color: 'var(--warning)' }, rejected: { label: 'Refused', color: 'var(--text2)' },
}
const Pill = ({ s }) => {
  const m = REFUND[s] ?? { label: s, color: 'var(--text2)' }
  return <span className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))] font-medium whitespace-nowrap" style={{ background: 'var(--bg3)', color: m.color }} data-refund-status={s}>{m.label}</span>
}
const METHOD = { creditcard: 'Card', applepay: 'Apple Pay', stcpay: 'STC Pay' }

/** Cancellations with their refunds: send a refund back to the card (Moyasar), mark one paid by transfer, or refuse it. */
export function CancellationsTab() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(null)
  const load = useCallback(() => billing.cancellations().then(setData).catch((e) => toast.error('Could not load', e.message)), [toast])
  useEffect(() => { load() }, [load])
  if (!data) return null
  const all = data.items.flatMap((c) => c.refunds.map((r) => ({ ...r, client: c.client, reason: c.reason })))
  const waiting = all.filter((r) => ['review', 'failed', 'manual'].includes(r.status))
  const sent = all.filter((r) => r.status === 'refunded').reduce((s, r) => s + Number(r.amountH), 0)
  const act = async (r, kind) => {
    let note
    if (kind !== 'send') {
      note = window.prompt(kind === 'reject' ? 'Why is the refund refused? The client is told.' : 'How was it paid back? (bank, transfer reference)')
      if (note === null || (kind === 'reject' && !note.trim())) return
    }
    setBusy(r.refundId)
    try {
      const res = kind === 'send' ? await billing.sendRefund(r.refundId) : kind === 'reject' ? await billing.rejectRefund(r.refundId, note) : await billing.manualRefund(r.refundId, note)
      toast.success(kind === 'send' ? 'Refund sent back to the original payment' : kind === 'reject' ? 'Refund refused' : `Marked as paid back (refund ${res.refundNo})`)
      load()
    } catch (e) { toast.error('Not done', e.message); load() } finally { setBusy(null) }
  }
  const actions = (r) => ['review', 'failed', 'manual'].includes(r.status) && (
    <span className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
      {r.paymentId && r.status !== 'manual' && <Btn primary disabled={busy === r.refundId} onClick={() => act(r, 'send')} data-testid="refund-send"><Send className="w-3.5 h-3.5" />{r.status === 'failed' ? 'Try again' : 'Send refund'}</Btn>}
      <Btn disabled={busy === r.refundId} onClick={() => act(r, 'manual')} data-testid="refund-manual"><Banknote className="w-3.5 h-3.5" />Paid by transfer</Btn>
      <Btn danger disabled={busy === r.refundId} onClick={() => act(r, 'reject')} data-testid="refund-reject"><Ban className="w-3.5 h-3.5" />Refuse</Btn>
    </span>
  )
  return (
    <div className="space-y-4" data-testid="cancellations">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <StatCard label="Waiting for you" value={num(waiting.length)} sub={sar(waiting.reduce((s, r) => s + Number(r.amountH), 0))} tone={waiting.length ? 'warn' : 'neutral'} />
        <StatCard label="Cancellations" value={num(data.items.length)} sub={`${num(data.items.filter((c) => c.mode === 'now').length)} now · ${num(data.items.filter((c) => c.status === 'scheduled').length)} at period end`} />
        <StatCard label="Refunded" value={sar(sent)} sub="back to cards and wallets" tone="ok" />
        <StatCard label="Fees kept" value={sar(data.items.reduce((s, c) => s + Number(c.feeH ?? 0), 0))} sub="cancellation fees" />
      </div>
      <Panel title="Refunds waiting for you" subtitle="Send it back to the card or wallet the client paid with, mark it paid by bank transfer, or refuse it with a reason.">
        <DataTable rows={waiting} empty="No refund is waiting." initialSort={{ key: 'createdAtUtc', dir: 'asc' }}
          columns={[{ key: 'createdAtUtc', label: 'Asked', render: (r) => when(r.createdAtUtc) }, { key: 'client', label: 'Client' },
            { key: 'amountH', label: 'Amount', align: 'right', render: (r) => sar(r.amountH) },
            { key: 'method', label: 'Back to', render: (r) => `${METHOD[r.method] ?? r.method ?? '—'} ${r.masked ?? ''}` },
            { key: 'reason', label: 'Why they left', render: (r) => REASONS[r.reason] ?? r.reason ?? '—' },
            { key: 'status', label: 'Status', render: (r) => <span className="space-y-0.5"><Pill s={r.status} />{r.message && <span className={`block ${small}`} style={{ color: 'var(--text3)' }}>{r.message}</span>}</span> },
            { key: 'act', label: '', render: actions }]} />
      </Panel>
      <Panel title="All cancellations" subtitle="Newest first. The quote the client saw is kept with each one.">
        <div className="flex justify-end mb-2"><Btn onClick={load}><RefreshCw className="w-3.5 h-3.5" />Refresh</Btn></div>
        <DataTable rows={data.items} empty="No client has cancelled." initialSort={{ key: 'requestedAtUtc', dir: 'desc' }} searchKeys={['client', 'reason', 'comment']}
          columns={[{ key: 'requestedAtUtc', label: 'When', render: (r) => when(r.requestedAtUtc) }, { key: 'client', label: 'Client' }, { key: 'plan', label: 'Plan', render: (r) => `${r.plan ?? ''} ${r.cycle ?? ''}` },
            { key: 'mode', label: 'How', render: (r) => (r.mode === 'now' ? 'Now' : `At the end (${when(r.effectiveAtUtc)})`) },
            { key: 'status', label: 'State', render: (r) => ({ done: 'Done', scheduled: 'Scheduled', undone: 'Kept (undone)' }[r.status] ?? r.status) },
            { key: 'reason', label: 'Why', render: (r) => <span title={r.comment ?? ''}>{REASONS[r.reason] ?? r.reason}{r.comment ? ' · “' + r.comment + '”' : ''}</span> },
            { key: 'refundH', label: 'Refund', align: 'right', render: (r) => sar(r.refundH) }, { key: 'feeH', label: 'Fee', align: 'right', render: (r) => sar(r.feeH) },
            { key: 'refunds', label: 'Refund state', render: (r) => r.refunds.length ? r.refunds.map((x) => <span key={x.refundId} className="mr-1"><Pill s={x.status} />{x.refundNo ? ` #${x.refundNo}` : ''}</span>) : '—' }]} />
      </Panel>
    </div>
  )
}

const RULES = {
  period_end: 'No refund: the plan works until the end of what was paid',
  prorata: 'Unused days come back (by the day)',
  used_months: 'Months used at the monthly price, the rest comes back',
}

/** The cancellation policy: the rules, the fee, approval, with worked examples and the text clients read. */
export function CancelPolicyTab() {
  const toast = useToast()
  const [p, setP] = useState(null)
  const [view, setView] = useState(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { billing.cancelPolicy().then((r) => { setP(r.policy); setView(r) }).catch((e) => toast.error('Could not load', e.message)) }, [toast])
  if (!p || !view) return null
  const set = (k, v) => setP({ ...p, [k]: v })
  const n = (k, v) => set(k, v === '' ? 0 : Number(v))
  const save = async () => {
    setSaving(true)
    try { const r = await billing.saveCancelPolicy(p); setP(r.policy); setView(r); toast.success('Cancellation policy saved', 'Clients see the new rules and text at once.') }
    catch (e) { toast.error('Not saved', e.message) } finally { setSaving(false) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" data-testid="cancel-policy">
      <div className="space-y-4">
        <Panel title="How refunds are worked out" subtitle="Applies to every client the moment you save. The client sees the exact amount before confirming.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly plans" hint="Recommended: no refund, keep working to the end (small amounts, like Asana and Stripe).">
              <select className={inp} style={st} value={p.monthly} onChange={(e) => set('monthly', e.target.value)} data-testid="policy-monthly">
                {['period_end', 'prorata'].map((k) => <option key={k} value={k}>{RULES[k]}</option>)}
              </select>
            </Field>
            <Field label="Yearly plans" hint="Recommended: months used at the monthly price. The yearly discount is only for a full year.">
              <select className={inp} style={st} value={p.annual} onChange={(e) => set('annual', e.target.value)} data-testid="policy-annual">
                {['used_months', 'prorata', 'period_end'].map((k) => <option key={k} value={k}>{RULES[k]}</option>)}
              </select>
            </Field>
            <Field label="A started month counts in full after (days)" hint="Before that the days are charged one by one. Used by 'months used'.">
              <input type="number" min={1} max={30} className={inp} style={st} value={p.countMonthAfterDays} onChange={(e) => n('countMonthAfterDays', e.target.value)} data-testid="policy-month-days" />
            </Field>
            <Field label="Money-back days (first payment)" hint="Full refund, no fee, within these days of a client's first ever payment. 0 = off.">
              <input type="number" min={0} max={60} className={inp} style={st} value={p.moneyBackDays} onChange={(e) => n('moneyBackDays', e.target.value)} data-testid="policy-moneyback" />
            </Field>
            <Field label="Cancellation fee (% of the refund)" hint="Taken from what comes back. 0 = no fee.">
              <input type="number" min={0} max={50} step="0.5" className={inp} style={st} value={p.feePct} onChange={(e) => n('feePct', e.target.value)} data-testid="policy-fee" />
            </Field>
            <Field label="Plus a fixed fee (SAR)">
              <input type="number" min={0} max={1000} className={inp} style={st} value={p.feeFixedH / 100} onChange={(e) => set('feeFixedH', Math.round(Number(e.target.value || 0) * 100))} />
            </Field>
            <Field label="Smallest refund sent (SAR)" hint="Moyasar's minimum is 1 SAR.">
              <input type="number" min={1} max={1000} className={inp} style={st} value={p.minRefundH / 100} onChange={(e) => set('minRefundH', Math.round(Number(e.target.value || 0) * 100))} />
            </Field>
            <Field label="Data kept after closing an account (days)" hint="For the client to export it, then erased.">
              <input type="number" min={0} max={3650} className={inp} style={st} value={p.dataDays} onChange={(e) => n('dataDays', e.target.value)} />
            </Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text)' }}>
            <input type="checkbox" checked={!!p.reviewRefunds} onChange={(e) => set('reviewRefunds', e.target.checked)} data-testid="policy-review" />
            Check each refund before it is sent (recommended). Off: the money goes back as soon as the client cancels.
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Extra line (English, optional)"><textarea className="w-full rounded-lg border bg-transparent p-2 min-h-16" style={st} maxLength={400} value={p.noteEn ?? ''} onChange={(e) => set('noteEn', e.target.value)} /></Field>
            <Field label="Extra line (Arabic, optional)"><textarea dir="rtl" className="w-full rounded-lg border bg-transparent p-2 min-h-16" style={st} maxLength={400} value={p.noteAr ?? ''} onChange={(e) => set('noteAr', e.target.value)} /></Field>
          </div>
          <div className="mt-3 flex justify-end"><Btn primary disabled={saving} onClick={save} data-testid="policy-save"><Save className="w-3.5 h-3.5" />Save policy</Btn></div>
        </Panel>
        <Panel title="Worked examples" subtitle="With the saved settings. Save to see the effect of a change.">
          <DataTable rows={view.examples} empty="—"
            columns={[{ key: 'label', label: 'Case' }, { key: 'usedH', label: 'Used', align: 'right', render: (r) => sar(r.usedH) },
              { key: 'feeH', label: 'Fee', align: 'right', render: (r) => sar(r.feeH) }, { key: 'refundH', label: 'Comes back', align: 'right', render: (r) => <b>{sar(r.refundH)}</b> }]} />
        </Panel>
        <Note title="How others do it">Asana and Stripe: cancel any time, the plan runs to the end of the paid period, no prorated refund. Foodics: cancellations and refunds by email to support. Nazad lets the client cancel in the app and see the exact amount, with refunds back to the same card through Moyasar.</Note>
      </div>
      <Panel title="What clients read" subtitle="Shown with the terms of use in POSMAIN (footer, sign-in, Cancel subscription).">
        <div className="grid gap-4 md:grid-cols-2">
          <Preview text={view.document.bodyEn} dir="ltr" />
          <Preview text={view.document.bodyAr} dir="rtl" />
        </div>
      </Panel>
    </div>
  )
}

/** The policy or terms text as clients see it (## headings, numbered clauses, **bold**). */
export function Preview({ text, dir }) {
  const blocks = (text ?? '').split(/\n\s*\n|\n(?=## )/).map((b) => b.trim()).filter(Boolean)
  const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((x, i) => (x.startsWith('**') && x.endsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : <span key={i}>{x}</span>))
  return (
    <div dir={dir} className="space-y-2 text-[length:calc(12.5px*var(--fz))] leading-6" style={{ color: 'var(--text2)' }}>
      {blocks.map((b, i) => {
        if (b.startsWith('## ')) {
          const [h, ...rest] = b.split('\n')
          return <div key={i}><h4 className="pt-2 font-semibold text-[length:calc(13.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{h.slice(3)}</h4>{rest.length > 0 && <p>{inline(rest.join(' '))}</p>}</div>
        }
        return <p key={i}>{inline(b.replace(/\n/g, ' '))}</p>
      })}
    </div>
  )
}

