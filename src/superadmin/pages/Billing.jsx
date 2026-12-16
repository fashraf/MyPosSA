import { useCallback, useEffect, useState } from 'react'
import { NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { AlertTriangle, BellRing, Download, CalendarPlus, CheckCircle2, Clock, CreditCard, Copy, Play, Plus, RefreshCw, Save, Tag } from 'lucide-react'
import { PageHeader } from '../components'
import SearchSelect from '../components/SearchSelect'
import { billing } from '../services'
import { useToast } from '../toast'
import { Drawer, Note, Panel, Segmented, StatCard, num, when } from '../ayn'
import DataTable from '../../lib/DataTable'
import { fileUrl } from '../../lib/api'
import { CancelPolicyTab, CancellationsTab } from './Cancellations'

const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full'
const st = { borderColor: 'var(--border)', color: 'var(--text)' }
const small = 'text-[length:calc(12px*var(--fz))]'
const sar = (h) => (h == null ? '—' : `${(Number(h) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} SAR`)
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '—')
const Btn = ({ primary, children, ...rest }) => (
  <button {...rest} className="h-9 px-3 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50 border"
    style={primary ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' } : st}>{children}</button>
)
const Field = ({ label, hint, children }) => (
  <label className="block space-y-1"><span className={small} style={{ color: 'var(--text2)' }}>{label}</span>{children}
    {hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}</label>
)
const Check = ({ checked, onChange, label, testid }) => (
  <label className="flex items-center gap-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text)' }}>
    <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} data-testid={testid} /> {label}
  </label>
)

/* Plain words for every state, the same everywhere in Ayn. */
export const SUB_STATUS = {
  trial: { label: 'Trial', color: 'var(--cyan)' }, active: { label: 'Active', color: 'var(--success)' }, expired: { label: 'Ended', color: 'var(--danger)' },
  free: { label: 'Free', color: 'var(--text2)' }, suspended: { label: 'Suspended', color: 'var(--danger)' },
}
export function subWarning(s) {
  if (!s) return null
  const d = Math.abs(s.daysLeft ?? 0)
  switch (s.warning) {
    case 'expired': return { tone: 'bad', text: `Subscription ended ${day(s.endsUtc)} (${d} day${d === 1 ? '' : 's'} ago). No new shifts until they renew or move to Free.` }
    case 'expiring': return { tone: 'warn', text: `${s.planNameEn} ends in ${d} day${d === 1 ? '' : 's'} (${day(s.endsUtc)}).` }
    case 'trial_ending': return { tone: 'warn', text: `Trial ends in ${d} day${d === 1 ? '' : 's'} (${day(s.endsUtc)}). Then Free unless they pay.` }
    case 'sales_cap_reached': return { tone: 'bad', text: `Free sales used up (${num(s.salesThisYear)} of ${num(s.limits?.salesPerYear)}). Selling is blocked until they upgrade.` }
    case 'sales_cap_near': return { tone: 'warn', text: `Free sales: ${num(s.salesThisYear)} of ${num(s.limits?.salesPerYear)} used this year.` }
    case 'suspended': return { tone: 'bad', text: 'Account suspended.' }
    default: return null
  }
}
export const SubPill = ({ s }) => {
  const m = SUB_STATUS[s] ?? { label: s ?? '—', color: 'var(--text2)' }
  return <span className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))]" style={{ background: 'var(--bg3)', color: m.color }}>{m.label}</span>
}

const TABS = [['', 'Clients'], ['plans', 'Plans & prices'], ['coupons', 'Coupons'], ['reminders', 'Reminders'], ['invoices', 'Payments'], ['log', 'Payment log'],
  ['cancellations', 'Cancellations & refunds'], ['cancel-policy', 'Cancellation policy'], ['settings', 'Moyasar & rules']]

export default function Billing() {
  const loc = useLocation()
  const tab = loc.pathname.split('/superadmin/billing')[1]?.replace(/^\//, '') ?? ''
  return (
    <div className="space-y-4" data-testid="billing">
      <PageHeader title="Billing" description="Plans, prices, Moyasar payments, discounts and reminders. Prices and payments are checked on the server." />
      <div className="flex flex-wrap gap-1 border-b" style={{ borderColor: 'var(--border)' }}>
        {TABS.map(([k, label]) => (
          <NavLink key={k} to={`/superadmin/billing${k ? '/' + k : ''}`} end data-tab={k || 'clients'}
            className="px-3 py-2 text-[length:calc(13px*var(--fz))] border-b-2 -mb-px"
            style={({ isActive }) => ({ borderColor: isActive ? 'var(--primary)' : 'transparent', color: isActive ? 'var(--text)' : 'var(--text2)', fontWeight: isActive ? 600 : 400 })}>{label}</NavLink>
        ))}
      </div>
      {tab === '' && <Clients />}
      {tab === 'plans' && <Plans />}
      {tab === 'coupons' && <Coupons />}
      {tab === 'reminders' && <Reminders />}
      {tab === 'invoices' && <Invoices />}
      {tab === 'log' && <PaymentLog />}
      {tab === 'cancellations' && <CancellationsTab />}
      {tab === 'cancel-policy' && <CancelPolicyTab />}
      {tab === 'settings' && <Settings />}
    </div>
  )
}

/* ---------------------------------------------------------------- clients */

function Clients() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [filter, setFilter] = useState('attention')
  useEffect(() => { billing.overview().then(setRows).catch((e) => toast.error('Could not load', e.message)) }, [toast])
  if (!rows) return null
  const count = (f) => rows.filter(f).length
  const shown = rows.filter((r) => filter === 'all' || (filter === 'attention' ? r.warning !== 'none' : r.status === filter))
  return (
    <div className="space-y-3">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        <StatCard label="Need attention" value={num(count((r) => r.warning !== 'none'))} tone={count((r) => r.warning !== 'none') ? 'warn' : 'ok'} onClick={() => setFilter('attention')} />
        <StatCard label="Trial" value={num(count((r) => r.status === 'trial'))} onClick={() => setFilter('trial')} />
        <StatCard label="Paying" value={num(count((r) => r.status === 'active'))} tone="ok" onClick={() => setFilter('active')} />
        <StatCard label="Ended" value={num(count((r) => r.status === 'expired'))} tone={count((r) => r.status === 'expired') ? 'bad' : 'neutral'} onClick={() => setFilter('expired')} />
        <StatCard label="Free" value={num(count((r) => r.status === 'free'))} onClick={() => setFilter('free')} />
      </div>
      <Segmented value={filter} onChange={setFilter} options={[['attention', 'Need attention'], ['all', 'All'], ['trial', 'Trial'], ['active', 'Paying'], ['expired', 'Ended'], ['free', 'Free']]} />
      <DataTable rows={shown} empty="Nothing here." searchKeys={['name', 'clientId', 'plan']} initialSort={{ key: 'daysLeft', dir: 'asc' }}
        onRowClick={(r) => { window.location.hash = `#/superadmin/clients/${r.clientId}?tab=Subscription` }}
        columns={[
          { key: 'name', label: 'Client' }, { key: 'clientId', label: 'ID', dim: true },
          { key: 'status', label: 'Status', render: (r) => <SubPill s={r.status} /> }, { key: 'plan', label: 'Plan' }, { key: 'cycle', label: 'Cycle', dim: true },
          { key: 'endsUtc', label: 'Ends', render: (r) => day(r.endsUtc) }, { key: 'daysLeft', label: 'Days left', align: 'right', render: (r) => r.daysLeft ?? '—' },
          { key: 'lockedPriceH', label: 'Kept price', align: 'right', render: (r) => sar(r.lockedPriceH) },
          { key: 'discount', label: 'Discount', render: (r) => (r.discountPriceH ? `${sar(r.discountPriceH)}/mo` : r.discountPct ? `${r.discountPct}%` : '—') },
          { key: 'warning', label: 'Warning', render: (r) => { const w = subWarning(r); return w ? <span style={{ color: w.tone === 'bad' ? 'var(--danger)' : 'var(--warning)' }}>{r.warning.replace(/_/g, ' ')}</span> : '—' } },
        ]} />
    </div>
  )
}

/* ---------------------------------------------------------------- plans */

