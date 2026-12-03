import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, FlaskConical, KeyRound, PlugZap, RefreshCw, Send, Server, ShieldAlert, Wifi, Wrench } from 'lucide-react'
import { observability } from '../services'
import { useToast } from '../toast'
import { Confirm, Note, Panel, Pill, Section, Segmented, Tabs, ago, num, when } from '../ayn'

/* What ZATCA phase 2 looks like for one client, and everything Ayn can do for them: business details, each branch's
   connection (one OTP runs certificate → compliance checks → production), a test invoice, every signed document with
   where it stopped and a Send button, and the full log of calls to ZATCA (request and response). */

const STEP_NAMES = ['Business', 'Branch address', 'Certificate (OTP)', 'ZATCA checks', 'Live']
const ENV = { sandbox: 'Developer sandbox', simulation: 'Simulation', production: 'Production' }
const TYPES = { '0100': 'Simplified only', '1100': 'Simplified + standard', '1000': 'Standard only' }
const STATUS = {
  unsigned: ['bad', 'Not signed'], queued: ['info', 'Waiting'], sending: ['info', 'Sending'], retrying: ['warn', 'Will retry'],
  reported: ['ok', 'Reported'], cleared: ['ok', 'Cleared'], warning: ['warn', 'Accepted, warnings'], rejected: ['bad', 'Rejected'], blocked: ['bad', 'Needs setup'],
}
const SIDE = {
  ours: [Wrench, 'Our side', 'fix the data, then Send'], zatca: [Server, "ZATCA's side", 'retried automatically'],
  network: [Wifi, 'Internet', 'retried automatically'], setup: [ShieldAlert, 'Setup', 'reconnect the branch'],
}
const SENDABLE = new Set(['queued', 'retrying', 'unsigned', 'rejected', 'blocked'])
const inp = 'h-8 px-2.5 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))]'
const btn = 'h-8 px-3 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 disabled:opacity-50'
const primary = { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' }
const line = { borderColor: 'var(--border)' }

export function SideTag({ side }) {
  if (!side || !SIDE[side]) return null
  const [Icon, label, hint] = SIDE[side]
  return <Pill tone={side === 'ours' || side === 'setup' ? 'bad' : 'warn'} title={hint}><Icon size={11} className="inline -mt-0.5 me-1" />{label}</Pill>
}

function Steps({ unit, profileSaved }) {
  const s = unit?.steps
  const failed = unit?.failedStep
  const states = [profileSaved, !!unit, !!s?.certificate, !!s?.checks, !!s?.live]
  const fail = [false, false, failed === 'compliance', failed === 'checks', failed === 'production']
  return (
    <div className="flex items-center gap-1" title={states.map((d, i) => `${STEP_NAMES[i]}: ${d ? 'done' : fail[i] ? 'failed' : 'to do'}`).join(' · ')}>
      {STEP_NAMES.map((n, i) => (
        <div key={n} className="flex-1 min-w-[42px]">
          <div className="h-1.5 rounded-full" style={{ background: states[i] ? 'var(--success)' : fail[i] ? 'var(--danger)' : 'var(--bg3)' }} />
          <span className="block truncate text-[length:calc(10px*var(--fz))]" style={{ color: fail[i] ? 'var(--danger)' : 'var(--text3)' }}>{n}</span>
        </div>
      ))}
    </div>
  )
}

/** Pipeline of one document: signed → waiting → sent → ZATCA, with where it stopped. */
function Pipe({ status }) {
  const map = {
    unsigned: ['bad', 'todo', 'todo', 'todo'], queued: ['ok', 'act', 'todo', 'todo'], sending: ['ok', 'ok', 'act', 'todo'], retrying: ['ok', 'ok', 'warn', 'todo'],
    blocked: ['ok', 'ok', 'bad', 'todo'], rejected: ['ok', 'ok', 'ok', 'bad'], warning: ['ok', 'ok', 'ok', 'warn'],
  }[status] ?? ['ok', 'ok', 'ok', 'ok']
  const color = { ok: 'var(--success)', act: 'var(--cyan)', warn: 'var(--warning)', bad: 'var(--danger)', todo: 'var(--bg3)' }
  return (
    <div className="flex items-center" title={['Signed', 'Waiting', 'Sent', 'ZATCA'].map((n, i) => `${n}: ${map[i]}`).join(' · ')}>
      {map.map((s, i) => <span key={i} className="flex items-center">{i > 0 && <span className="h-0.5 w-2.5" style={{ background: s === 'todo' ? 'var(--bg3)' : color[s] }} />}<span className="h-3 w-3 rounded-full" style={{ background: color[s] }} /></span>)}
    </div>
  )
}

export function ZatcaClientPanel({ clientId, clientName }) {
  const toast = useToast()
  const [tab, setTab] = useState('Setup')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try { setData(await observability.zatcaOverview(clientId)); setError('') } catch (e) { setError(e.message) }
  }, [clientId])
  useEffect(() => { load() }, [load])
  const s = data?.summary
  return (
    <div className="space-y-3" data-testid="ayn-zatca-client">
      {error && <Note tone="bad">{error}</Note>}
      {s && (
        <div className="flex flex-wrap items-center gap-2 text-[length:calc(12.5px*var(--fz))]">
          <Pill tone={s.state === 'live' ? 'ok' : s.state === 'attention' ? 'bad' : s.state === 'opted_out' ? 'neutral' : 'warn'}>{s.state.replace('_', ' ')}</Pill>
          <span style={{ color: 'var(--text2)' }}>{s.branchesLive} of {s.branchesTotal} branches live · {num(s.pending)} waiting · {num(s.rejected + s.blocked + s.unsigned)} need attention · {num(s.reported)} accepted</span>
          {s.oldestPendingHours >= 20 && <Pill tone="bad">oldest waiting {s.oldestPendingHours} h (24 h rule)</Pill>}
        </div>
      )}
      <Tabs value={tab} onChange={setTab} items={['Setup', 'Documents', 'Log']} />
      {tab === 'Setup' && data && <SetupTab clientId={clientId} clientName={clientName} data={data} reload={load} toast={toast} />}
      {tab === 'Documents' && data && <DocumentsTab clientId={clientId} data={data} toast={toast} onChanged={load} />}
      {tab === 'Log' && data && <LogTab clientId={clientId} data={data} />}
    </div>
  )
}

