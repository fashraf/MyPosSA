import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileText, KeyRound, Mail, Plus, RefreshCw, Save, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { PageHeader } from '../components'
import SearchSelect from '../components/SearchSelect'
import { aiMenu } from '../services'
import { useToast } from '../toast'
import { Drawer, Note, Panel, Segmented, StatCard, num, when } from '../ayn'
import DataTable from '../../lib/DataTable'
import { fileUrl } from '../../lib/api'

const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full'
const st = { borderColor: 'var(--border)', color: 'var(--text)' }
const small = 'text-[length:calc(12px*var(--fz))]'
const usd = (v) => (v == null ? '—' : `$${Number(v).toFixed(Number(v) < 1 ? 4 : 2)}`)
const pct = (v) => (v == null ? '—' : `${Math.round(Number(v) * 100)}%`)
const Btn = ({ primary, danger, children, ...rest }) => (
  <button {...rest} className="h-9 px-3 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50 border"
    style={primary ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' } : danger ? { background: 'var(--danger)', color: '#fff', borderColor: 'transparent' } : st}>{children}</button>
)
const Field = ({ label, hint, children }) => (
  <label className="block space-y-1"><span className={small} style={{ color: 'var(--text2)' }}>{label}</span>{children}
    {hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}</label>
)
const Toggle = ({ checked, onChange, label, testid }) => (
  <label className="flex items-center gap-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text)' }}>
    <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} data-testid={testid} /> {label}
  </label>
)
const STATUS_TONE = { ready: 'var(--success)', imported: 'var(--success)', review: 'var(--warning)', processing: 'var(--cyan)', queued: 'var(--cyan)', failed: 'var(--danger)', blocked: 'var(--warning)', waiting: 'var(--text3)' }
const Pill = ({ s }) => <span className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))]" style={{ background: 'var(--bg3)', color: STATUS_TONE[s] ?? 'var(--text2)' }}>{s ?? '—'}</span>

/* ==================================================================== platform settings (Settings → AI) */