function Plans() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [edit, setEdit] = useState(null)
  const load = useCallback(() => billing.plans().then(setData).catch((e) => toast.error('Could not load', e.message)), [toast])
  useEffect(() => { load() }, [load])
  if (!data) return null
  const startEdit = (p) => setEdit({ ...p, monthly: p.monthlyH == null ? '' : p.monthlyH / 100, annual: p.annualH == null ? '' : p.annualH / 100, isNew: false })
  const save = async () => {
    const body = { code: edit.code, nameEn: edit.nameEn, nameAr: edit.nameAr, descriptionEn: edit.descriptionEn, descriptionAr: edit.descriptionAr, features: edit.features,
      limits: { branches: edit.limits?.branches || null, registers: edit.limits?.registers || null, salesPerYear: edit.limits?.salesPerYear || null },
      monthlyH: edit.monthly === '' ? null : Math.round(Number(edit.monthly) * 100), annualH: edit.annual === '' ? null : Math.round(Number(edit.annual) * 100),
      isActive: edit.isActive, isPublic: edit.isPublic, sort: edit.sort }
    try { edit.isNew ? await billing.createPlan(body) : await billing.savePlan(edit.code, body); toast.success('Plan saved'); setEdit(null); load() }
    catch (e) { toast.error('Not saved', e.message) }
  }
  const pub = data.plans.filter((p) => p.isPublic)
  return (
    <div className="space-y-4">
      <Note title="Changing a price">A new price applies to new customers and to anyone who lets their plan lapse. Customers who keep renewing keep the price they first paid. Every price change is kept below.</Note>
      <div className="ayn-card overflow-x-auto" data-testid="plan-matrix">
        <table className="w-full text-[length:calc(13px*var(--fz))]">
          <thead><tr style={{ color: 'var(--text3)' }}><th className="text-start p-2">Feature</th>{pub.map((p) => <th key={p.code} className="p-2 text-center">{p.nameEn}<div className={small}>{p.monthlyH ? `${sar(p.monthlyH)}/mo · ${sar(p.annualH)}/yr` : 'Free'}</div><div className={small} style={{ color: 'var(--text3)' }}>{p.clients} client(s)</div></th>)}</tr></thead>
          <tbody>
            {data.features.map((f) => <tr key={f.key} className="border-t" style={{ borderColor: 'var(--border)' }}><td className="p-2">{f.nameEn}</td>{pub.map((p) => <td key={p.code} className="p-2 text-center">{p.features.includes(f.key) ? '✓' : '—'}</td>)}</tr>)}
            <tr className="border-t" style={{ borderColor: 'var(--border)' }}><td className="p-2">Sales a year</td>{pub.map((p) => <td key={p.code} className="p-2 text-center">{p.limits.salesPerYear ? num(p.limits.salesPerYear) : 'No cap'}</td>)}</tr>
            <tr className="border-t" style={{ borderColor: 'var(--border)' }}><td className="p-2">Branches / registers</td>{pub.map((p) => <td key={p.code} className="p-2 text-center">{p.limits.branches ?? '∞'} / {p.limits.registers ?? '∞'}</td>)}</tr>
            <tr><td />{pub.map((p) => <td key={p.code} className="p-2 text-center"><Btn onClick={() => startEdit(p)} data-testid={`edit-${p.code}`}>Edit</Btn></td>)}</tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        {data.plans.filter((p) => !p.isPublic).map((p) => <Btn key={p.code} onClick={() => startEdit(p)}>{p.nameEn} (not on sale, {p.clients} client(s))</Btn>)}
        <Btn onClick={() => setEdit({ code: '', nameEn: '', nameAr: '', features: ['demo', 'pos', 'receipts', 'past_sales'], limits: {}, monthly: '', annual: '', isActive: true, isPublic: false, sort: 9, isNew: true })}><Plus className="w-4 h-4" /> New plan</Btn>
      </div>
      {edit && (
        <div className="ayn-card p-4 space-y-3" data-testid="plan-editor">
          <b style={{ color: 'var(--text)' }}>{edit.isNew ? 'New plan' : `Edit ${edit.nameEn}`}</b>
          <div className="grid gap-3 md:grid-cols-4">
            {edit.isNew && <Field label="Code (fixed)"><input className={inp} style={st} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>}
            <Field label="Name (English)"><input className={inp} style={st} value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} /></Field>
            <Field label="Name (Arabic)"><input className={inp} style={st} dir="rtl" value={edit.nameAr} onChange={(e) => setEdit({ ...edit, nameAr: e.target.value })} /></Field>
            <Field label="Monthly price (SAR)"><input className={inp} style={st} type="number" min="0" step="1" value={edit.monthly} onChange={(e) => setEdit({ ...edit, monthly: e.target.value })} data-testid="plan-monthly" /></Field>
            <Field label="Yearly price (SAR)"><input className={inp} style={st} type="number" min="0" step="1" value={edit.annual} onChange={(e) => setEdit({ ...edit, annual: e.target.value })} /></Field>
            <Field label="Sales a year (empty = no cap)"><input className={inp} style={st} type="number" min="1" value={edit.limits?.salesPerYear ?? ''} onChange={(e) => setEdit({ ...edit, limits: { ...edit.limits, salesPerYear: e.target.value ? Number(e.target.value) : null } })} /></Field>
            <Field label="Branches (empty = no limit)"><input className={inp} style={st} type="number" min="1" value={edit.limits?.branches ?? ''} onChange={(e) => setEdit({ ...edit, limits: { ...edit.limits, branches: e.target.value ? Number(e.target.value) : null } })} /></Field>
            <Field label="Registers (empty = no limit)"><input className={inp} style={st} type="number" min="1" value={edit.limits?.registers ?? ''} onChange={(e) => setEdit({ ...edit, limits: { ...edit.limits, registers: e.target.value ? Number(e.target.value) : null } })} /></Field>
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            {data.features.map((f) => <Check key={f.key} checked={edit.features.includes(f.key)} label={f.nameEn}
              onChange={(x) => setEdit({ ...edit, features: x ? [...edit.features, f.key] : edit.features.filter((k) => k !== f.key) })} />)}
          </div>
          <div className="flex flex-wrap gap-4">
            <Check checked={edit.isPublic} onChange={(x) => setEdit({ ...edit, isPublic: x })} label="On sale (shown to customers)" />
            <Check checked={edit.isActive} onChange={(x) => setEdit({ ...edit, isActive: x })} label="Active (clients on it keep working)" />
          </div>
          <div className="flex gap-2"><Btn primary onClick={save} data-testid="plan-save"><Save className="w-4 h-4" /> Save</Btn><Btn onClick={() => setEdit(null)}>Cancel</Btn></div>
          {!edit.isNew && edit.prices?.length > 0 && (
            <div className={small} style={{ color: 'var(--text2)' }}>Price history: {edit.prices.map((h) => `${sar(h.monthlyH)}/${sar(h.annualH)} from ${day(h.fromUtc)} by ${h.by}`).join(' · ')}</div>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- coupons */

function Coupons() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [plans, setPlans] = useState([])
  const blank = { code: '', kind: 'percent', value: '', plans: [], cycles: [], startsUtc: '', expiresUtc: '', maxUses: '', oncePerClient: true, isActive: true, note: '', isNew: true }
  const [edit, setEdit] = useState(null)
  const load = useCallback(() => billing.coupons().then(setRows).catch((e) => toast.error('Could not load', e.message)), [toast])
  useEffect(() => { load(); billing.plans().then((d) => setPlans(d.plans.filter((p) => p.monthlyH))).catch(() => {}) }, [load])
  const save = async () => {
    const body = { ...edit, value: Number(edit.value), maxUses: edit.maxUses ? Number(edit.maxUses) : null, startsUtc: edit.startsUtc || null, expiresUtc: edit.expiresUtc || null }
    try { edit.isNew ? await billing.createCoupon(body) : await billing.saveCoupon(edit.code, body); toast.success('Code saved'); setEdit(null); load() }
    catch (e) { toast.error('Not saved', e.message) }
  }
  if (!rows) return null
  return (
    <div className="space-y-3">
      <Btn onClick={() => setEdit(blank)} data-testid="coupon-new"><Plus className="w-4 h-4" /> New code</Btn>
      {edit && (
        <div className="ayn-card p-4 space-y-3" data-testid="coupon-editor">
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Code"><input className={inp} style={st} value={edit.code} disabled={!edit.isNew} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} data-testid="coupon-code" /></Field>
            <Field label="Type"><Segmented value={edit.kind} onChange={(k) => setEdit({ ...edit, kind: k })} options={[['percent', '% off'], ['amount', 'SAR off']]} /></Field>
            <Field label={edit.kind === 'percent' ? 'Percent' : 'Amount (SAR)'}><input className={inp} style={st} type="number" min="0" value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} data-testid="coupon-value" /></Field>
            <Field label="Uses allowed (empty = no limit)"><input className={inp} style={st} type="number" min="1" value={edit.maxUses ?? ''} onChange={(e) => setEdit({ ...edit, maxUses: e.target.value })} /></Field>
            <Field label="Starts"><input type="date" className={inp} style={st} value={(edit.startsUtc || '').slice(0, 10)} onChange={(e) => setEdit({ ...edit, startsUtc: e.target.value })} /></Field>
            <Field label="Ends"><input type="date" className={inp} style={st} value={(edit.expiresUtc || '').slice(0, 10)} onChange={(e) => setEdit({ ...edit, expiresUtc: e.target.value })} /></Field>
            <Field label="Plans (none = every paid plan)">
              <div className="flex flex-wrap gap-3 h-9 items-center">{plans.map((p) => <Check key={p.code} checked={edit.plans.includes(p.code)} label={p.nameEn} onChange={(x) => setEdit({ ...edit, plans: x ? [...edit.plans, p.code] : edit.plans.filter((c) => c !== p.code) })} />)}</div>
            </Field>
            <Field label="Billing (none = both)">
              <div className="flex gap-3 h-9 items-center">{[['monthly', 'Monthly'], ['annual', 'Yearly']].map(([c, l]) => <Check key={c} checked={edit.cycles.includes(c)} label={l} onChange={(x) => setEdit({ ...edit, cycles: x ? [...edit.cycles, c] : edit.cycles.filter((y) => y !== c) })} />)}</div>
            </Field>
          </div>
          <div className="flex flex-wrap gap-4"><Check checked={edit.oncePerClient} onChange={(x) => setEdit({ ...edit, oncePerClient: x })} label="Once per client" /><Check checked={edit.isActive} onChange={(x) => setEdit({ ...edit, isActive: x })} label="Active" /></div>
          <Field label="Note"><input className={inp} style={st} value={edit.note ?? ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
          <div className="flex gap-2"><Btn primary onClick={save} data-testid="coupon-save"><Save className="w-4 h-4" /> Save</Btn><Btn onClick={() => setEdit(null)}>Cancel</Btn></div>
        </div>
      )}
      <DataTable rows={rows} empty="No codes yet." searchKeys={['code', 'note']} onRowClick={(r) => setEdit({ ...r, isNew: false, maxUses: r.maxUses ?? '' })}
        columns={[{ key: 'code', label: 'Code' }, { key: 'value', label: 'Discount', render: (r) => (r.kind === 'percent' ? `${r.value}%` : `${r.value} SAR`) },
          { key: 'plans', label: 'Plans', render: (r) => r.plans.join(', ') || 'All' }, { key: 'cycles', label: 'Billing', render: (r) => r.cycles.join(', ') || 'Both' },
          { key: 'expiresUtc', label: 'Ends', render: (r) => day(r.expiresUtc) }, { key: 'used', label: 'Used', align: 'right', render: (r) => `${r.used}${r.maxUses ? ' / ' + r.maxUses : ''}` },
          { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') }, { key: 'note', label: 'Note', dim: true }]} />
    </div>
  )
}

/* ---------------------------------------------------------------- reminders */

const KIND = {
  trial_ending: { label: 'Trial ending', unit: 'days before the end' }, expiring: { label: 'Subscription ending', unit: 'days before the end' },
  expired: { label: 'Subscription ended', unit: 'days after the end' }, sales_cap: { label: 'Free sales cap', unit: '% of the yearly cap used' },
  no_login: { label: 'Nobody signed in', unit: 'days without a sign-in' },
}

function Reminders() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [log, setLog] = useState([])
  const [edit, setEdit] = useState(null)
  const load = useCallback(() => {
    billing.reminders().then(setData).catch((e) => toast.error('Could not load', e.message))
    billing.reminderLog().then(setLog).catch(() => {})
  }, [toast])
  useEffect(() => { load() }, [load])
  const save = async () => {
    const body = { ...edit, offset: Number(edit.offset) }
    try { edit.ruleId ? await billing.saveRule(edit.ruleId, body) : await billing.createRule(body); toast.success('Reminder saved'); setEdit(null); load() }
    catch (e) { toast.error('Not saved', e.message) }
  }
  const run = async () => { try { const r = await billing.runReminders(); toast.success(`${r.sent} reminder(s) sent`); load() } catch (e) { toast.error('Could not run', e.message) } }
  if (!data) return null
  return (
    <div className="space-y-3" data-testid="reminders">
      <Note title="How reminders work">Checked every hour. Each one goes to a client once per period (for example once for each end date). Use {'{business}'}, {'{plan}'}, {'{date}'}, {'{days}'}, {'{used}'}, {'{cap}'} and {'{link}'} in the text. SMS goes out only if "Subscription reminders" is on in Settings → Client notifications.</Note>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => setEdit({ kind: 'expiring', offset: 7, channels: ['email', 'ayn'], enabled: true, titleEn: '', titleAr: '', bodyEn: '', bodyAr: '' })} data-testid="rule-new"><Plus className="w-4 h-4" /> New reminder</Btn>
        <Btn onClick={run} data-testid="rules-run"><Play className="w-4 h-4" /> Run now</Btn>
      </div>
      {edit && (
        <div className="ayn-card p-4 space-y-3" data-testid="rule-editor">
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="When"><SearchSelect value={edit.kind} clearable={false} onChange={(k) => setEdit({ ...edit, kind: k })} options={Object.entries(KIND).map(([value, k]) => ({ value, label: k.label }))} /></Field>
            <Field label={KIND[edit.kind].unit}><input className={inp} style={st} type="number" min="0" value={edit.offset} onChange={(e) => setEdit({ ...edit, offset: e.target.value })} data-testid="rule-offset" /></Field>
            <Field label="Send by"><div className="flex gap-3 h-9 items-center">{[['email', 'Email'], ['sms', 'SMS'], ['ayn', 'Ayn notification']].map(([c, l]) => <Check key={c} checked={edit.channels.includes(c)} label={l} onChange={(x) => setEdit({ ...edit, channels: x ? [...edit.channels, c] : edit.channels.filter((y) => y !== c) })} />)}</div></Field>
            <Field label="On"><Check checked={edit.enabled} onChange={(x) => setEdit({ ...edit, enabled: x })} label="Active" /></Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Title (English)"><input className={inp} style={st} value={edit.titleEn} onChange={(e) => setEdit({ ...edit, titleEn: e.target.value })} data-testid="rule-title-en" /></Field>
            <Field label="Title (Arabic)"><input className={inp} style={st} dir="rtl" value={edit.titleAr} onChange={(e) => setEdit({ ...edit, titleAr: e.target.value })} data-testid="rule-title-ar" /></Field>
            <Field label="Message (English)"><textarea className="w-full rounded-lg border bg-transparent p-2 min-h-20" style={st} value={edit.bodyEn} onChange={(e) => setEdit({ ...edit, bodyEn: e.target.value })} data-testid="rule-body-en" /></Field>
            <Field label="Message (Arabic)"><textarea className="w-full rounded-lg border bg-transparent p-2 min-h-20" style={st} dir="rtl" value={edit.bodyAr} onChange={(e) => setEdit({ ...edit, bodyAr: e.target.value })} data-testid="rule-body-ar" /></Field>
          </div>
          <div className="flex gap-2"><Btn primary onClick={save} data-testid="rule-save"><Save className="w-4 h-4" /> Save</Btn><Btn onClick={() => setEdit(null)}>Cancel</Btn></div>
        </div>
      )}
      <DataTable rows={data.rules} empty="No reminders." onRowClick={(r) => setEdit(r)} initialSort={{ key: 'kind', dir: 'asc' }}
        columns={[{ key: 'kind', label: 'When', render: (r) => KIND[r.kind]?.label ?? r.kind }, { key: 'offset', label: 'Value', align: 'right', render: (r) => `${r.offset} ${KIND[r.kind]?.unit ?? ''}` },
          { key: 'channels', label: 'Send by', render: (r) => r.channels.join(', ') }, { key: 'titleEn', label: 'Title' },
          { key: 'enabled', label: 'On', render: (r) => (r.enabled ? 'Yes' : 'No') }]} />
      <Panel title="Sent" subtitle="The last 500 reminders.">
        <DataTable rows={log} empty="None sent yet." searchKeys={['client']} initialSort={{ key: 'atUtc', dir: 'desc' }}
          columns={[{ key: 'atUtc', label: 'When', render: (r) => when(r.atUtc) }, { key: 'client', label: 'Client' }, { key: 'kind', label: 'Reminder', render: (r) => `${KIND[r.kind]?.label ?? r.kind} (${r.offset})` },
            { key: 'channels', label: 'Result' }, { key: 'period', label: 'Period', dim: true }]} />
      </Panel>
    </div>
  )
}

/* ---------------------------------------------------------------- invoices */

/* ---------------------------------------------------------------- payments: dashboard + list */

/** Whose side a failure is on, as a pill: customer (they can retry), their bank, our setup (we must act), Moyasar, our check. */
export const SIDE = {
  customer: { label: 'Customer', color: 'var(--cyan)', hint: 'The customer can fix it: try again, another card, the right code.' },
  bank: { label: "Card's bank", color: 'var(--warning)', hint: "The card's bank refused or did not answer." },
  setup: { label: 'Our setup', color: 'var(--danger)', hint: 'Our Moyasar settings: we must act.' },
  moyasar: { label: 'Moyasar', color: 'var(--purple, #8b5cf6)', hint: 'Moyasar answered with an error or timed out.' },
  nazad: { label: 'Nazad check', color: 'var(--danger)', hint: 'Our own safety check refused it.' },
}
export const SidePill = ({ side }) => {
  const m = SIDE[side] ?? { label: side ?? '—', color: 'var(--text2)' }
  return <span title={m.hint} className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))] font-medium whitespace-nowrap" style={{ background: 'var(--bg3)', color: m.color }} data-side={side}>{m.label}</span>
}
const OUTCOME = {
  paid: { label: 'Paid', color: 'var(--success)' }, processing: { label: 'Processing', color: 'var(--cyan)' }, failed: { label: 'Failed', color: 'var(--danger)' },
  cancelled: { label: 'Cancelled', color: 'var(--text2)' }, expired: { label: 'Expired', color: 'var(--text2)' },
}
export const OutcomePill = ({ o }) => {
  const m = OUTCOME[o] ?? { label: o ?? '—', color: 'var(--text2)' }
  return <span className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))] font-medium" style={{ background: 'var(--bg3)', color: m.color }} data-outcome={o}>{m.label}</span>
}