/* ------------------------------------------------------------------ setup */

function SetupTab({ clientId, data, reload, toast }) {
  const [profile, setProfile] = useState(data.profile)
  const [saving, setSaving] = useState(false)
  const [optOut, setOptOut] = useState(false)
  useEffect(() => setProfile(data.profile), [data.profile])
  const set = (k) => (e) => setProfile((p) => ({ ...p, [k]: e.target.value }))
  const saveProfile = async () => {
    setSaving(true)
    try { await observability.zatcaSaveProfile(clientId, profile); toast.success('Business details saved'); await reload() }
    catch (e) { toast.error('Not saved', e.message) } finally { setSaving(false) }
  }
  if (data.optedOut) return (
    <Note tone="info" title="The client marked itself as not registered with ZATCA">
      Receipts keep the simple QR and nothing is sent to ZATCA.{' '}
      <button className="underline" onClick={async () => { await observability.zatcaSaveProfile(clientId, null, false); reload() }}>Set ZATCA up for them</button>
    </Note>
  )
  return (
    <div className="space-y-3">
      <Panel title="1 · Business details" subtitle={data.profileSaved ? 'Saved' : 'Not saved yet'} right={<button className="text-[length:calc(11.5px*var(--fz))] underline" style={{ color: 'var(--text3)' }} onClick={() => setOptOut(true)}>Not registered with ZATCA</button>}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[['sellerNameAr', 'Name (Arabic)'], ['sellerNameEn', 'Name (English)'], ['vatNumber', 'VAT number (15 digits, 3…3)'], ['crNumber', 'CR (10 digits)'], ['industry', 'Activity']].map(([k, label]) => (
            <label key={k} className="space-y-1"><span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
              <input value={profile[k] ?? ''} onChange={set(k)} className={`${inp} w-full`} style={line} dir={k === 'sellerNameAr' ? 'rtl' : 'ltr'} data-testid={`ayn-zatca-${k}`} /></label>
          ))}
        </div>
        <div className="mt-2 flex justify-end"><button className={btn} style={primary} disabled={saving} onClick={saveProfile} data-testid="ayn-zatca-profile-save">Save business details</button></div>
      </Panel>
      {data.branches.map((b) => <BranchRow key={b.branchId} clientId={clientId} branch={b} data={data} reload={reload} toast={toast} />)}
      <Confirm open={optOut} title="Mark as not registered with ZATCA?" body="The client's dashboard stops asking them to set ZATCA up; receipts keep the simple QR." confirmLabel="Mark as not registered"
        onCancel={() => setOptOut(false)} onConfirm={async () => { await observability.zatcaSaveProfile(clientId, null, true); setOptOut(false); reload() }} />
    </div>
  )
}

