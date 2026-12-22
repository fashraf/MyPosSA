import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Cloud, DatabaseBackup, Eye, FolderOpen, KeyRound, Pencil, Play, Plus, RotateCcw, Save, Send, ShieldCheck, Trash2, X, XCircle } from 'lucide-react'
import SearchSelect from '../components/SearchSelect'
import { PageHeader } from '../components'
import { observability } from '../services'
import { useToast } from '../toast'
import { Drawer, Note, Pill, ago, stamp } from '../ayn'

const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full text-[length:calc(13px*var(--fz))]'
const inpSt = { borderColor: 'var(--border)', color: 'var(--text)' }
const btn = 'h-9 px-3 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] disabled:opacity-50'
const primary = { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' }
const EMAIL = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/

const EVERY = { 1: 'Every minute', 5: 'Every 5 minutes', 15: 'Every 15 minutes', 30: 'Every 30 minutes', 60: 'Every hour', 120: 'Every 2 hours',
  180: 'Every 3 hours', 360: 'Every 6 hours', 720: 'Every 12 hours', 1440: 'Once a day (midnight)' }

/* Ready-made settings for the stores people use most; all speak the S3 protocol. */
const KINDS = [
  { id: 'gcs', label: 'Google Cloud Storage', kind: 's3', endpoint: 'https://storage.googleapis.com', region: 'auto',
    help: 'Cloud Storage → Settings → Interoperability → Create a key for a service account. Use that Access key and Secret here.' },
  { id: 'aws', label: 'Amazon S3', kind: 's3', endpoint: 'https://s3.me-central-1.amazonaws.com', region: 'me-central-1',
    help: 'IAM user with s3:PutObject, GetObject, DeleteObject and ListBucket on this bucket. Endpoint and region must match the bucket.' },
  { id: 'other', label: 'Other S3-compatible (stc cloud OBS, R2, Wasabi, MinIO)', kind: 's3', endpoint: '', region: 'auto',
    help: 'Use the provider\'s S3 endpoint, an access key and its secret.' },
  { id: 'folder', label: 'Folder (second disk or network share)', kind: 'folder', help: 'A full path on the server, e.g. D:\\Backups or \\\\nas\\nazad. Not off-site: pair it with a cloud destination.' },
]
const kindOf = (t) => t.kind === 'folder' ? 'folder' : (t.endpoint ?? '').includes('googleapis') ? 'gcs' : (t.endpoint ?? '').includes('amazonaws') ? 'aws' : 'other'
const size = (b) => b == null ? '—' : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`
const tone = (s) => s === 'ok' ? 'ok' : s === 'partial' ? 'warn' : s === 'running' ? 'info' : 'bad'
const word = (s) => ({ ok: 'Complete', partial: 'Partial', failed: 'Failed', running: 'Running' }[s] ?? s)

/**
 * Ayn → Administrators → Backups. Every database (the control database and each client's) is copied off the server on
 * a schedule, encrypted with a passphrase only you keep, to one or more places (Google Cloud Storage, S3, a folder).
 * Each place can be tested, a restore can be tried into a throw-away database, and a daily email sums up rows added,
 * new clients, sizes and how the backups went.
 */
export function Backups() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [plan, setPlan] = useState(null)
  const [planErrors, setPlanErrors] = useState({})
  const [target, setTarget] = useState(null)
  const [targetErrors, setTargetErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [run, setRun] = useState(null)
  const [restore, setRestore] = useState({ targetId: null, database: null, result: null, busy: false })
  const [tests, setTests] = useState({})

  const load = useCallback(async () => {
    try {
      const d = await observability.backups()
      setData(d)
      setPlan((p) => p ?? (d.plan ? { ...d.plan, draft: '', passphrase: '', passphrase2: '', clearPassphrase: false } : null))
    } catch (e) { toast.error('Could not load backups', e.message) }
  }, [toast])
  useEffect(() => { load() }, [load])
  /* While a run is going, refresh every 3 seconds. */
  useEffect(() => {
    if (!data?.running && !data?.runs?.some((r) => r.status === 'running')) return undefined
    const h = setInterval(load, 3000)
    return () => clearInterval(h)
  }, [data, load])

  const addRecipients = (text) => {
    const parts = text.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
    if (!parts.length) return
    const bad = parts.find((x) => !EMAIL.test(x))
    setPlan((p) => ({ ...p, recipients: [...new Set([...p.recipients, ...parts.filter((x) => EMAIL.test(x))])], draft: bad ?? '' }))
    setPlanErrors((er) => ({ ...er, recipients: bad ? `"${bad}" is not an email address.` : undefined }))
  }

  const savePlan = async () => {
    if (plan.passphrase && plan.passphrase !== plan.passphrase2) { setPlanErrors({ passphrase: 'The two passphrases are not the same.' }); return }
    setBusy(true); setPlanErrors({})
    try {
      await observability.saveBackupPlan({
        enabled: plan.enabled, everyMinutes: Number(plan.everyMinutes), summaryAtLocal: plan.summaryAtLocal, alertOnFailure: plan.alertOnFailure,
        recipients: [...plan.recipients, ...(plan.draft.trim() ? [plan.draft.trim()] : [])],
        passphrase: plan.passphrase || null, clearPassphrase: plan.clearPassphrase,
      })
      toast.success('Backup schedule saved', plan.passphrase ? 'Keep the passphrase somewhere safe: copies cannot be restored without it.' : '')
      setPlan(null); await load()
    } catch (e) { setPlanErrors({ [e.field ?? 'form']: e.message }) } finally { setBusy(false) }
  }

  const openTarget = (t) => { setTargetErrors({}); setTarget(t ? { ...t, preset: kindOf(t), secret: '' } : { id: null, preset: 'gcs', kind: 's3', name: 'Google Cloud', endpoint: KINDS[0].endpoint, region: 'auto', bucket: '', prefix: 'nazad/production', accessKey: '', secret: '', folderPath: '', keepDays: 30, enabled: true }) }
  const pickPreset = (id) => { const k = KINDS.find((x) => x.id === id); setTarget((t) => ({ ...t, preset: id, kind: k.kind, endpoint: k.endpoint ?? t.endpoint, region: k.region ?? t.region })) }
  const saveTarget = async () => {
    setBusy(true); setTargetErrors({})
    try {
      const { id } = await observability.saveBackupTarget(target.id, {
        name: target.name, kind: target.kind, endpoint: target.endpoint, region: target.region, bucket: target.bucket, prefix: target.prefix,
        accessKey: target.accessKey, secret: target.secret || null, folderPath: target.folderPath, keepDays: Number(target.keepDays), enabled: target.enabled,
      })
      toast.success('Destination saved', 'Testing it now…'); setTarget(null); await load(); testTarget(id ?? target.id)
    } catch (e) { setTargetErrors({ [e.field ?? 'form']: e.message }) } finally { setBusy(false) }
  }
  const testTarget = async (id) => {
    setTests((t) => ({ ...t, [id]: { busy: true } }))
    try { const r = await observability.testBackupTarget(id); setTests((t) => ({ ...t, [id]: r })); (r.ok ? toast.success : toast.error)(r.ok ? 'Destination works' : 'Destination test failed', r.steps.at(-1)) }
    catch (e) { setTests((t) => ({ ...t, [id]: { ok: false, steps: [e.message] } })) }
    load()
  }
  const removeTarget = async (t) => {
    if (!window.confirm(`Remove "${t.name}"? Copies already there stay where they are.`)) return
    setBusy(true); try { await observability.deleteBackupTarget(t.id); toast.success('Destination removed'); setTarget(null); load() } catch (e) { toast.error('Could not remove', e.message) } finally { setBusy(false) }
  }

  const runNow = async () => {
    setBusy(true)
    try { const r = await observability.runBackup(); toast.success('Backup started', `Run ${r.runId}: every database is being copied.`); load() }
    catch (e) { toast.error('Could not start', e.message) } finally { setBusy(false) }
  }
  const openRun = async (id) => { setRun({ loading: true }); try { setRun(await observability.backupRun(id)) } catch (e) { setRun(null); toast.error('Could not open the run', e.message) } }
  const showSummary = async () => { setPreview({ loading: true }); try { setPreview(await observability.backupSummary()) } catch (e) { setPreview(null); toast.error('Could not build the summary', e.message) } }
  const sendSummary = async () => {
    setBusy(true)
    try { const r = await observability.sendBackupSummary(); (r.failed?.length ? toast.error : toast.success)(`Summary sent to ${r.sent}`, r.failed?.join(' · ') ?? '') }
    catch (e) { toast.error('Could not send', e.message) } finally { setBusy(false) }
  }
  const tryRestore = async () => {
    setRestore((r) => ({ ...r, busy: true, result: null }))
    try { const result = await observability.restoreCheck(restore.targetId, restore.database); setRestore((r) => ({ ...r, busy: false, result })) }
    catch (e) { setRestore((r) => ({ ...r, busy: false, result: { ok: false, steps: [e.message] } })) }
  }

  const health = useMemo(() => {
    if (!data?.supported) return null
    const last = data.lastOkAtUtc ? new Date(data.lastOkAtUtc) : null
    const due = data.plan.everyMinutes * 60000 * 2 + 10 * 60000
    if (!data.targets.some((t) => t.enabled)) return { tone: 'bad', text: 'No destination yet: nothing is copied off this server.' }
    if (!data.plan.enabled) return { tone: 'warn', text: 'Scheduled backups are off. Use "Back up now", or turn the schedule on.' }
    if (!last) return { tone: 'warn', text: 'No complete backup yet.' }
    if (Date.now() - last.getTime() > due) return { tone: 'bad', text: `The last complete backup was ${ago(data.lastOkAtUtc)}: later runs did not finish.` }
    return { tone: 'ok', text: `Last complete backup ${ago(data.lastOkAtUtc)}. Next ${stamp(data.plan.nextRunAtUtc)}.` }
  }, [data])

  if (data && !data.supported) return <div className="space-y-4"><PageHeader icon={DatabaseBackup} title="Backups" /><Note tone="warn">{data.message}</Note></div>

  return (
    <div className="space-y-4" data-testid="ayn-backups">
      <PageHeader icon={DatabaseBackup} title="Backups"
        description="Every database — the control database and each client's — copied off this server on a schedule, encrypted, to the places you choose. A daily email sums it up."
        actions={<div className="flex flex-wrap gap-2">
          <button className={btn} style={inpSt} onClick={showSummary} data-testid="backup-summary-preview"><Eye className="w-4 h-4" /> Today's summary</button>
          <button className={btn} style={inpSt} disabled={busy} onClick={sendSummary} data-testid="backup-summary-send"><Send className="w-4 h-4" /> Email it now</button>
          <button className={btn} style={primary} disabled={busy || data?.running} onClick={runNow} data-testid="backup-run"><Play className="w-4 h-4" /> {data?.running ? 'Backing up…' : 'Back up now'}</button>
        </div>} />

      {health && <div data-testid="backup-health"><Note tone={health.tone === 'ok' ? 'ok' : health.tone}>{health.text}</Note></div>}
      {data?.tools?.problem && <Note tone="bad" title="pg_dump is missing">{data.tools.problem}</Note>}

      {/* ---------------------------------------------------------------- schedule */}
      {plan && (
        <section className="ayn-card p-4 space-y-3" data-testid="backup-plan">
          <h3 className="font-semibold" style={{ color: 'var(--text)' }}>Schedule and email</h3>
          {planErrors.form && <Note tone="bad">{planErrors.form}</Note>}
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Back up" error={planErrors.everyMinutes} hint={plan.everyMinutes < 15 ? 'Every few minutes makes many copies: keep the days kept short.' : 'Counted from midnight Riyadh time.'}>
              <SearchSelect value={plan.everyMinutes} clearable={false} onChange={(v) => v && setPlan({ ...plan, everyMinutes: Number(v) })}
                options={(data.intervals ?? []).map((m) => ({ value: m, label: EVERY[m] ?? `Every ${m} minutes` }))} />
            </Field>
            <Field label="Daily summary at (Riyadh)" error={planErrors.summaryAtLocal}>
              <input type="time" className={inp} style={inpSt} value={plan.summaryAtLocal} onChange={(e) => setPlan({ ...plan, summaryAtLocal: e.target.value })} data-testid="backup-summary-at" />
            </Field>
            <div className="space-y-2 pt-6">
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={plan.enabled} onChange={(e) => setPlan({ ...plan, enabled: e.target.checked })} data-testid="backup-enabled" /> <span style={{ color: 'var(--text)' }}>Scheduled backups on</span></label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={plan.alertOnFailure} onChange={(e) => setPlan({ ...plan, alertOnFailure: e.target.checked })} /> <span style={{ color: 'var(--text)' }}>Email at once when a backup fails (at most once an hour)</span></label>
            </div>
          </div>
          <Field label="Send the summary and alerts to" hint="Type an address and press Enter." error={planErrors.recipients}>
            <div className={`${inp} h-auto min-h-9 py-1.5 flex flex-wrap items-center gap-1.5`} style={inpSt} dir="ltr" data-testid="backup-recipients">
              {plan.recipients.map((x) => (
                <span key={x} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[length:calc(12px*var(--fz))]" style={primary}>
                  {x}<button type="button" aria-label={`Remove ${x}`} onClick={() => setPlan({ ...plan, recipients: plan.recipients.filter((y) => y !== x) })}><X className="w-3 h-3" /></button>
                </span>
              ))}
              <input className="flex-1 min-w-[10rem] bg-transparent outline-none" value={plan.draft} placeholder={plan.recipients.length ? 'Add another…' : 'you@company.sa'} data-testid="backup-recipient-input"
                onChange={(e) => { const v = e.target.value; if (/[,;\s]$/.test(v)) addRecipients(v); else setPlan({ ...plan, draft: v }) }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRecipients(plan.draft) } }}
                onBlur={() => plan.draft && addRecipients(plan.draft)} />
            </div>
          </Field>
          <div className="rounded-lg p-3 space-y-2" style={{ background: 'var(--bg3)' }}>
            <div className="flex items-center gap-2" style={{ color: 'var(--text)' }}>
              <KeyRound className="w-4 h-4" /> <b>Encryption</b>
              {data.plan.encrypted && !plan.clearPassphrase ? <Pill tone="ok">On · key {data.plan.keyFingerprint}</Pill> : <Pill tone="warn">Off</Pill>}
            </div>
            <p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              Copies are locked with a passphrase that only you keep. Store it in a password manager and on paper: without it a copy cannot be restored, and Nazad cannot recover it.
            </p>
            <div className="grid gap-2 md:grid-cols-2">
              <Field label={data.plan.encrypted ? 'New passphrase (leave empty to keep the current one)' : 'Passphrase (12 characters or more)'} error={planErrors.passphrase}>
                <input type="password" autoComplete="new-password" className={inp} style={inpSt} value={plan.passphrase} onChange={(e) => setPlan({ ...plan, passphrase: e.target.value, clearPassphrase: false })} data-testid="backup-passphrase" />
              </Field>
              <Field label="Type it again">
                <input type="password" autoComplete="new-password" className={inp} style={inpSt} value={plan.passphrase2} onChange={(e) => setPlan({ ...plan, passphrase2: e.target.value })} data-testid="backup-passphrase2" />
              </Field>
            </div>
            {data.plan.encrypted && (
              <label className="flex items-center gap-2 cursor-pointer text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                <input type="checkbox" checked={plan.clearPassphrase} onChange={(e) => setPlan({ ...plan, clearPassphrase: e.target.checked, passphrase: '', passphrase2: '' })} /> Stop encrypting new copies (not recommended)
              </label>
            )}
          </div>
          <div className="flex justify-end">
            <button className={btn} style={primary} disabled={busy} onClick={savePlan} data-testid="backup-plan-save"><Save className="w-4 h-4" /> Save schedule</button>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- destinations */}
      <section className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold" style={{ color: 'var(--text)' }}>Where copies go</h3>
          <span className="flex-1" />
          <button className={btn} style={inpSt} onClick={() => openTarget(null)} data-testid="backup-target-new"><Plus className="w-4 h-4" /> Add a destination</button>
        </div>
        {data?.targets?.length === 0 && <Note title="Add at least one off-site destination">Google Cloud Storage, Amazon S3, stc cloud OBS or any S3-compatible store. Two places are safer than one.</Note>}
        <div className="grid gap-3 lg:grid-cols-2">
          {(data?.targets ?? []).map((t) => {
            const r = tests[t.id]
            const ok = r && !r.busy ? r.ok : t.lastTestOk
            return (
              <div key={t.id} className="ayn-card p-4 space-y-2" data-testid="backup-target">
                <div className="flex items-center gap-2">
                  {t.kind === 'folder' ? <FolderOpen className="w-4 h-4" style={{ color: 'var(--text3)' }} /> : <Cloud className="w-4 h-4" style={{ color: 'var(--text3)' }} />}
                  <b style={{ color: 'var(--text)' }}>{t.name}</b>
                  <span className="flex-1" />
                  {!t.enabled ? <Pill tone="neutral">Off</Pill> : r?.busy ? <Pill tone="info">Testing…</Pill> : ok == null ? <Pill tone="warn">Not tested</Pill> : ok ? <Pill tone="ok">Works</Pill> : <Pill tone="bad">Test failed</Pill>}
                </div>
                <div className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }} dir="ltr">
                  {t.kind === 'folder' ? t.folderPath : `${t.endpoint?.replace('https://', '')} / ${t.bucket}${t.prefix ? '/' + t.prefix : ''}`}
                </div>
                <div className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Keeps {t.keepDays} days{t.kind === 's3' ? ` · key ${t.accessKeyEnd ?? '—'}` : ''}{t.lastTestAtUtc ? ` · tested ${ago(t.lastTestAtUtc)}` : ''}
                </div>
                {(r?.steps ?? (t.lastTestOk === false && t.lastTestMessage ? [t.lastTestMessage] : null))?.map((x, i) => (
                  <div key={i} className="text-[length:calc(11.5px*var(--fz))]" style={{ color: ok === false ? 'var(--danger, #dc2626)' : 'var(--text2)' }}>{x}</div>
                ))}
                <div className="flex gap-2 pt-1">
                  <button className={btn} style={inpSt} disabled={r?.busy} onClick={() => testTarget(t.id)} data-testid="backup-target-test"><ShieldCheck className="w-3.5 h-3.5" /> Test</button>
                  <button className={btn} style={inpSt} onClick={() => openTarget(t)}><Pencil className="w-3.5 h-3.5" /> Edit</button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* ---------------------------------------------------------------- runs */}
      <section className="ayn-card p-4 space-y-2" data-testid="backup-runs">
        <h3 className="font-semibold" style={{ color: 'var(--text)' }}>Recent backups</h3>
        {data?.runs?.length === 0 && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>None yet.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-[length:calc(12.5px*var(--fz))]">
            <thead><tr style={{ color: 'var(--text3)' }} className="text-start">
              <th className="text-start py-1.5">Started</th><th className="text-start">How</th><th className="text-start">Result</th><th className="text-end">Databases</th><th className="text-end">Size</th><th className="text-start ps-3">Problem</th>
            </tr></thead>
            <tbody>
              {(data?.runs ?? []).map((r) => (
                <tr key={r.id} className="cursor-pointer border-t" style={{ borderColor: 'var(--border)', color: 'var(--text)' }} onClick={() => openRun(r.id)} data-testid="backup-run-row" data-status={r.status}>
                  <td className="py-1.5">{stamp(r.startedAtUtc)}</td>
                  <td>{r.trigger === 'manual' ? `by ${r.startedBy ?? 'hand'}` : 'schedule'}</td>
                  <td><Pill tone={tone(r.status)}>{word(r.status)}</Pill></td>
                  <td className="text-end numeric">{r.databases}</td>
                  <td className="text-end numeric">{size(r.bytes)}</td>
                  <td className="ps-3 max-w-[28rem] truncate" style={{ color: 'var(--danger, #dc2626)' }} title={r.error ?? ''}>{r.error ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------------------------------------------------------------- restore check */}
      <section className="ayn-card p-4 space-y-3" data-testid="backup-restore">
        <div className="flex items-center gap-2" style={{ color: 'var(--text)' }}><RotateCcw className="w-4 h-4" /><h3 className="font-semibold">Test a restore</h3></div>
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
          Takes the newest copy of a database from a destination, decrypts it, restores it into a temporary database, counts its tables and rows, and removes it. Nothing live is touched.
        </p>
        <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto] items-end">
          <Field label="From">
            <SearchSelect value={restore.targetId} onChange={(v) => setRestore({ ...restore, targetId: v ? Number(v) : null })}
              options={(data?.targets ?? []).map((t) => ({ value: t.id, label: t.name }))} placeholder="Destination" />
          </Field>
          <Field label="Database">
            <SearchSelect value={restore.database} onChange={(v) => setRestore({ ...restore, database: v })}
              options={(data?.databases ?? []).map((d) => ({ value: d.name, label: `${d.label} — ${d.name}` }))} placeholder="Database" />
          </Field>
          <button className={btn} style={primary} disabled={!restore.targetId || !restore.database || restore.busy} onClick={tryRestore} data-testid="backup-restore-run">
            <RotateCcw className="w-4 h-4" /> {restore.busy ? 'Restoring…' : 'Test restore'}
          </button>
        </div>
        {restore.result && (
          <div className="rounded-lg p-3 space-y-1" style={{ background: 'var(--bg3)' }} data-testid="backup-restore-result" data-ok={restore.result.ok ? '1' : '0'}>
            <div className="flex items-center gap-2 font-semibold" style={{ color: restore.result.ok ? 'var(--success, #16a34a)' : 'var(--danger, #dc2626)' }}>
              {restore.result.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              {restore.result.ok ? `Restore works: ${restore.result.tables} tables, ${Number(restore.result.rows).toLocaleString()} rows in ${restore.result.seconds} s` : 'Restore did not work'}
            </div>
            {restore.result.steps.map((x, i) => <div key={i} className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>{i + 1}. {x}</div>)}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- drawers */}
      <Drawer open={!!target} onClose={() => setTarget(null)} title={target?.id ? 'Edit destination' : 'Add a destination'} size={40}
        actions={<div className="flex gap-2 w-full">
          {target?.id && <button className={btn} style={{ ...inpSt, color: 'var(--danger, #dc2626)' }} disabled={busy} onClick={() => removeTarget(target)}><Trash2 className="w-4 h-4" /> Remove</button>}
          <span className="flex-1" />
          <button className={btn} style={inpSt} onClick={() => setTarget(null)}>Cancel</button>
          <button className={btn} style={primary} disabled={busy} onClick={saveTarget} data-testid="backup-target-save"><Save className="w-4 h-4" /> Save and test</button>
        </div>}>
        {target && (
          <div className="space-y-3 p-1">
            {targetErrors.form && <Note tone="bad">{targetErrors.form}</Note>}
            <Field label="Kind">
              <SearchSelect value={target.preset} clearable={false} onChange={(v) => v && pickPreset(v)} options={KINDS.map((k) => ({ value: k.id, label: k.label }))} />
            </Field>
            <Note>{KINDS.find((k) => k.id === target.preset)?.help}</Note>
            <Field label="Name" error={targetErrors.name}><input className={inp} style={inpSt} value={target.name} onChange={(e) => setTarget({ ...target, name: e.target.value })} data-testid="backup-target-name" /></Field>
            {target.kind === 'folder' ? (
              <Field label="Folder" error={targetErrors.folderPath}><input className={inp} style={inpSt} dir="ltr" value={target.folderPath ?? ''} onChange={(e) => setTarget({ ...target, folderPath: e.target.value })} placeholder="D:\Backups\Nazad" data-testid="backup-target-folder" /></Field>
            ) : (<>
              <Field label="Endpoint" error={targetErrors.endpoint}><input className={inp} style={inpSt} dir="ltr" value={target.endpoint ?? ''} onChange={(e) => setTarget({ ...target, endpoint: e.target.value })} data-testid="backup-target-endpoint" /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Bucket" error={targetErrors.bucket}><input className={inp} style={inpSt} dir="ltr" value={target.bucket ?? ''} onChange={(e) => setTarget({ ...target, bucket: e.target.value })} data-testid="backup-target-bucket" /></Field>
                <Field label="Region" hint="auto for Google"><input className={inp} style={inpSt} dir="ltr" value={target.region ?? ''} onChange={(e) => setTarget({ ...target, region: e.target.value })} /></Field>
              </div>
              <Field label="Folder inside the bucket" hint="Keeps production and staging apart, e.g. nazad/production"><input className={inp} style={inpSt} dir="ltr" value={target.prefix ?? ''} onChange={(e) => setTarget({ ...target, prefix: e.target.value })} /></Field>
              <Field label="Access key" error={targetErrors.accessKey}><input className={inp} style={inpSt} dir="ltr" autoComplete="off" value={target.accessKey ?? ''} placeholder={target.accessKeyEnd ?? ''} onChange={(e) => setTarget({ ...target, accessKey: e.target.value })} data-testid="backup-target-key" /></Field>
              <Field label="Secret" hint={target.secretSet ? 'Saved. Leave empty to keep it.' : 'Stored encrypted; never shown again.'} error={targetErrors.secret}>
                <input type="password" autoComplete="new-password" className={inp} style={inpSt} dir="ltr" value={target.secret} onChange={(e) => setTarget({ ...target, secret: e.target.value })} data-testid="backup-target-secret" />
              </Field>
            </>)}
            <Field label="Keep copies for (days)" hint="Older copies in this place are removed after each backup." error={targetErrors.keepDays}>
              <input type="number" min={1} max={3650} className={inp} style={inpSt} value={target.keepDays} onChange={(e) => setTarget({ ...target, keepDays: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={target.enabled} onChange={(e) => setTarget({ ...target, enabled: e.target.checked })} /> <span style={{ color: 'var(--text)' }}>On</span></label>
          </div>
        )}
      </Drawer>

      <Drawer open={!!run} onClose={() => setRun(null)} title={run?.run?.id ? `Backup ${run.run.id}` : 'Backup'} subtitle={run?.run?.folder} size={60}>
        {run?.loading ? <p style={{ color: 'var(--text3)' }}>Loading…</p> : run && (
          <div className="space-y-2 p-1">
            {run.run.error && <Note tone="bad">{run.run.error}</Note>}
            <table className="w-full text-[length:calc(12.5px*var(--fz))]" data-testid="backup-run-files">
              <thead><tr style={{ color: 'var(--text3)' }}><th className="text-start py-1">Database</th><th className="text-end">Database size</th><th className="text-end">Copy</th><th className="text-end">Time</th><th className="text-start ps-3">Saved in</th><th className="text-start">Result</th></tr></thead>
              <tbody>
                {run.files.map((f) => (
                  <tr key={f.db} className="border-t" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
                    <td className="py-1.5" dir="ltr">{f.db}</td><td className="text-end numeric">{size(f.dbBytes)}</td><td className="text-end numeric">{size(f.bytes)}</td>
                    <td className="text-end numeric">{(f.ms / 1000).toFixed(1)} s</td>
                    <td className="ps-3">{f.uploaded.map((id) => data?.targets?.find((t) => String(t.id) === id)?.name ?? id).join(', ') || '—'}</td>
                    <td><Pill tone={tone(f.status)}>{word(f.status)}</Pill>{f.error && <div className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--danger, #dc2626)' }}>{f.error}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Drawer>

      <Drawer open={!!preview} onClose={() => setPreview(null)} title="Today's summary" subtitle={preview?.subject} size={70}>
        {preview?.loading ? <p style={{ color: 'var(--text3)' }}>Reading every database…</p>
          : preview && <iframe title="Backup summary" srcDoc={preview.html} sandbox="" className="w-full rounded-lg border" style={{ height: '75vh', borderColor: 'var(--border)', background: '#fff' }} data-testid="backup-summary-frame" />}
      </Drawer>
    </div>
  )
}

function Field({ label, hint, error, children }) {
  return (
    <div className="block space-y-1">
      <span className="text-[length:calc(12px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>{label}</span>
      {children}
      {error ? <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--danger, #dc2626)' }}>{error}</span>
        : hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}
    </div>
  )
}