function Invoices() {
  const toast = useToast()
  const [days, setDays] = useState('30')
  const [rep, setRep] = useState(null)
  const [rows, setRows] = useState(null)
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(() => Number(params.get('open')) || null)
  /* Opened from the search (?open=76) while already on this page. */
  const want = params.get('open')
  useEffect(() => { if (want) setOpen(Number(want)) }, [want])
  const [outcome, setOutcome] = useState('')
  const load = useCallback(() => {
    billing.report(Number(days)).then(setRep).catch((e) => toast.error('Could not load', e.message))
    billing.invoices({}).then(setRows).catch(() => {})
  }, [days, toast])
  useEffect(() => { load() }, [load])
  const exportCsv = async () => {
    try {
      const url = await fileUrl(`/api/sa/billing/report.csv?days=${days}`)
      const a = document.createElement('a'); a.href = url; a.download = `nazad-payments-${days}d.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) { toast.error('Could not export', e.message) }
  }
  if (!rep || !rows) return null
  const shown = rows.filter((r) => !outcome || r.outcome === outcome)
  const maxDay = Math.max(1, ...rep.daily.map((d) => d.paid + d.failed + d.processing + d.cancelled))
  return (
    <div className="space-y-4" data-testid="payments-dashboard">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
        <span className="flex-1" />
        <Btn onClick={load}><RefreshCw className="w-4 h-4" /> Refresh</Btn>
        <Btn onClick={exportCsv} data-testid="payments-csv"><Download className="w-4 h-4" /> Export CSV</Btn>
      </div>
      {rep.mode !== 'live' && <Note tone="warn" title="Moyasar is in TEST mode">Only Moyasar's test cards work (for example 4111 1111 1111 1111). Real cards are refused with "invalid card". Switch to the live keys in Moyasar &amp; rules to take real payments.</Note>}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        <StatCard label="Paid" value={num(rep.paid.count)} sub={sar(rep.paid.amountH)} tone="ok" onClick={() => setOutcome('paid')} />
        <StatCard label="Processing" value={num(rep.processing.count)} sub="waiting for the customer or bank" onClick={() => setOutcome('processing')} />
        <StatCard label="Failed" value={num(rep.failed.count)} sub={sar(rep.failed.amountH) + ' not collected'} tone={rep.failed.count ? 'bad' : 'neutral'} onClick={() => setOutcome('failed')} />
        <StatCard label="Cancelled" value={num(rep.cancelled.count + rep.expired.count)} sub="replaced by a newer try or expired" onClick={() => setOutcome('cancelled')} />
        <StatCard label="Success rate" value={rep.successRate == null ? '—' : `${rep.successRate}%`} sub="paid of all tries, without replaced ones" tone={rep.successRate != null && rep.successRate < 70 ? 'warn' : 'neutral'} onClick={() => setOutcome('')} />
      </div>

      {rep.daily.length > 1 && (
        <Panel title="By day" subtitle="Paid, failed, processing and cancelled payments started each day (Riyadh time)">
          <svg viewBox={`0 0 ${rep.daily.length * 22 + 8} 120`} className="w-full h-32" role="img" aria-label="Payments by day" data-testid="payments-daily">
            {rep.daily.map((d, i) => {
              let y = 104
              const part = (n, color) => { const h = (n / maxDay) * 96; y -= h; return n ? <rect x={4 + i * 22} y={y} width="16" height={h} fill={color} rx="2"><title>{`${d.day}: ${n}`}</title></rect> : null }
              return <g key={d.day}>{part(d.paid, 'var(--success)')}{part(d.failed, 'var(--danger)')}{part(d.processing, 'var(--cyan)')}{part(d.cancelled, 'var(--text3)')}
                {(i % Math.ceil(rep.daily.length / 8) === 0) && <text x={12 + i * 22} y="117" fontSize="8" textAnchor="middle" fill="var(--text3)">{d.day.slice(5)}</text>}</g>
            })}
          </svg>
          <div className="flex flex-wrap gap-3 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            {[['Paid', 'var(--success)'], ['Failed', 'var(--danger)'], ['Processing', 'var(--cyan)'], ['Cancelled', 'var(--text3)']].map(([l, c]) => <span key={l} className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}
          </div>
        </Panel>
      )}

      <Panel title="Needs attention" subtitle="Failed, or still processing after 30 minutes, in the last 3 days. Open one for every step.">
        <div data-testid="payments-attention"><DataTable rows={rep.attention} empty="Nothing needs attention." onRowClick={(r) => setOpen(r.invoiceId)} initialSort={{ key: 'createdAtUtc', dir: 'desc' }}
          columns={[{ key: 'createdAtUtc', label: 'When', render: (r) => when(r.createdAtUtc) }, { key: 'client', label: 'Client' }, { key: 'invoiceId', label: 'Invoice', dim: true },
            { key: 'amountH', label: 'Amount', align: 'right', render: (r) => sar(r.amountH) }, { key: 'outcome', label: 'Status', render: (r) => <OutcomePill o={r.outcome} /> },
            { key: 'reason', label: 'Why' }, { key: 'side', label: 'Whose side', render: (r) => <SidePill side={r.side} /> },
            { key: 'fix', label: 'Quick fix', render: (r) => <span className="line-clamp-2">{r.fix}</span> }]} /></div>
      </Panel>

      <Panel title="Why payments fail" subtitle="Each failure counted once per payment. Our setup and Nazad check need us; Customer and Card's bank are on the payer.">
        <div className="flex flex-wrap gap-2 mb-2" data-testid="payments-by-side">
          {rep.bySide.map((x) => <span key={x.side} className="flex items-center gap-1.5"><SidePill side={x.side} /><b>{num(x.count)}</b></span>)}
        </div>
        <div data-testid="payments-reasons"><DataTable rows={rep.byReason} empty="No failures in this period." onRowClick={(r) => r.lastInvoiceId && setOpen(r.lastInvoiceId)} initialSort={{ key: 'count', dir: 'desc' }}
          columns={[{ key: 'title', label: 'Reason' }, { key: 'side', label: 'Whose side', render: (r) => <SidePill side={r.side} /> },
            { key: 'count', label: 'Failures', align: 'right' }, { key: 'clients', label: 'Clients', align: 'right' },
            { key: 'fix', label: 'Quick fix', render: (r) => <span title={r.why}>{r.fix}</span> }, { key: 'lastAtUtc', label: 'Last', render: (r) => when(r.lastAtUtc) }]} /></div>
      </Panel>

      <Panel title="All payments" subtitle="Every payment try, newest first. Click one for its steps, ids and the reason.">
        <div className="mb-2"><Segmented value={outcome} onChange={setOutcome} options={[['', 'All'], ['paid', 'Paid'], ['processing', 'Processing'], ['failed', 'Failed'], ['cancelled', 'Cancelled']]} /></div>
        <DataTable rows={shown} empty="No payments." searchKeys={['invoiceId', 'tenantId', 'coupon', 'paymentId', 'receiptNo', 'reference', 'masked']} initialSort={{ key: 'createdAtUtc', dir: 'desc' }}
          onRowClick={(r) => setOpen(r.invoiceId)}
          columns={[{ key: 'invoiceId', label: 'No.' }, { key: 'tenantId', label: 'Client', dim: true }, { key: 'plan', label: 'Plan' }, { key: 'cycle', label: 'Cycle', dim: true },
            { key: 'amountH', label: 'Amount', align: 'right', render: (r) => sar(r.amountH) },
            { key: 'outcome', label: 'Status', render: (r) => <OutcomePill o={r.outcome} /> },
            { key: 'reason', label: 'Why', render: (r) => r.diagnosis ? <span className="flex items-center gap-1.5"><SidePill side={r.diagnosis.side} />{r.diagnosis.title}</span> : r.cancelReason ?? '—' },
            { key: 'attempts', label: 'Tries', align: 'right', render: (r) => r.attempts ?? 0 },
            { key: 'receiptNo', label: 'Receipt' }, { key: 'method', label: 'Method', render: methodText },
            { key: 'createdAtUtc', label: 'Created', render: (r) => when(r.createdAtUtc) }, { key: 'paidAtUtc', label: 'Paid at', render: (r) => (r.paidAtUtc ? when(r.paidAtUtc) : '—') }]} />
      </Panel>
      <PaymentDrawer invoiceId={open} onClose={() => { setOpen(null); if (params.get('open')) setParams({}, { replace: true }); load() }} />
    </div>
  )
}

/** The reason for a failed payment, as support needs it: why, whose side, the quick fix. */
export function DiagnosisCard({ d, outcome, cancelReason }) {
  if (outcome === 'paid') return <Note tone="ok" icon={CheckCircle2} title="Paid">The plan was activated. The steps below show each part of the payment.</Note>
  if (!d) {
    if (outcome === 'cancelled') return <Note title="Cancelled">{cancelReason ?? 'Replaced or stopped.'} If the customer pays it anyway, it is still activated.</Note>
    if (outcome === 'processing') return <Note title="Processing">Waiting for the customer or the bank. Press Check with Moyasar on the client's Subscription tab if it stays like this for more than 30 minutes.</Note>
    return null
  }
  return (
    <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: d.side === 'setup' || d.side === 'nazad' ? 'var(--danger)' : 'var(--border)' }} data-testid="diagnosis-card" data-code={d.code}>
      <div className="flex flex-wrap items-center gap-2"><b style={{ color: 'var(--text)' }}>{d.title}</b><SidePill side={d.side} />{d.retry && <span className={small} style={{ color: 'var(--text3)' }}>customer can try again</span>}</div>
      <p className={small} style={{ color: 'var(--text2)' }}><b>Why: </b>{d.why}</p>
      <p className={small} style={{ color: 'var(--text)' }}><b>Quick fix: </b>{d.fix}</p>
      <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>The customer saw: "{d.customerEn}"</p>
    </div>
  )
}

const methodText = (r) => r.method ? [{ creditcard: 'Card', applepay: 'Apple Pay', stcpay: 'STC Pay' }[r.method] ?? r.method, r.method !== 'stcpay' && r.brand, r.masked].filter(Boolean).join(' · ') : '—'
const STEP = {
  'checkout.created': 'Payment started', cancelled: 'Invoice replaced', 'webhook.payment_failed': 'Webhook: payment failed', 'moyasar.request': 'Sent to Moyasar', 'moyasar.response': 'Moyasar answered', 'customer.completed': 'Customer paid in the form',
  'customer.failed': 'Payment failed in the form', 'customer.returned': 'Customer came back', 'webhook.payment_paid': 'Webhook: payment paid', 'webhook.verification': 'Webhook verification',
  activated: 'Plan activated', error: 'Problem',
}
const stepName = (k) => STEP[k] ?? k

/** Every step of one payment: what we sent, what Moyasar answered, what the customer did, and the ids on both sides. */
export function PaymentDrawer({ invoiceId, onClose }) {
  const toast = useToast()
  const [d, setD] = useState(null)
  const [raw, setRaw] = useState(null)
  useEffect(() => { setD(null); setRaw(null); if (invoiceId) billing.timeline(invoiceId).then(setD).catch((e) => toast.error('Could not load', e.message)) }, [invoiceId, toast])
  const i = d?.invoice
  const Id = ({ k, v }) => (v ? <><dt style={{ color: 'var(--text3)' }}>{k}</dt><dd className="font-mono break-all" style={{ color: 'var(--text)' }}>{v}</dd></> : null)
  return (
    <Drawer open={!!invoiceId} onClose={onClose} title={`Payment · invoice ${invoiceId ?? ''}`} subtitle={i ? `${i.plan} ${i.cycle} · ${sar(i.amountH)} · ${i.status}` : ''}>
      {!d ? <p className={small}>Loading…</p> : (
        <div className="space-y-4" data-testid="payment-drawer">
          <div className="flex items-center gap-2"><OutcomePill o={i.outcome} />{i.attempts > 0 && <span className={small} style={{ color: 'var(--text2)' }}>{i.attempts} {i.attempts === 1 ? 'try' : 'tries'}</span>}</div>
          <DiagnosisCard d={i.diagnosis} outcome={i.outcome} cancelReason={i.cancelReason} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[length:calc(12.5px*var(--fz))]">
            <Id k="Our invoice" v={i.invoiceId} /><Id k="Receipt" v={i.receiptNo} /><Id k="Client" v={i.tenantId} />
            <Id k="Moyasar payment" v={i.paymentId} /><Id k="Moyasar invoice" v={i.moyasarInvoiceId} /><Id k="Method" v={i.method ? methodText(i) : null} />
            <Id k="Bank reference" v={i.reference} /><Id k="Authorisation" v={i.authCode} /><Id k="Moyasar fee" v={i.feeH != null ? sar(i.feeH) : null} />
            <Id k="Period" v={i.periodStartUtc ? `${day(i.periodStartUtc)} → ${day(i.periodEndUtc)}` : null} /><Id k="Last message" v={i.lastMessage} /><Id k="Error" v={i.error} /><Id k="Cancelled because" v={i.cancelReason} />
          </dl>
          <ol className="space-y-2 border-s ps-4" style={{ borderColor: 'var(--border)' }} data-testid="payment-steps">
            {d.steps.map((x) => (
              <li key={x.id} className="relative" data-step={x.kind} data-ok={x.ok}>
                <span className="absolute -start-[21px] top-1.5 h-2.5 w-2.5 rounded-full" style={{ background: x.ok ? 'var(--success)' : 'var(--danger)' }} />
                <div className="flex flex-wrap items-center gap-2 text-[length:calc(12.5px*var(--fz))]">
                  <b style={{ color: 'var(--text)' }}>{stepName(x.kind)}</b>
                  <span className="px-1.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text2)' }}>{x.side}</span>
                  {x.httpStatus ? <span style={{ color: x.ok ? 'var(--text3)' : 'var(--danger)' }}>HTTP {x.httpStatus}</span> : null}
                  {x.paymentStatus && <span style={{ color: 'var(--text2)' }}>{x.paymentStatus}</span>}
                  <span className="ms-auto" style={{ color: 'var(--text3)' }}>{when(x.atUtc)}{x.actor ? ` · ${x.actor}` : ''}</span>
                </div>
                {x.message && <p className={small} style={{ color: x.ok ? 'var(--text2)' : 'var(--danger)' }}>{x.message}{x.responseCode ? ` (bank code ${x.responseCode})` : ''}</p>}
                {x.diagnosis && <p className="flex flex-wrap items-center gap-1.5 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }} data-step-diag={x.diagnosis.code}><SidePill side={x.diagnosis.side} /><b>{x.diagnosis.title}.</b> {x.diagnosis.fix}</p>}
                {(x.paymentId || x.reference || x.masked) && <p className="font-mono text-[length:calc(11px*var(--fz))] break-all" style={{ color: 'var(--text3)' }}>
                  {[x.paymentId, x.method, x.brand, x.masked, x.reference && `ref ${x.reference}`, x.authCode && `auth ${x.authCode}`].filter(Boolean).join(' · ')}</p>}
                {x.detail && <button type="button" className="underline text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text2)' }} onClick={() => setRaw(raw === x.id ? null : x.id)}>{raw === x.id ? 'Hide data' : 'Show data'}</button>}
                {raw === x.id && <pre className="mt-1 p-2 rounded text-[length:calc(11px*var(--fz))] overflow-auto max-h-64 whitespace-pre-wrap break-all" style={{ background: 'var(--bg2)', color: 'var(--text)' }} dir="ltr">{pretty(x.detail)}</pre>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Drawer>
  )
}
const pretty = (t) => { try { return JSON.stringify(JSON.parse(t), null, 2) } catch { return t } }

/** Every payment step on the platform, newest first; errors only by default. */
function PaymentLog() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [errors, setErrors] = useState('errors')
  const [open, setOpen] = useState(null)
  useEffect(() => { billing.events({ errors: errors === 'errors' ? true : undefined, take: 500 }).then(setRows).catch((e) => toast.error('Could not load', e.message)) }, [errors, toast])
  if (!rows) return null
  return (
    <div className="space-y-3" data-testid="payment-log">
      <Segmented value={errors} onChange={setErrors} options={[['errors', 'Errors only'], ['all', 'Every step']]} />
      <DataTable rows={rows} empty="Nothing recorded." searchKeys={['message', 'paymentId', 'invoiceId', 'tenantId', 'reference', 'moyasarInvoiceId']} initialSort={{ key: 'atUtc', dir: 'desc' }}
        onRowClick={(r) => r.invoiceId && setOpen(r.invoiceId)}
        columns={[{ key: 'atUtc', label: 'When', render: (r) => when(r.atUtc) }, { key: 'kind', label: 'Step', render: (r) => stepName(r.kind) }, { key: 'side', label: 'Side', dim: true },
          { key: 'ok', label: 'OK', render: (r) => (r.ok ? '✓' : <span style={{ color: 'var(--danger)' }}>✗</span>) }, { key: 'httpStatus', label: 'HTTP', dim: true },
          { key: 'invoiceId', label: 'Invoice' }, { key: 'tenantId', label: 'Client', dim: true }, { key: 'paymentId', label: 'Moyasar payment', dim: true },
          { key: 'message', label: 'Message', render: (r) => <span className="line-clamp-2">{r.message ?? '—'}</span> }]} />
      <PaymentDrawer invoiceId={open} onClose={() => setOpen(null)} />
    </div>
  )
}

/* ---------------------------------------------------------------- settings */

function Settings() {
  const toast = useToast()
  const [s, setS] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [secret, setSecret] = useState('')
  const [webhook, setWebhook] = useState('')
  const [check, setCheck] = useState(null)
  const [saved, setSaved] = useState(null)
  const load = useCallback(() => billing.settings().then((r) => { setS(r); setCfg(r.config) }).catch((e) => toast.error('Could not load', e.message)), [toast])
  useEffect(() => { load() }, [load])
  if (!cfg) return null
  const save = async () => {
    try {
      const r = await billing.saveSettings({ config: cfg, secretKey: secret || undefined, webhookSecret: webhook || undefined })
      setS(r); setCfg(r.config); setSecret(''); setWebhook('')
      if (r.keyCheck) setCheck(r.keyCheck)
      if (r.keyCheck && !r.keyCheck.ok) toast.error('Saved, but Moyasar refused the secret key', r.keyCheck.message)
      else toast.success('Saved')
      setSaved({ ok: true, text: 'Saved.' })
    } catch (e) { toast.error('Not saved', e.message); setSaved({ ok: false, text: `Not saved: ${e.message}` }) }
  }
  /* Start again: removes the publishable and secret keys (the webhook token is replaced when a new one is saved). */
  const removeKeys = async () => {
    if (!window.confirm('Remove the Moyasar keys? Payments stop until new keys are saved.')) return
    try {
      const r = await billing.saveSettings({ config: { ...cfg, publishableKey: null }, clearSecret: true })
      setS(r); setCfg(r.config); setSecret(''); setWebhook(''); setCheck(null); setSaved({ ok: true, text: 'Keys removed. Paste the new keys and press Save keys.' })
    } catch (e) { setSaved({ ok: false, text: `Not removed: ${e.message}` }) }
  }
  const test = async () => { try { setCheck(await billing.testConnection()) } catch (e) { toast.error('Could not test', e.message) } }
  const toggle = (key, value) => setCfg({ ...cfg, [key]: (cfg[key] ?? []).includes(value) ? cfg[key].filter((x) => x !== value) : [...(cfg[key] ?? []), value] })
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="billing-settings">
      <div className="ayn-card p-4 space-y-3">
        <div className="flex items-center gap-2"><CreditCard className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b style={{ color: 'var(--text)' }}>Moyasar</b>
          <span className="ms-auto px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))]" data-testid="moyasar-state"
            style={{ background: s.secretSet ? 'var(--success-light)' : 'var(--bg3)', color: s.secretSet ? 'var(--success)' : 'var(--text3)' }}>
            {s.secretSet ? `Connected (${s.secretMode}, …${s.secretEnds})` : 'Not connected'}</span></div>
        <p className={small} style={{ color: 'var(--text2)' }}>From dashboard.moyasar.com → Settings → API keys. Start with the test keys; switch to live keys when ready. The secret key is kept encrypted and never shown again.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={test} disabled={!s.secretSet} data-testid="moyasar-test"><CheckCircle2 className="w-4 h-4" /> Test connection</Btn>
          {check && <span className={small} data-testid="moyasar-test-result" data-ok={check.ok} style={{ color: check.ok ? 'var(--success)' : 'var(--danger)' }}>{check.message}</span>}
        </div>
        <Field label={`Publishable key (pk_…)${s.publishableMode ? ` — ${s.publishableMode}` : ''}`}><input className={inp} style={st} value={cfg.publishableKey ?? ''} onChange={(e) => setCfg({ ...cfg, publishableKey: e.target.value })} /></Field>
        <Field label={s.secretSet ? 'Secret key (sk_…) — leave empty to keep the current one' : 'Secret key (sk_…)'}><input className={inp} style={st} type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} data-testid="moyasar-secret" /></Field>
        <Field label="Webhook" hint="In Moyasar → Settings → Webhooks: add this address, choose payment_paid, set a secret token and paste the same token here.">
          <div className="flex gap-2"><input className={inp} style={st} readOnly value={s.webhookUrl} /><Btn onClick={() => navigator.clipboard?.writeText(s.webhookUrl)}><Copy className="w-4 h-4" /></Btn></div>
        </Field>
        <div className="rounded-lg border p-3 space-y-1" style={st} data-testid="webhook-verification">
          <div className="flex items-center gap-2"><b className={small}>Moyasar verification code</b>
            <Btn onClick={load} data-testid="verification-refresh"><RefreshCw className="w-4 h-4" /> Refresh</Btn></div>
          {s.webhookVerification ? (<>
            <div className="text-[length:calc(22px*var(--fz))] font-semibold tracking-widest" style={{ color: 'var(--text)' }} data-testid="verification-code">{s.webhookVerification.code}</div>
            <p className={small} style={{ color: 'var(--text2)' }}>Received {when(s.webhookVerification.atUtc)}. Type it into Moyasar within 30 minutes.</p>
            {!s.webhookVerification.secretMatched && <p className={small} style={{ color: 'var(--warning)' }}>The secret token Moyasar sent does not match the one saved here. Save the same token in both places before payments arrive.</p>}
          </>) : <p className={small} style={{ color: 'var(--text3)' }}>None yet. Add the webhook in Moyasar, then press Refresh.</p>}
        </div>
        <Field label={s.webhookSet ? 'Webhook secret token — leave empty to keep it' : 'Webhook secret token'}><input className={inp} style={st} type="password" autoComplete="off" value={webhook} onChange={(e) => setWebhook(e.target.value)} /></Field>
        <Field label="Return address after paying" hint="Your POSMAIN address, e.g. https://pos.wateeq.com. Needed: behind the server's proxy the API cannot see its own public address."><input className={inp} style={st} value={cfg.returnBaseUrl ?? ''} onChange={(e) => setCfg({ ...cfg, returnBaseUrl: e.target.value })} /></Field>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Btn primary onClick={save} data-testid="moyasar-save"><Save className="w-4 h-4" /> Save keys</Btn>
          <Btn onClick={removeKeys} data-testid="moyasar-remove">Remove keys</Btn>
          {saved && <span className={small} data-testid="moyasar-save-result" style={{ color: saved.ok ? 'var(--success)' : 'var(--danger)' }}>{saved.text}</span>}
        </div>
      </div>
      <div className="ayn-card p-4 space-y-3" data-testid="payment-methods">
        <b style={{ color: 'var(--text)' }}>How customers pay</b>
        <Segmented value={cfg.checkoutMode ?? 'form'} onChange={(m) => setCfg({ ...cfg, checkoutMode: m })}
          options={[['form', 'Payment form in POSMAIN'], ['invoice', "Moyasar's invoice page"]]} />
        <p className={small} style={{ color: 'var(--text2)' }}>{(cfg.checkoutMode ?? 'form') === 'form'
          ? 'Moyasar\'s form opens inside POSMAIN with the methods below. Each method must also be active on your Moyasar account.'
          : 'The customer is sent to a Moyasar invoice page and comes back. Methods there are whatever your Moyasar account has on.'}</p>
        {(cfg.checkoutMode ?? 'form') === 'form' && (<>
          <div className="flex flex-wrap gap-4">
            {[['creditcard', 'Cards (mada, Visa, Mastercard…)'], ['applepay', 'Apple Pay'], ['stcpay', 'STC Pay']].map(([k, l]) =>
              <Check key={k} checked={(cfg.methods ?? []).includes(k)} label={l} onChange={() => toggle('methods', k)} testid={`method-${k}`} />)}
          </div>
          {(cfg.methods ?? []).includes('creditcard') && (
            <div className="flex flex-wrap gap-4">
              {[['mada', 'mada'], ['visa', 'Visa'], ['mastercard', 'Mastercard'], ['amex', 'Amex']].map(([k, l]) =>
                <Check key={k} checked={(cfg.networks ?? []).includes(k)} label={l} onChange={() => toggle('networks', k)} testid={`network-${k}`} />)}
            </div>
          )}
          {(cfg.methods ?? []).includes('applepay') && (<>
            <Field label="Name on the Apple Pay sheet"><input className={inp} style={st} value={cfg.applePayLabel ?? ''} onChange={(e) => setCfg({ ...cfg, applePayLabel: e.target.value })} /></Field>
            <Field label="Apple Pay domain file" hint={`Moyasar → Settings → Apple Pay Domains → add ${(s.publicBase || '').replace(/^https?:\/\//, '')} (and each client address) → Download, open the file and paste its text here. It is served at ${s.applePayFileUrl}. Then press Validate and Register in Moyasar.`}>
              <textarea className="w-full rounded-lg border bg-transparent p-2 min-h-20 font-mono text-[length:calc(11px*var(--fz))]" style={st} value={cfg.applePayAssociation ?? ''}
                onChange={(e) => setCfg({ ...cfg, applePayAssociation: e.target.value })} data-testid="applepay-file" />
            </Field>
          </>)}
        </>)}
        <Btn primary onClick={save} data-testid="methods-save"><Save className="w-4 h-4" /> Save</Btn>
      </div>
      <div className="ayn-card p-4 space-y-3">
        <b style={{ color: 'var(--text)' }}>Rules</b>
        <div className="grid gap-3 grid-cols-2">
          <Field label="Trial days" hint="New sign-ups get the trial plan for this long."><input className={inp} style={st} type="number" min="0" value={cfg.trialDays} onChange={(e) => setCfg({ ...cfg, trialDays: Number(e.target.value) })} /></Field>
          <Field label="Trial plan"><input className={inp} style={st} value={cfg.trialPlan} onChange={(e) => setCfg({ ...cfg, trialPlan: e.target.value })} /></Field>
          <Field label="Grace for the open shift (hours)" hint="After a paid plan ends, the shift already open may keep selling this long."><input className={inp} style={st} type="number" min="0" value={cfg.graceHours} onChange={(e) => setCfg({ ...cfg, graceHours: Number(e.target.value) })} /></Field>
          <Field label="Keep old price if renewed within (days)" hint="A customer who renews this soon after the end keeps their old price."><input className={inp} style={st} type="number" min="0" value={cfg.keepPriceDays} onChange={(e) => setCfg({ ...cfg, keepPriceDays: Number(e.target.value) })} /></Field>
          <Field label="Free plan code"><input className={inp} style={st} value={cfg.freePlan} onChange={(e) => setCfg({ ...cfg, freePlan: e.target.value })} /></Field>
        </div>
        <Btn primary onClick={save} data-testid="billing-save"><Save className="w-4 h-4" /> Save</Btn>
      </div>
    </div>
  )
}