function BranchRow({ clientId, branch: b, data, reload, toast }) {
  const u = b.unit
  const [edit, setEdit] = useState(!u)
  const [d, setD] = useState(u?.details ?? b.suggested ?? {})
  const [env, setEnv] = useState(u?.environment ?? 'simulation')
  const [types, setTypes] = useState(u?.invoiceTypes ?? '1100')
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState('')
  const [steps, setSteps] = useState(null)
  const [reset, setReset] = useState(false)
  const live = u?.step === 'live'
  const save = async () => {
    setBusy('save')
    try { await observability.zatcaSaveUnit(clientId, b.branchId, { environment: env, invoiceTypes: types, details: d }); setEdit(false); toast.success('Branch saved'); await reload() }
    catch (e) { toast.error('Not saved', e.message) } finally { setBusy('') }
  }
  const connect = async (withOtp) => {
    setBusy('connect'); setSteps(null)
    try { const r = await observability.zatcaConnect(clientId, b.branchId, withOtp ? otp : null); setSteps({ kind: 'connect', ...r }); if (r.ok) toast.success('Branch is live with ZATCA'); await reload() }
    catch (e) { toast.error('Could not connect', e.message) } finally { setBusy('') }
  }
  const test = async () => {
    setBusy('test'); setSteps(null)
    try { setSteps({ kind: 'test', ...(await observability.zatcaTest(clientId, b.branchId)) }) } catch (e) { toast.error('Test failed', e.message) } finally { setBusy('') }
  }
  const c = b.counts ?? {}
  return (
    <Panel title={b.nameEn || b.code || `Branch ${b.branchId}`} subtitle={u ? `${ENV[u.environment]} · ${TYPES[u.invoiceTypes]} · ICV ${u.icv}${u.certExpiresAtUtc ? ` · certificate until ${when(u.certExpiresAtUtc)}` : ''}` : 'Not set up'}
      right={<Pill tone={live ? 'ok' : u?.failedStep ? 'bad' : u ? 'warn' : 'neutral'}>{live ? 'Live' : u?.failedStep ? 'Stopped' : u ? 'In progress' : 'Not connected'}</Pill>}>
      <div className="space-y-3" data-testid={`ayn-zatca-branch-${b.branchId}`}>
        <Steps unit={u} profileSaved={data.profileSaved} />
        {u?.lastErrorEn && <Note tone={u.failedStep ? 'bad' : 'warn'} title={u.failedStep ? `Stopped at ${u.failedStep === 'compliance' ? 'the certificate (OTP)' : u.failedStep === 'checks' ? "ZATCA's checks" : 'the production certificate'}` : undefined}>{u.lastErrorEn}</Note>}
        {live && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{num((c.reported ?? 0) + (c.cleared ?? 0) + (c.warning ?? 0))} accepted · {num((c.queued ?? 0) + (c.retrying ?? 0))} waiting · {num((c.rejected ?? 0) + (c.blocked ?? 0) + (c.unsigned ?? 0))} need attention{b.lastAnsweredAtUtc ? ` · last answer ${ago(b.lastAnsweredAtUtc)}` : ''}</p>}
        {edit && (
          <Section title="Branch address and device">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[['buildingNumber', 'Building no. (4)'], ['street', 'Street'], ['district', 'District'], ['city', 'City'], ['postalCode', 'Postal code (5)'], ['additionalNumber', 'Additional no.'], ['deviceName', 'Device name'], ['branchName', 'Branch name on certificate']].map(([k, label]) => (
                <label key={k} className="space-y-1"><span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
                  <input value={d[k] ?? ''} onChange={(e) => setD((x) => ({ ...x, [k]: e.target.value }))} className={`${inp} w-full`} style={line} /></label>
              ))}
              <label className="space-y-1"><span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Environment</span>
                <select value={env} onChange={(e) => setEnv(e.target.value)} className={`${inp} w-full`} style={line}>{Object.entries(ENV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="space-y-1"><span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Invoices</span>
                <select value={types} onChange={(e) => setTypes(e.target.value)} className={`${inp} w-full`} style={line}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <div className="mt-2 flex justify-end gap-2">{u && <button className={btn} style={line} onClick={() => setEdit(false)}>Cancel</button>}<button className={btn} style={primary} disabled={busy === 'save'} onClick={save}>Save branch</button></div>
          </Section>
        )}
        {u && !live && data.profileSaved && !edit && (
          <div className="flex flex-wrap items-center gap-2">
            <KeyRound size={14} style={{ color: 'var(--text3)' }} />
            <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} maxLength={6} placeholder="OTP from Fatoora" className={`${inp} w-36 font-mono`} style={line} data-testid="ayn-zatca-otp" />
            <button className={btn} style={primary} disabled={otp.length < 6 || busy === 'connect'} onClick={() => connect(true)} data-testid="ayn-zatca-connect"><PlugZap size={14} />{busy === 'connect' ? 'Connecting…' : 'Connect (all steps)'}</button>
            {(u.step === 'compliance' || u.step === 'checks') && u.failedStep !== 'compliance' && <button className={btn} style={line} disabled={busy === 'connect'} onClick={() => connect(false)}><RefreshCw size={14} />Continue</button>}
            <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>The client generates the OTP on the Fatoora portal (valid 1 hour).</span>
          </div>
        )}
        {steps && (
          <div className="rounded-lg border p-2.5 space-y-1" style={{ borderColor: steps.ok ? 'var(--success)' : 'var(--danger)' }}>
            {(steps.steps ?? []).map((x, i) => (
              <p key={i} className="flex items-start gap-1.5 text-[length:calc(12px*var(--fz))]">{x.ok ? <CheckCircle2 size={13} style={{ color: 'var(--success)' }} className="mt-0.5 shrink-0" /> : <AlertTriangle size={13} style={{ color: 'var(--danger)' }} className="mt-0.5 shrink-0" />}<span>{x.messageEn}</span></p>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 border-t pt-2" style={line}>
          {u && !edit && <button className={btn} style={line} onClick={() => setEdit(true)}>Edit details</button>}
          {u?.hasCompliance && <button className={btn} style={line} disabled={busy === 'test'} onClick={test} data-testid="ayn-zatca-test"><FlaskConical size={14} />{busy === 'test' ? 'Testing…' : 'Send a test invoice'}</button>}
          {u && u.step !== 'details' && <button className={`${btn} ms-auto`} style={{ ...line, color: 'var(--danger)' }} onClick={() => setReset(true)}>Disconnect</button>}
        </div>
      </div>
      <Confirm open={reset} danger title="Disconnect this branch?" body="Its key and certificates are removed; new sales get the simple QR until it is connected again with a new OTP." confirmLabel="Disconnect"
        onCancel={() => setReset(false)} onConfirm={async () => { await observability.zatcaReset(clientId, b.branchId); setReset(false); reload() }} />
    </Panel>
  )
}

/* ------------------------------------------------------------------ documents */

function DocumentsTab({ clientId, data, toast, onChanged }) {
  const [group, setGroup] = useState('')
  const [branch, setBranch] = useState('')
  const [page, setPage] = useState(1)
  const [docs, setDocs] = useState(null)
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState('')
  const load = useCallback(async () => setDocs(await observability.zatcaDocuments(clientId, { status: group, branchId: branch, page })), [clientId, group, branch, page])
  useEffect(() => { load() }, [load])
  const send = async (doc) => {
    setBusy(doc.docId)
    try { const r = await observability.zatcaSend(clientId, doc.docId); (r.status === 'reported' || r.status === 'cleared' ? toast.success : toast.error)(`${doc.docType === 'invoice' ? 'Invoice' : 'Credit note'} ${doc.docNo}: ${STATUS[r.status]?.[1] ?? r.status}`, r.messageEn ?? ''); await load(); onChanged() }
    catch (e) { toast.error('Not sent', e.message) } finally { setBusy('') }
  }
  const sendAll = async () => {
    setBusy('all')
    try { const r = await observability.zatcaSendAll(clientId, branch); toast.success(`${r.sent} sent`); await load(); onChanged() } catch (e) { toast.error('Not sent', e.message) } finally { setBusy('') }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={group} onChange={(v) => { setGroup(v); setPage(1) }} options={[['', 'All'], ['attention', 'Need attention'], ['waiting', 'Waiting'], ['done', 'Done']]} />
        <select value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1) }} className={inp} style={line}>
          <option value="">All branches</option>{data.branches.map((b) => <option key={b.branchId} value={b.branchId}>{b.nameEn || b.code}</option>)}
        </select>
        <button className={`${btn} ms-auto`} style={line} onClick={load}><RefreshCw size={14} />Refresh</button>
        <button className={btn} style={primary} disabled={busy === 'all'} onClick={sendAll} data-testid="ayn-zatca-send-all"><Send size={14} />Send all waiting</button>
      </div>
      <div className="ayn-card divide-y" style={line}>
        {(docs?.items ?? []).length === 0 && <p className="p-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>No documents.</p>}
        {(docs?.items ?? []).map((x) => (
          <div key={x.docId} className="grid gap-2 p-2.5 lg:grid-cols-[10rem_5rem_7rem_minmax(0,1fr)_5.5rem] lg:items-center cursor-pointer" style={line} onClick={() => setOpen(x.docId)} data-testid="ayn-zatca-doc" data-status={x.status}>
            <div><p className="font-medium" style={{ color: 'var(--text)' }}>{x.docType === 'invoice' ? 'Invoice' : 'Credit note'} {x.docNo}</p><p className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{when(x.issuedAtUtc)} · {x.invoiceKind} · ICV {x.icv ?? '—'}</p></div>
            <Pipe status={x.status} />
            <div><Pill tone={STATUS[x.status]?.[0]}>{STATUS[x.status]?.[1] ?? x.status}</Pill></div>
            <div className="min-w-0 text-[length:calc(12px*var(--fz))]"><SideTag side={x.side} /> <span style={{ color: 'var(--text2)' }}>{x.messageEn}</span>{x.status === 'retrying' && x.nextAttemptAtUtc && <span style={{ color: 'var(--text3)' }}> · next try {ago(x.nextAttemptAtUtc)} (attempt {x.attempts})</span>}</div>
            <div onClick={(e) => e.stopPropagation()}>{SENDABLE.has(x.status) && <button className={btn} style={primary} disabled={busy === x.docId} onClick={() => send(x)} data-testid="ayn-zatca-send"><Send size={13} />Send</button>}</div>
          </div>
        ))}
      </div>
      {docs && docs.total > docs.pageSize && (
        <div className="flex items-center gap-2 text-[length:calc(12px*var(--fz))]"><button className={btn} style={line} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(docs.total / docs.pageSize)}</span><button className={btn} style={line} disabled={page * docs.pageSize >= docs.total} onClick={() => setPage(page + 1)}>Next</button></div>
      )}
      {open && <DocDetail clientId={clientId} docId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function DocDetail({ clientId, docId, onClose }) {
  const [d, setD] = useState(null)
  const [log, setLog] = useState(null)
  useEffect(() => { observability.zatcaDocument(clientId, docId).then(setD).catch(() => {}) }, [clientId, docId])
  const x = d?.document
  return (
    <Panel title={x ? `${x.docType === 'invoice' ? 'Invoice' : 'Credit note'} ${x.docNo}` : 'Loading…'} subtitle={x ? `${x.invoiceKind} · ${ENV[x.environment] ?? ''} · UUID ${x.uuid ?? '—'}` : ''} right={<button className={btn} style={line} onClick={onClose}>Close</button>}>
      {x && (
        <div className="space-y-3 text-[length:calc(12.5px*var(--fz))]" data-testid="ayn-zatca-doc-detail">
          <div className="flex flex-wrap items-center gap-2"><Pipe status={x.status} /><Pill tone={STATUS[x.status]?.[0]}>{STATUS[x.status]?.[1]}</Pill><SideTag side={x.side} /></div>
          <p style={{ color: 'var(--text)' }}>{x.messageEn}</p>
          {(x.errors ?? []).map((e, i) => <p key={i} className="font-mono text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>{e}</p>)}
          {(x.warnings ?? []).map((e, i) => <p key={i} className="font-mono text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>{e}</p>)}
          {d.qrFields && <p style={{ color: 'var(--text2)' }}>QR phase {d.qrFields.phase} · {d.qrFields.seller} · VAT {d.qrFields.vatNumber} · {d.qrFields.timestamp} · total {d.qrFields.total} · VAT {d.qrFields.vat} · signature {d.qrFields.hasSignature ? 'present' : 'missing'}</p>}
          <Section title="Timeline">
            {(d.logs ?? []).map((l) => <button key={l.logId} className="block text-start hover:underline" onClick={() => setLog(l.logId)}><span style={{ color: l.outcome === 'error' ? 'var(--danger)' : l.outcome === 'warning' ? 'var(--warning)' : 'var(--success)' }}>{l.action}{l.httpStatus ? ` · HTTP ${l.httpStatus}` : ''}</span> <span style={{ color: 'var(--text3)' }}>{when(l.atUtc)}</span> — {l.messageEn}</button>)}
          </Section>
          {d.xml && <details><summary className="cursor-pointer" style={{ color: 'var(--text2)' }}>Signed XML</summary><pre className="mt-1 max-h-72 overflow-auto rounded-lg p-2 text-[length:calc(10.5px*var(--fz))]" style={{ background: 'var(--bg2)' }} dir="ltr">{d.xml}</pre></details>}
          {log && <LogDetail clientId={clientId} logId={log} onClose={() => setLog(null)} />}
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------------------------------------------ log */

function LogTab({ clientId, data }) {
  const [outcome, setOutcome] = useState('')
  const [branch, setBranch] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  const load = useCallback(async () => setRows(await observability.zatcaLogs(clientId, { outcome, branchId: branch, page })), [clientId, outcome, branch, page])
  useEffect(() => { load() }, [load])
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={outcome} onChange={(v) => { setOutcome(v); setPage(1) }} options={[['', 'All'], ['error', 'Errors'], ['warning', 'Warnings'], ['ok', 'OK']]} />
        <select value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1) }} className={inp} style={line}>
          <option value="">All branches</option>{data.branches.map((b) => <option key={b.branchId} value={b.branchId}>{b.nameEn || b.code}</option>)}
        </select>
        <button className={`${btn} ms-auto`} style={line} onClick={load}><RefreshCw size={14} />Refresh</button>
      </div>
      <div className="ayn-card divide-y" style={line} data-testid="ayn-zatca-logs">
        {(rows?.items ?? []).map((l) => (
          <button key={l.logId} className="grid w-full gap-1 p-2.5 text-start lg:grid-cols-[9rem_9rem_minmax(0,1fr)_7rem] lg:items-center" style={line} onClick={() => setOpen(l.logId)}>
            <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{when(l.atUtc)}</span>
            <span className="font-medium" style={{ color: 'var(--text)' }}>{l.action}{l.docRef ? <span className="block font-normal" style={{ color: 'var(--text3)' }}>{l.docRef}</span> : null}</span>
            <span className="min-w-0 text-[length:calc(12px*var(--fz))]"><SideTag side={l.side} /> {l.messageEn}<span className="block" style={{ color: 'var(--text3)' }}>{l.actor}</span></span>
            <span className="flex items-center gap-1.5">{l.httpStatus != null && <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>HTTP {l.httpStatus}</span>}<Pill tone={l.outcome === 'ok' ? 'ok' : l.outcome === 'warning' ? 'warn' : 'bad'}>{l.outcome}</Pill></span>
          </button>
        ))}
        {(rows?.items ?? []).length === 0 && <p className="p-3" style={{ color: 'var(--text3)' }}>No calls to ZATCA yet.</p>}
      </div>
      {rows && rows.total > rows.pageSize && (
        <div className="flex items-center gap-2 text-[length:calc(12px*var(--fz))]"><button className={btn} style={line} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className={btn} style={line} disabled={page * rows.pageSize >= rows.total} onClick={() => setPage(page + 1)}>Next</button></div>
      )}
      {open && <LogDetail clientId={clientId} logId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function LogDetail({ clientId, logId, onClose }) {
  const [e, setE] = useState(null)
  useEffect(() => { observability.zatcaLog(clientId, logId).then(setE).catch(() => {}) }, [clientId, logId])
  const pretty = (t) => { try { return JSON.stringify(JSON.parse(t), null, 2) } catch { return t } }
  return (
    <Panel title={e ? `${e.entry.action}${e.entry.docRef ? ` · ${e.entry.docRef}` : ''}` : 'Loading…'} subtitle={e ? `${when(e.entry.atUtc)}${e.entry.httpStatus != null ? ` · HTTP ${e.entry.httpStatus}` : ''}${e.entry.durationMs != null ? ` · ${e.entry.durationMs} ms` : ''} · ${e.entry.actor ?? ''}` : ''} right={<button className={btn} style={line} onClick={onClose}>Close</button>}>
      {e && (
        <div className="space-y-2 text-[length:calc(12px*var(--fz))]" data-testid="ayn-zatca-log-detail">
          <p><SideTag side={e.entry.side} /> {e.entry.messageEn}</p>
          {e.entry.url && <p className="font-mono break-all" style={{ color: 'var(--text3)' }}>{e.entry.method} {e.entry.url}</p>}
          {e.request && <Section title="What we sent"><pre className="max-h-72 overflow-auto rounded-lg p-2 text-[length:calc(10.5px*var(--fz))]" style={{ background: 'var(--bg2)' }} dir="ltr">{pretty(e.request)}</pre></Section>}
          {e.response && <Section title="What ZATCA answered"><pre className="max-h-72 overflow-auto rounded-lg p-2 text-[length:calc(10.5px*var(--fz))]" style={{ background: 'var(--bg2)' }} dir="ltr">{pretty(e.response)}</pre></Section>}
        </div>
      )}
    </Panel>
  )
}