export function AiMenuSettingsPanel() {
  const toast = useToast()
  const [v, setV] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [prices, setPrices] = useState({})
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => aiMenu.config().then((r) => { setV(r); setCfg(r.config); setPrices(r.pricing) }).catch((e) => toast.error('Could not load', e.message)), [toast])
  useEffect(() => { load() }, [load])
  if (!cfg) return null
  const set = (k, val) => setCfg((c) => ({ ...c, [k]: val }))
  const save = async () => {
    setBusy(true)
    try { const r = await aiMenu.saveConfig(cfg); setV(r); setCfg(r.config); toast.success('AI menu import settings saved') }
    catch (e) { toast.error('Not saved', e.message) } finally { setBusy(false) }
  }
  const savePrices = async () => {
    setBusy(true)
    try { const r = await aiMenu.savePricing(prices); setV(r); setPrices(r.pricing); toast.success('Prices saved') }
    catch (e) { toast.error('Not saved', e.message) } finally { setBusy(false) }
  }
  const formats = ['jpg', 'png', 'webp', 'pdf']
  return (
    <div className="space-y-4" data-testid="ai-menu-settings">
      <div className="ayn-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2"><Sparkles className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b style={{ color: 'var(--text)' }}>AI menu import</b>
          <span className="ms-auto px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))]" data-testid="ai-menu-state"
            style={{ background: cfg.killSwitch ? 'var(--danger-light)' : cfg.enabled ? 'var(--success-light)' : 'var(--bg3)', color: cfg.killSwitch ? 'var(--danger)' : cfg.enabled ? 'var(--success)' : 'var(--text3)' }}>
            {cfg.killSwitch ? 'Paused (kill switch)' : cfg.enabled ? 'On' : 'Off'}</span></div>
        <div className="grid gap-3 md:grid-cols-3">
          <Toggle checked={cfg.enabled} onChange={(x) => set('enabled', x)} label="Feature on for the platform" testid="cfg-enabled" />
          <Toggle checked={cfg.defaultClientEnabled} onChange={(x) => set('defaultClientEnabled', x)} label="On for clients by default" />
          <Toggle checked={cfg.killSwitch} onChange={(x) => set('killSwitch', x)} label="Kill switch: stop every AI call now" testid="cfg-kill" />
          <Toggle checked={cfg.autoProcess} onChange={(x) => set('autoProcess', x)} label="Start reading as soon as a file arrives" />
          <Toggle checked label="Review required before saving (always on)" onChange={() => {}} />
          <Toggle checked={cfg.budgetOverride} onChange={(x) => set('budgetOverride', x)} label="Allow calls past every budget (override)" />
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Files per client" hint="Photos and PDFs. Excel and typing do not count."><input className={inp} style={st} type="number" min="0" value={cfg.maxUploads} onChange={(e) => set('maxUploads', Number(e.target.value))} data-testid="cfg-max" /></Field>
          <Field label="Largest file (MB)"><input className={inp} style={st} type="number" min="1" max="32" value={cfg.maxFileMb} onChange={(e) => set('maxFileMb', Number(e.target.value))} /></Field>
          <Field label="PDF pages (max)"><input className={inp} style={st} type="number" min="1" max="100" value={cfg.maxPdfPages} onChange={(e) => set('maxPdfPages', Number(e.target.value))} /></Field>
          <Field label="Keep files (days)" hint="The log stays; the file is deleted."><input className={inp} style={st} type="number" min="7" value={cfg.retentionDays} onChange={(e) => set('retentionDays', Number(e.target.value))} /></Field>
          <Field label="Monthly budget, all clients (USD)"><input className={inp} style={st} type="number" min="0" step="1" value={cfg.monthlyBudgetUsd} onChange={(e) => set('monthlyBudgetUsd', Number(e.target.value))} data-testid="cfg-budget" /></Field>
          <Field label="Monthly budget per client (USD)" hint="A client's own budget wins."><input className={inp} style={st} type="number" min="0" step="0.5" value={cfg.clientMonthlyBudgetUsd} onChange={(e) => set('clientMonthlyBudgetUsd', Number(e.target.value))} /></Field>
          <Field label="Warn at (%)" hint="A notification in Ayn, once a month."><input className={inp} style={st} type="number" min="1" max="100" value={cfg.warnPct} onChange={(e) => set('warnPct', Number(e.target.value))} /></Field>
          <Field label="Formats">
            <div className="flex flex-wrap gap-3 h-9 items-center">{formats.map((f) => (
              <Toggle key={f} checked={cfg.formats.includes(f)} label={f.toUpperCase()} onChange={(x) => set('formats', x ? [...new Set([...cfg.formats, f, ...(f === 'jpg' ? ['jpeg'] : [])])] : cfg.formats.filter((y) => y !== f && !(f === 'jpg' && y === 'jpeg')))} />
            ))}</div>
          </Field>
        </div>
        <Field label="Extra reading rules (added to the prompt for every client)" hint={`Prompt ${v.promptVersion}, schema ${v.schemaVersion}. Write general rules only; never a client's own menu.`}>
          <textarea className="w-full rounded-lg border bg-transparent p-2 min-h-20" style={st} value={cfg.rules} onChange={(e) => set('rules', e.target.value)} maxLength={4000} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Btn primary onClick={save} disabled={busy} data-testid="cfg-save"><Save className="w-4 h-4" /> Save</Btn>
          <span className={small} style={{ color: 'var(--text2)' }} data-testid="month-spend">This month: {usd(v.monthSpentUsd)} of {usd(cfg.monthlyBudgetUsd)} · model {v.model}{v.keySet ? '' : ' · no key yet'}</span>
        </div>
      </div>

      <div className="ayn-card p-4 space-y-3" data-testid="ai-pricing">
        <b style={{ color: 'var(--text)' }}>Prices (USD per million tokens)</b>
        <p className={small} style={{ color: 'var(--text2)' }}>Used to estimate each call's cost and to hold budget before a call. Update when Anthropic changes prices. The billed amount can be entered per upload later.</p>
        <div className="overflow-x-auto"><table className="w-full text-[length:calc(13px*var(--fz))]">
          <thead><tr style={{ color: 'var(--text3)' }}><th className="text-start p-1">Model</th><th className="text-start p-1">Input</th><th className="text-start p-1">Output</th><th className="text-start p-1">Cache read</th><th className="text-start p-1">Cache write</th></tr></thead>
          <tbody>{Object.entries(prices).map(([m, p]) => (
            <tr key={m}><td className="p-1"><code>{m}</code></td>
              {['in', 'out', 'cacheRead', 'cacheWrite'].map((k) => (
                <td key={k} className="p-1"><input className="h-8 px-2 rounded border bg-transparent w-24" style={st} type="number" min="0" step="0.01" value={p[k]}
                  onChange={(e) => setPrices((all) => ({ ...all, [m]: { ...all[m], [k]: Number(e.target.value) } }))} /></td>
              ))}</tr>
          ))}</tbody>
        </table></div>
        <Btn onClick={savePrices} disabled={busy}><Save className="w-4 h-4" /> Save prices</Btn>
      </div>
    </div>
  )
}

/* ==================================================================== dashboard */