/* ==================================================================== client tab */

export function ClientSubscription({ clientId }) {
  const toast = useToast()
  const [d, setD] = useState(null)
  const [plans, setPlans] = useState([])
  const [disc, setDisc] = useState({ mode: 'none', pct: '', price: '', ends: '', note: '' })
  const [days, setDays] = useState({ days: 7, reason: '' })
  const [setp, setSetp] = useState({ plan: '', cycle: 'monthly', trial: false, ends: '', reason: '' })
  const [openInv, setOpenInv] = useState(null)
  const load = useCallback(() => billing.client(clientId).then((r) => {
    setD(r)
    const s = r.state
    setDisc({ mode: s.discountPriceH ? 'price' : s.discountPct ? 'pct' : 'none', pct: s.discountPct ?? '', price: s.discountPriceH ? s.discountPriceH / 100 : '', ends: (s.discountEndsUtc ?? '').slice(0, 10), note: r.discountNote ?? '' })
  }).catch((e) => toast.error('Could not load', e.message)), [clientId, toast])
  useEffect(() => { load(); billing.plans().then((p) => setPlans(p.plans.filter((x) => x.isActive))).catch(() => {}) }, [load])
  if (!d) return null
  const s = d.state
  const w = subWarning(s)
  const run = async (fn, ok) => { try { await fn(); toast.success(ok); load() } catch (e) { toast.error('Not saved', e.message) } }
  return (
    <div className="space-y-4" data-testid="client-subscription">
      {w && <Note tone={w.tone} title="Subscription">{w.text}</Note>}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        <StatCard label="Status" value={<SubPill s={s.status} />} onClick={() => {}} />
        <StatCard label="Plan" value={s.planNameEn} sub={s.cycle ?? ''} onClick={() => {}} />
        <StatCard label={s.status === 'expired' ? 'Ended' : 'Ends'} value={day(s.endsUtc)} sub={s.daysLeft == null ? '' : `${s.daysLeft} day(s)`} tone={s.warning === 'expired' ? 'bad' : s.warning !== 'none' ? 'warn' : 'neutral'} onClick={() => {}} />
        <StatCard label="Kept price" value={sar(s.lockedPriceH)} sub={s.lockedCycle ?? ''} onClick={() => {}} />
        <StatCard label="Last sign-in" value={d.lastLoginUtc ? when(d.lastLoginUtc) : '—'} tone={d.lastLoginUtc && (Date.now() - new Date(d.lastLoginUtc)) > 3 * 86400e3 ? 'warn' : 'neutral'} onClick={() => {}} />
      </div>
      {s.limits?.salesPerYear && s.salesThisYear != null && <p className={small} style={{ color: 'var(--text2)' }}>Free sales this year: {num(s.salesThisYear)} of {num(s.limits.salesPerYear)}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="ayn-card p-4 space-y-3">
          <div className="flex items-center gap-2"><Tag className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b>Discount for this client</b></div>
          <Segmented value={disc.mode} onChange={(m) => setDisc({ ...disc, mode: m })} options={[['none', 'None'], ['pct', '% off'], ['price', 'Special price']]} />
          {disc.mode === 'pct' && <Field label="Percent off every payment"><input className={inp} style={st} type="number" min="1" max="100" value={disc.pct} onChange={(e) => setDisc({ ...disc, pct: e.target.value })} data-testid="disc-pct" /></Field>}
          {disc.mode === 'price' && <Field label="Monthly price (SAR); yearly = 10 ×"><input className={inp} style={st} type="number" min="0" value={disc.price} onChange={(e) => setDisc({ ...disc, price: e.target.value })} data-testid="disc-price" /></Field>}
          {disc.mode !== 'none' && <Field label="Until (empty = no end)"><input type="date" className={inp} style={st} value={disc.ends} onChange={(e) => setDisc({ ...disc, ends: e.target.value })} /></Field>}
          <Field label="Note"><input className={inp} style={st} value={disc.note} onChange={(e) => setDisc({ ...disc, note: e.target.value })} /></Field>
          <Btn primary data-testid="disc-save" onClick={() => run(() => billing.discount(clientId, {
            pct: disc.mode === 'pct' ? Number(disc.pct) : null, priceH: disc.mode === 'price' ? Math.round(Number(disc.price) * 100) : null,
            endsUtc: disc.mode !== 'none' && disc.ends ? disc.ends : null, note: disc.note }), 'Discount saved')}><Save className="w-4 h-4" /> Save</Btn>
        </div>
        <div className="ayn-card p-4 space-y-3">
          <div className="flex items-center gap-2"><CalendarPlus className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b>Free extra days</b></div>
          <Field label="Days"><input className={inp} style={st} type="number" min="1" max="366" value={days.days} onChange={(e) => setDays({ ...days, days: Number(e.target.value) })} data-testid="days-n" /></Field>
          <Field label="Reason (audit log)"><input className={inp} style={st} value={days.reason} onChange={(e) => setDays({ ...days, reason: e.target.value })} data-testid="days-reason" /></Field>
          <Btn primary data-testid="days-save" disabled={!days.reason.trim()} onClick={() => run(() => billing.extraDays(clientId, days), `${days.days} day(s) added`)}><Plus className="w-4 h-4" /> Add days</Btn>
        </div>
        <div className="ayn-card p-4 space-y-3">
          <div className="flex items-center gap-2"><RefreshCw className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b>Set the plan by hand</b></div>
          <Field label="Plan"><SearchSelect value={setp.plan} onChange={(v) => setSetp({ ...setp, plan: v ?? '' })} options={plans.map((p) => ({ value: p.code, label: p.nameEn }))} placeholder="Choose" /></Field>
          <div className="flex flex-wrap gap-3"><Segmented value={setp.cycle} onChange={(c) => setSetp({ ...setp, cycle: c })} options={[['monthly', 'Monthly'], ['annual', 'Yearly']]} /><Check checked={setp.trial} onChange={(x) => setSetp({ ...setp, trial: x })} label="As a trial" /></div>
          <Field label="Until (empty = trial days, or 30 days)"><input type="date" className={inp} style={st} value={setp.ends} onChange={(e) => setSetp({ ...setp, ends: e.target.value })} /></Field>
          <Field label="Reason (audit log)"><input className={inp} style={st} value={setp.reason} onChange={(e) => setSetp({ ...setp, reason: e.target.value })} /></Field>
          <Btn primary disabled={!setp.plan || !setp.reason.trim()} onClick={() => run(() => billing.setPlan(clientId, { plan: setp.plan, cycle: setp.cycle, trial: setp.trial, endsUtc: setp.ends || null, reason: setp.reason }), 'Plan set')}><Save className="w-4 h-4" /> Set</Btn>
          <p className={small} style={{ color: 'var(--text3)' }}>For corrections and agreed deals. Customers normally pay in POSMAIN.</p>
        </div>
      </div>

      <Panel title="Payments">
        <DataTable rows={d.invoices} empty="No payments yet." initialSort={{ key: 'createdAtUtc', dir: 'desc' }} onRowClick={(r) => setOpenInv(r.invoiceId)}
          columns={[{ key: 'invoiceId', label: 'No.' }, { key: 'plan', label: 'Plan' }, { key: 'cycle', label: 'Cycle', dim: true }, { key: 'amountH', label: 'Paid', align: 'right', render: (r) => sar(r.amountH) },
            { key: 'coupon', label: 'Code', dim: true }, { key: 'status', label: 'Status' }, { key: 'receiptNo', label: 'Receipt' }, { key: 'method', label: 'Method', render: methodText }, { key: 'period', label: 'Covers', render: (r) => (r.periodStartUtc ? `${day(r.periodStartUtc)} → ${day(r.periodEndUtc)}` : '—') },
            { key: 'createdAtUtc', label: 'Created', render: (r) => when(r.createdAtUtc) },
            { key: 'check', label: '', render: (r) => (r.status === 'pending' ? <button className="underline" onClick={(e) => { e.stopPropagation(); run(() => billing.verify(clientId, r.invoiceId), 'Checked with Moyasar') }}>Check with Moyasar</button> : null) }]} />
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="History">
          {d.events.length === 0 ? <p className={small}>Nothing yet.</p> : d.events.map((e, i) => <p key={i} className={small} style={{ color: 'var(--text2)' }}><Clock className="inline w-3 h-3" /> {when(e.atUtc)} · {e.detail} · {e.actor}{e.reason ? ` · “${e.reason}”` : ''}</p>)}
        </Panel>
        <PaymentDrawer invoiceId={openInv} onClose={() => setOpenInv(null)} />
        <Panel title="Reminders sent">
          {d.reminders.length === 0 ? <p className={small}>None yet.</p> : d.reminders.map((r, i) => <p key={i} className={small} style={{ color: 'var(--text2)' }}><BellRing className="inline w-3 h-3" /> {when(r.atUtc)} · {KIND[r.kind]?.label ?? r.kind} ({r.offset}) · {r.channels}</p>)}
        </Panel>
      </div>
    </div>
  )
}

/** A one-line warning shown at the top of every client page when the subscription needs attention. */
export function ClientSubscriptionStrip({ clientId, onOpen }) {
  const [s, setS] = useState(null)
  useEffect(() => { billing.client(clientId).then((r) => setS(r.state)).catch(() => {}) }, [clientId])
  const w = subWarning(s)
  if (!w) return null
  return (
    <button type="button" onClick={onOpen} data-testid="client-sub-strip" data-warning={s.warning}
      className="w-full text-start rounded-lg border px-3 py-2 flex items-center gap-2 text-[length:calc(13px*var(--fz))]"
      style={{ background: w.tone === 'bad' ? 'var(--danger-light)' : 'var(--warning-light)', borderColor: w.tone === 'bad' ? 'var(--danger)' : 'var(--warning)', color: 'var(--text)' }}>
      {w.tone === 'bad' ? <AlertTriangle className="w-4 h-4" style={{ color: 'var(--danger)' }} /> : <Clock className="w-4 h-4" style={{ color: 'var(--warning)' }} />}
      <span className="flex-1">{w.text}</span><span className="underline">Open subscription</span>
    </button>
  )
}