export function AiMenuDashboard() {
  const toast = useToast()
  const [stats, setStats] = useState(null)
  const [rows, setRows] = useState([])
  const [f, setF] = useState({ from: '', to: '', status: '', importType: '', model: '', failedOnly: false, clientId: '' })
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    setBusy(true)
    try {
      const [s, u] = await Promise.all([aiMenu.stats({ from: f.from, to: f.to }), aiMenu.uploads({ ...f, failedOnly: f.failedOnly || undefined })])
      setStats(s); setRows(u.rows.map((r) => ({ ...r, ...r.upload, branch: r.branch ?? '—', tokens: (r.upload.inputTokens ?? 0) + (r.upload.outputTokens ?? 0) })))
    } catch (e) { toast.error('Could not load', e.message) } finally { setBusy(false) }
  }, [f, toast])
  useEffect(() => { load() }, [load])
  const clients = useMemo(() => [...new Map(rows.map((r) => [r.clientId, r.client])).entries()].map(([value, label]) => ({ value, label })), [rows])
  const models = useMemo(() => [...new Set(rows.map((r) => r.model).filter(Boolean))], [rows])
  return (
    <div className="space-y-4" data-testid="ai-menu-dashboard">
      <PageHeader title="AI Menu Import" description="Every menu file read by AI, across clients: what it cost, how well it read, and what people corrected."
        actions={<Btn onClick={load} disabled={busy}><RefreshCw className="w-4 h-4" /> Refresh</Btn>} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="From"><input type="date" className={inp} style={st} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
        <Field label="To"><input type="date" className={inp} style={st} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
      </div>
      {stats && (
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-6" data-testid="ai-stats">
          <StatCard label="Clients on" value={num(stats.clientsEnabled)} sub={`${num(stats.clientsDisabled)} off`} tone="ok" onClick={() => {}} />
          <StatCard label="Files read" value={num(stats.files)} onClick={() => {}} />
          <StatCard label="Imports saved" value={num(stats.successfulImports)} tone="ok" onClick={() => {}} />
          <StatCard label="Failed files" value={num(stats.failedFiles)} tone={stats.failedFiles ? 'bad' : 'neutral'} onClick={() => setF({ ...f, failedOnly: true })} />
          <StatCard label="Waiting for review" value={num(stats.pendingReviews)} tone={stats.pendingReviews ? 'warn' : 'neutral'} onClick={() => {}} />
          <StatCard label="Items found" value={num(stats.itemsExtracted)} onClick={() => {}} />
          <StatCard label="Corrected by people" value={num(stats.manuallyCorrected)} sub="items people changed" onClick={() => {}} />
          <StatCard label="Claude cost" value={usd(stats.costUsd)} sub={`month ${usd(stats.monthSpentUsd)} / ${usd(stats.monthBudgetUsd)}`} tone={stats.monthSpentUsd >= stats.monthBudgetUsd ? 'bad' : 'info'} onClick={() => {}} />
          <StatCard label="Accuracy" value={pct(stats.accuracy)} sub={stats.accuracy == null ? 'no saved imports yet' : `items saved unchanged, of ${num(stats.accuracyBasis)}`} onClick={() => {}} />
          <StatCard label="Model's own confidence" value={pct(stats.modelConfidence)} sub="what the model reported" onClick={() => {}} />
          <StatCard label="Tokens" value={num(stats.inputTokens + stats.outputTokens)} sub={`${num(stats.inputTokens)} in · ${num(stats.outputTokens)} out`} onClick={() => {}} />
        </div>
      )}
      {stats?.unreachable?.length > 0 && <Note tone="warn" title="Some clients could not be read">{stats.unreachable.map((u) => u.client).join(', ')}</Note>}

      <Panel title="Uploads" subtitle="Click a row to inspect it.">
        <div className="flex flex-wrap items-end gap-2 mb-3" data-testid="ai-filters">
          <div className="w-56"><SearchSelect value={f.clientId} onChange={(x) => setF({ ...f, clientId: x ?? '' })} options={clients} placeholder="All clients" /></div>
          <div className="w-40"><SearchSelect value={f.status} onChange={(x) => setF({ ...f, status: x ?? '' })} placeholder="Any status"
            options={['queued', 'processing', 'ready', 'failed', 'blocked'].map((s) => ({ value: s, label: s }))} /></div>
          <Segmented value={f.importType} onChange={(x) => setF({ ...f, importType: x })} options={[['', 'All'], ['product', 'Products'], ['service', 'Services']]} />
          <div className="w-52"><SearchSelect value={f.model} onChange={(x) => setF({ ...f, model: x ?? '' })} placeholder="Any model" options={models.map((m) => ({ value: m, label: m }))} /></div>
          <Toggle checked={f.failedOnly} onChange={(x) => setF({ ...f, failedOnly: x })} label="Failed only" testid="failed-only" />
        </div>
        <DataTable rows={rows} onRowClick={(r) => setOpen(r)} initialSort={{ key: 'uploadedAtUtc', dir: 'desc' }} empty="No uploads yet."
          searchKeys={['client', 'fileName', 'uploadedBy', 'uploadId']}
          columns={[
            { key: 'client', label: 'Client' }, { key: 'branch', label: 'Branch', dim: true }, { key: 'uploadId', label: 'Upload', dim: true },
            { key: 'fileName', label: 'File' }, { key: 'fileType', label: 'Format', dim: true, render: (r) => (r.fileType ?? '').replace('application/', '').replace('image/', '') },
            { key: 'pages', label: 'Pages', align: 'right' }, { key: 'importType', label: 'Type', dim: true }, { key: 'method', label: 'Method', dim: true },
            { key: 'status', label: 'Status', render: (r) => <Pill s={r.status} /> },
            { key: 'categories', label: 'Categories', align: 'right' }, { key: 'items', label: 'Items', align: 'right' }, { key: 'failed', label: 'Failed', align: 'right' },
            { key: 'confidence', label: 'Confidence', align: 'right', render: (r) => pct(r.confidence) }, { key: 'model', label: 'Model', dim: true },
            { key: 'tokens', label: 'Tokens', align: 'right', render: (r) => num(r.tokens) },
            { key: 'estimatedCostUsd', label: 'Cost', align: 'right', render: (r) => usd(r.actualCostUsd ?? r.estimatedCostUsd) },
            { key: 'uploadedBy', label: 'By', dim: true }, { key: 'uploadedAtUtc', label: 'When', dim: true, render: (r) => when(r.uploadedAtUtc) },
          ]} />
      </Panel>
      {open && <UploadDetail clientId={open.clientId} uploadId={open.uploadId} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}

function UploadDetail({ clientId, uploadId, onClose, onChanged }) {
  const toast = useToast()
  const [d, setD] = useState(null)
  const [src, setSrc] = useState(null)
  const [cost, setCost] = useState('')
  const [rerun, setRerun] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let url
    aiMenu.detail(clientId, uploadId).then((r) => { setD(r); setCost(r.upload.actualCostUsd ?? '') }).catch((e) => toast.error('Could not load', e.message))
    fileUrl(aiMenu.filePath(clientId, uploadId)).then((u) => { url = u; setSrc(u) }).catch(() => setSrc(''))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [clientId, uploadId, toast])
  if (!d) return null
  const u = d.upload
  const items = d.extraction?.items ?? []
  const cats = Object.fromEntries((d.extraction?.categories ?? []).map((c) => [c.key, `${c.nameEn} / ${c.nameAr}`]))
  const changed = new Map()
  for (const c of d.corrections ?? []) changed.set(c.itemKey, [...(changed.get(c.itemKey) ?? []), c])
  const doRerun = async () => {
    setBusy(true)
    try { setRerun(await aiMenu.rerun(clientId, uploadId)); toast.success('Read again with today\'s prompt') } catch (e) { toast.error('Could not read again', e.message) } finally { setBusy(false) }
  }
  const saveCost = async () => {
    try { await aiMenu.actualCost(clientId, uploadId, cost === '' ? null : Number(cost)); toast.success('Billed cost saved'); onChanged() } catch (e) { toast.error('Not saved', e.message) }
  }
  return (
    <Drawer open onClose={onClose} title={`${d.client} · ${u.fileName}`} subtitle={`Upload ${u.uploadId} · ${u.method} · ${u.importType}`}
      actions={<><Btn onClick={doRerun} disabled={busy}><RefreshCw className="w-4 h-4" /> Read again (evaluation)</Btn><Btn onClick={onClose}>Close</Btn></>}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_1fr]" data-testid="upload-detail">
        <div className="space-y-3">
          <div className="ayn-card p-2 min-h-40 grid place-items-center" data-testid="upload-file">
            {src === null ? <span className={small}>Loading the file…</span>
              : src === '' ? <span className={small}>The file is no longer stored.</span>
              : u.fileType === 'application/pdf' ? <iframe title="menu" src={src} className="w-full h-[28rem] rounded" />
              : <img src={src} alt={u.fileName} className="max-h-[28rem] rounded" />}
          </div>
          <div className="ayn-card p-3 grid grid-cols-2 gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            <span>Status</span><span><Pill s={u.status} /> {u.attempts > 1 ? `(${u.attempts} tries)` : ''}</span>
            <span>Model</span><span>{u.model ?? '—'} · prompt {u.promptVersion ?? '—'}</span>
            <span>Tokens</span><span>{num(u.inputTokens)} in · {num(u.outputTokens)} out · {num(u.cacheReadTokens)} cache read</span>
            <span>Estimated cost</span><span>{usd(u.estimatedCostUsd)}</span>
            <span>Duration</span><span>{u.durationMs ? `${(u.durationMs / 1000).toFixed(1)} s` : '—'}</span>
            <span>Pages</span><span>{u.pages}</span>
            <span>Found</span><span>{u.categories} categories · {u.items} items · {u.variants} options · {u.failed} not read</span>
            <span>Confidence</span><span>{pct(u.confidence)}</span>
            <span>Uploaded</span><span>{u.uploadedBy} · {when(u.uploadedAtUtc)}</span>
            <span>Approved</span><span>{u.approvedBy ? `${u.approvedBy} · ${when(u.approvedAtUtc)}` : '—'}</span>
            <span>Request id</span><span><code>{u.requestId ?? '—'}</code></span>
          </div>
          {u.error && <Note tone="bad" title="Error">{u.error}</Note>}
          {u.validationErrors && <Note tone="warn" title="Checks">{u.validationErrors}</Note>}
          <div className="ayn-card p-3 space-y-2">
            <Field label="Billed cost (USD), when known" hint="From the Anthropic invoice; replaces the estimate in totals.">
              <div className="flex gap-2"><input className={inp} style={st} type="number" min="0" step="0.0001" value={cost} onChange={(e) => setCost(e.target.value)} /><Btn onClick={saveCost}>Save</Btn></div>
            </Field>
          </div>
          {d.calls?.length > 0 && (
            <div className="ayn-card p-3"><b className={small}>Calls to Claude</b>
              {d.calls.map((c, i) => <p key={i} className={small} style={{ color: 'var(--text2)' }}>{when(c.atUtc)} · {c.status} · {num(c.inputTokens)}/{num(c.outputTokens)} · {usd(c.actualUsd ?? c.estimatedUsd)} · {c.durationMs} ms</p>)}
            </div>
          )}
        </div>
        <div className="space-y-3 min-w-0">
          {d.extraction?.notes && <Note title="Reader notes">{d.extraction.notes}</Note>}
          <div className="ayn-card overflow-x-auto" data-testid="extracted-items">
            <table className="w-full text-[length:calc(12.5px*var(--fz))]">
              <thead><tr style={{ color: 'var(--text3)' }}>{['Status', 'Name EN', 'Name AR', 'Category', 'Price / options', 'Confidence', 'As printed', 'Changed by people'].map((h) => <th key={h} className="text-start p-2">{h}</th>)}</tr></thead>
              <tbody>{items.map((it) => (
                <tr key={it.key} className="border-t" style={{ borderColor: 'var(--border)' }}>
                  <td className="p-2"><Pill s={it.status} /></td>
                  <td className="p-2">{it.nameEn}{it.translated?.includes('nameEn') && ' ✎'}</td>
                  <td className="p-2" dir="rtl">{it.nameAr}{it.translated?.includes('nameAr') && ' ✎'}</td>
                  <td className="p-2">{it.categoryKey ? cats[it.categoryKey] : '—'}</td>
                  <td className="p-2">{it.variants?.length ? it.variants.map((v) => `${v.labelEn || v.labelAr} ${v.price ?? '?'}`).join(' · ') : it.price ?? '—'}</td>
                  <td className="p-2">{pct(it.confidence?.overall)}{it.uncertain?.length ? ` · unsure: ${it.uncertain.join(', ')}` : ''}</td>
                  <td className="p-2"><code>{it.originalText}</code></td>
                  <td className="p-2">{(changed.get(it.key) ?? []).map((c, i) => <span key={i} className="block">{c.field}: {c.original ?? '—'} → {c.final ?? '—'}</span>)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {rerun && <Note title={`Read again: prompt ${rerun.promptVersion}, ${usd(rerun.costUsd)}`}>{rerun.document.items.length} items now (was {items.length}). Nothing was saved to the client's items.</Note>}
        </div>
      </div>
    </Drawer>
  )
}

/* ==================================================================== client tab */

const keyOf = () => Math.random().toString(36).slice(2, 10)

export function ClientMenuImport({ clientId, clientName }) {
  const toast = useToast()
  const [c, setC] = useState(null)
  const [own, setOwn] = useState(null)
  const [branch, setBranch] = useState('')
  const [kind, setKind] = useState('product')
  const [batch, setBatch] = useState(null)
  const [doc, setDoc] = useState(null)
  const [dupes, setDupes] = useState([])
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)
  const load = useCallback(() => aiMenu.client(clientId).then((r) => { setC(r); setOwn(r.own); if (!branch && r.branches.length) setBranch(r.branches[0].id) }).catch((e) => toast.error('Could not load', e.message)), [clientId, toast, branch])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!batch || batch.status !== 'processing') return
    const t = setTimeout(() => aiMenu.batch(clientId, batch.batchId).then((b) => { setBatch(b); if (b.status !== 'processing') { setDoc(b.draft ?? b.document); load() } }).catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [batch, clientId, load])

  if (!c || !own) return null
  const e = c.effective
  const saveOwn = async () => {
    setBusy(true)
    try { await aiMenu.saveClient(clientId, { enabled: own.enabled, maxUploads: own.maxUploads === '' ? null : own.maxUploads, monthlyBudgetUsd: own.monthlyBudgetUsd === '' ? null : own.monthlyBudgetUsd, budgetOverride: !!own.budgetOverride }); toast.success('Saved'); load() }
    catch (er) { toast.error('Not saved', er.message) } finally { setBusy(false) }
  }
  const toBase64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f) })
  const uploadFiles = async (files) => {
    setBusy(true)
    try {
      const pdf = files.some((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))
      const body = { branchId: branch, importType: kind, method: pdf ? 'pdf' : 'image', files: await Promise.all(files.map(async (f) => ({ name: f.name, mediaType: f.type, dataBase64: await toBase64(f) }))) }
      const b = await aiMenu.upload(clientId, body); setBatch(b); setDoc(null); setDupes([]); toast.success('Uploaded; reading now')
    } catch (er) { toast.error('Upload refused', er.message) } finally { setBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }
  const manual = async () => {
    setBusy(true)
    try {
      const b = await aiMenu.rows(clientId, { branchId: branch, importType: kind, method: 'manual', document: { categories: [], items: [{ kind, nameEn: '', nameAr: '', price: null, variants: [] }] } })
      setBatch(b); setDoc(b.document); setDupes([])
    } catch (er) { toast.error('Could not start', er.message) } finally { setBusy(false) }
  }
  const openBatch = async (id) => { const b = await aiMenu.batch(clientId, id); setBatch(b); setDoc(b.status === 'review' ? b.draft ?? b.document : null); setDupes([]) }
  const confirm = async () => {
    setBusy(true)
    try {
      const r = await aiMenu.confirm(clientId, batch.batchId, { requestId: `ayn-${batch.batchId}-${keyOf()}`, requiresPreparation: kind === 'product', document: doc })
      toast.success(`Saved: ${r.created} added, ${r.updated} updated`); setBatch(null); setDoc(null); load()
    } catch (er) {
      if (er.body?.code === 'duplicates') { setDupes(er.body.duplicates); toast.error('Some items already exist', 'Choose skip, update or add as new for each.') }
      else toast.error('Not saved', er.message)
    } finally { setBusy(false) }
  }
  const patch = (key, p) => setDoc((d) => ({ ...d, items: d.items.map((i) => (i.key === key ? { ...i, ...p } : i)) }))
  const branches = c.branches.map((b) => ({ value: b.id, label: b.nameEn }))

  return (
    <div className="space-y-4" data-testid="client-menu-import">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ayn-card p-4 space-y-3">
          <b style={{ color: 'var(--text)' }}>Settings for {clientName}</b>
          <Field label="AI menu reading">
            <Segmented value={own.enabled == null ? 'default' : own.enabled ? 'on' : 'off'} onChange={(x) => setOwn({ ...own, enabled: x === 'default' ? null : x === 'on' })}
              options={[['default', 'Platform default'], ['on', 'On'], ['off', 'Off']]} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Files allowed" hint="Empty = platform default"><input className={inp} style={st} type="number" min="0" value={own.maxUploads ?? ''} onChange={(x) => setOwn({ ...own, maxUploads: x.target.value === '' ? '' : Number(x.target.value) })} data-testid="client-max" /></Field>
            <Field label="Monthly budget (USD)" hint="Empty = platform default"><input className={inp} style={st} type="number" min="0" step="0.5" value={own.monthlyBudgetUsd ?? ''} onChange={(x) => setOwn({ ...own, monthlyBudgetUsd: x.target.value === '' ? '' : Number(x.target.value) })} /></Field>
          </div>
          <Toggle checked={own.budgetOverride} onChange={(x) => setOwn({ ...own, budgetOverride: x })} label="Allow this client past its budget (override)" />
          <Btn primary onClick={saveOwn} disabled={busy} data-testid="client-save"><Save className="w-4 h-4" /> Save</Btn>
        </div>
        <div className="ayn-card p-4 space-y-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text2)' }} data-testid="client-allowance">
          <b style={{ color: 'var(--text)' }}>Now</b>
          <p>AI reading: <b style={{ color: e.enabled ? 'var(--success)' : 'var(--danger)' }}>{e.enabled ? 'on' : `off (${e.reason})`}</b></p>
          <p>Files: <b>{e.used} / {e.maxUploads}</b> used · {e.remaining} left</p>
          <p>This month: <b>{usd(e.spentUsd)}</b> of {usd(e.budgetUsd)}{e.budgetBlocked ? ' · budget used up' : e.warn ? ' · past the warning line' : ''}</p>
        </div>
      </div>

      <div className="ayn-card p-4 space-y-3">
        <b style={{ color: 'var(--text)' }}>Import on the client's behalf</b>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-56"><Field label="Branch"><SearchSelect value={branch} onChange={(x) => setBranch(x ?? '')} options={branches} clearable={false} /></Field></div>
          <Field label="Type"><Segmented value={kind} onChange={setKind} options={[['product', 'Products'], ['service', 'Services']]} /></Field>
          <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" data-testid="ayn-file" onChange={(x) => { const fs = Array.from(x.target.files ?? []); if (fs.length) uploadFiles(fs) }} />
          <Btn onClick={() => fileRef.current?.click()} disabled={busy || !e.enabled || e.remaining === 0}><Upload className="w-4 h-4" /> Upload photos / PDF</Btn>
          <Btn onClick={manual} disabled={busy} data-testid="ayn-manual"><Plus className="w-4 h-4" /> Add items by hand</Btn>
        </div>
        {batch && batch.status === 'processing' && (
          <div className="space-y-1" data-testid="ayn-processing">{batch.uploads.map((u) => <p key={u.uploadId} className={small}><FileText className="inline w-3.5 h-3.5" /> {u.fileName}: <Pill s={u.status} /> {u.stage}</p>)}</div>
        )}
        {batch && ['failed', 'blocked'].includes(batch.status) && (
          <Note tone="bad" title="Not read">{batch.uploads.map((u) => u.error).filter(Boolean).join(' ')} <button className="underline" onClick={() => aiMenu.retry(clientId, batch.batchId).then(setBatch)}>Try again</button></Note>
        )}
        {doc && <AynReview doc={doc} setDoc={setDoc} patch={patch} dupes={dupes} kind={kind} busy={busy} onConfirm={confirm} onCancel={() => { setDoc(null); setBatch(null) }} />}
      </div>

      <div className="ayn-card p-4 space-y-2">
        <b style={{ color: 'var(--text)' }}>Imports</b>
        <DataTable rows={c.history} empty="No imports yet." onRowClick={(r) => r.status !== 'imported' && r.status !== 'cancelled' && openBatch(r.batchId)}
          columns={[{ key: 'batchId', label: 'Import' }, { key: 'method', label: 'Method' }, { key: 'importType', label: 'Type', dim: true },
            { key: 'status', label: 'Status', render: (r) => <Pill s={r.status} /> }, { key: 'createdBy', label: 'By', dim: true },
            { key: 'createdAtUtc', label: 'When', dim: true, render: (r) => when(r.createdAtUtc) },
            { key: 'result', label: 'Result', render: (r) => (r.result ? `${r.result.created} added · ${r.result.updated} updated` : '—') }]} />
      </div>

      <DeleteMenu clientId={clientId} clientName={clientName} branches={c.branches} onDone={load} />
    </div>
  )
}

function AynReview({ doc, setDoc, patch, dupes, kind, busy, onConfirm, onCancel }) {
  const cat = Object.fromEntries(doc.categories.map((c) => [c.key, c.nameEn || c.nameAr]))
  const dupeOf = Object.fromEntries(dupes.map((d) => [d.key, d]))
  const varText = (it) => it.variants.map((v) => `${v.labelEn || v.labelAr}=${v.price ?? ''}`).join(', ')
  const parseVars = (t) => t.split(',').map((s) => s.trim()).filter(Boolean).map((s, i) => { const [l, p] = s.split('='); return { key: `v${i + 1}`, labelEn: (l ?? '').trim(), labelAr: (l ?? '').trim(), price: p && !Number.isNaN(Number(p)) ? Number(p) : null } })
  const bad = doc.items.filter((i) => i.action !== 'skip' && ((!i.nameEn && !i.nameAr) || (i.variants.length === 0 && i.price == null) || i.variants.some((v) => v.price == null)))
  return (
    <div className="space-y-2" data-testid="ayn-review">
      <div className="overflow-x-auto"><table className="w-full text-[length:calc(12.5px*var(--fz))]">
        <thead><tr style={{ color: 'var(--text3)' }}>{['Keep', 'Status', 'Category', 'Name EN', 'Name AR', 'Price', 'Options (Small=14, Large=18)', ''].map((h) => <th key={h} className="text-start p-1">{h}</th>)}</tr></thead>
        <tbody>{doc.items.map((it) => (
          <tr key={it.key} className="border-t align-top" style={{ borderColor: 'var(--border)', opacity: it.action === 'skip' ? 0.5 : 1 }} data-testid="ayn-row">
            <td className="p-1"><input type="checkbox" checked={it.action !== 'skip'} onChange={(x) => patch(it.key, { action: x.target.checked ? 'new' : 'skip' })} /></td>
            <td className="p-1"><Pill s={it.status} /></td>
            <td className="p-1">{it.categoryKey ? cat[it.categoryKey] : '—'}</td>
            <td className="p-1"><input className="h-8 px-2 rounded border bg-transparent w-40" style={st} value={it.nameEn} onChange={(x) => patch(it.key, { nameEn: x.target.value })} data-field="nameEn" /></td>
            <td className="p-1"><input className="h-8 px-2 rounded border bg-transparent w-40" style={st} dir="rtl" value={it.nameAr} onChange={(x) => patch(it.key, { nameAr: x.target.value })} data-field="nameAr" /></td>
            <td className="p-1"><input className="h-8 px-2 rounded border bg-transparent w-20" style={st} type="number" min="0" step="0.01" disabled={it.variants.length > 0} value={it.price ?? ''} onChange={(x) => patch(it.key, { price: x.target.value === '' ? null : Number(x.target.value) })} data-field="price" /></td>
            <td className="p-1"><input className="h-8 px-2 rounded border bg-transparent w-56" style={st} defaultValue={varText(it)} onBlur={(x) => { const v = parseVars(x.target.value); patch(it.key, v.length ? { variants: v, price: null } : { variants: [] }) }} /></td>
            <td className="p-1">{dupeOf[it.key] && (
              <span className="flex flex-wrap items-center gap-1" data-testid="ayn-dupe"><AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} /> exists ({dupeOf[it.key].matchedBy})
                <button className="underline" onClick={() => patch(it.key, { action: 'skip' })}>skip</button>
                <button className="underline" onClick={() => patch(it.key, { action: 'update', matchItemId: dupeOf[it.key].itemId })}>update</button>
                <button className="underline" onClick={() => patch(it.key, { action: 'new', confirmedDuplicate: true })}>add as new</button></span>
            )}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => setDoc((d) => ({ ...d, items: [...d.items, { key: `a${keyOf()}`, kind, nameEn: '', nameAr: '', price: null, variants: [], source: 'manual', action: 'new' }] }))}><Plus className="w-4 h-4" /> Row</Btn>
        <Btn primary onClick={onConfirm} disabled={busy || bad.length > 0} data-testid="ayn-confirm"><CheckCircle2 className="w-4 h-4" /> Save to the client's items</Btn>
        <Btn onClick={onCancel}><X className="w-4 h-4" /> Close</Btn>
        {bad.length > 0 && <span className={small} style={{ color: 'var(--danger)' }}>{bad.length} row(s) need a name and a price.</span>}
      </div>
    </div>
  )
}

function DeleteMenu({ clientId, clientName, branches, onDone }) {
  const toast = useToast()
  const [scope, setScope] = useState('all')
  const [sum, setSum] = useState(null)
  const [reason, setReason] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(null)
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const requestId = useRef(`del-${keyOf()}${keyOf()}`)
  const branchId = scope === 'all' ? undefined : scope
  useEffect(() => { setSum(null); setSent(null); setCode(''); aiMenu.menuSummary(clientId, branchId).then(setSum).catch(() => setSum(null)) }, [clientId, branchId])
  const ask = async () => {
    setBusy(true)
    try { const r = await aiMenu.deleteCode(clientId, branchId); setSent(r); toast.success(r.emailSent ? `Code sent to ${r.sentTo}` : 'Code made, but the email failed', r.emailError ?? '') }
    catch (e) { toast.error('No code', e.message) } finally { setBusy(false) }
  }
  const run = async () => {
    setBusy(true)
    try { const r = await aiMenu.deleteMenu(clientId, { branchId, otp: code, reason, requestId: requestId.current }); setDone(r); toast.success('Menu archived'); onDone() }
    catch (e) { toast.error('Not deleted', e.message) } finally { setBusy(false) }
  }
  return (
    <div className="ayn-card p-4 space-y-3" style={{ borderColor: 'var(--danger)' }} data-testid="delete-menu">
      <div className="flex items-center gap-2"><Trash2 className="w-4 h-4" style={{ color: 'var(--danger)' }} /><b style={{ color: 'var(--text)' }}>Delete {clientName}'s menu</b></div>
      <p className={small} style={{ color: 'var(--text2)' }}>Archives the items and categories (they stop showing on the POS; sales history keeps them). Refused while any kitchen order is open. Needs a code sent to your email.</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-60"><Field label="Scope"><SearchSelect value={scope} onChange={(x) => setScope(x ?? 'all')} clearable={false}
          options={[{ value: 'all', label: 'Whole business (all branches)' }, ...branches.map((b) => ({ value: b.id, label: `Items imported for ${b.nameEn}` }))]} /></Field></div>
        {sum && <span className={small} style={{ color: 'var(--text2)' }} data-testid="delete-summary">{sum.items} items · {sum.categories} categories · {sum.variants} options{sum.openOrders > 0 && <b style={{ color: 'var(--danger)' }}> · {sum.openOrders} open kitchen order(s)</b>}</span>}
      </div>
      {done ? (
        <Note tone="ok" title="Archived">{done.items} items, {done.categories} categories and {done.variants} options archived by {done.by}. Written to the audit log (request {done.requestId}).</Note>
      ) : (
        <>
          <Field label="Why (kept in the audit log)"><input className={inp} style={st} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="delete-reason" /></Field>
          <div className="flex flex-wrap items-end gap-2">
            <Btn onClick={ask} disabled={busy || !sum || sum.openOrders > 0 || reason.trim().length < 5} data-testid="delete-ask"><Mail className="w-4 h-4" /> Email me a code</Btn>
            {sent && <>
              <div className="w-36"><Field label={`Code sent to ${sent.sentTo}`}><input className={inp} style={st} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} data-testid="delete-code" /></Field></div>
              <Btn danger onClick={run} disabled={busy || code.length !== 6} data-testid="delete-run"><KeyRound className="w-4 h-4" /> Delete menu</Btn>
            </>}
          </div>
          {sum?.openOrders > 0 && <Note tone="bad">Finish or cancel the open kitchen orders first.</Note>}
        </>
      )}
    </div>
  )
}
