import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, Eye, Mail, Plus, Save, Send, Trash2 } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { useToast } from '../toast'
import { Drawer, Note, Pill, ago, stamp } from '../ayn'

/** How often a report repeats; the server accepts exactly these. */
export const REPEATS = [[1, 'Every hour'], [3, 'Every 3 hours'], [6, 'Every 6 hours'], [12, 'Every 12 hours'], [24, 'Every day'], [168, 'Every week'], [720, 'Every 30 days']]
const repeatLabel = (h) => REPEATS.find(([v]) => v === h)?.[1] ?? `Every ${h} h`
const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full text-[length:calc(13px*var(--fz))]'
const inpSt = { borderColor: 'var(--border)', color: 'var(--text)' }
const btn = 'h-9 px-3 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] disabled:opacity-50'

/* datetime-local works in the browser's own time; the server keeps UTC. */
const toLocalInput = (iso) => { const d = iso ? new Date(iso) : nextHour(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }
const nextHour = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d }
const blank = () => ({ id: null, name: 'Daily platform report', recipients: '', firstRunAtUtc: toLocalInput(null), repeatHours: 24, enabled: true })

/**
 * Ayn → Administrators → Email reports. A report goes to one or more addresses at a chosen time and repeats; it covers
 * the window since the previous one: sales, sign-ins, issues, API speed, ZATCA, server load — in total and per client.
 */
export function EmailReports() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [edit, setEdit] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const load = useCallback(async () => { try { setRows(await observability.reportSchedules()) } catch (e) { toast.error('Could not load the reports', e.message); setRows([]) } }, [toast])
  useEffect(() => { load() }, [load])

  const open = (r) => { setErrors({}); setEdit(r ? { ...r, recipients: r.recipients.join(', '), firstRunAtUtc: toLocalInput(r.firstRunAtUtc) } : blank()) }
  const save = async () => {
    setBusy(true); setErrors({})
    try {
      await observability.saveReportSchedule(edit.id, {
        name: edit.name, recipients: edit.recipients.split(/[,;\s]+/).filter(Boolean),
        firstRunAtUtc: new Date(edit.firstRunAtUtc).toISOString(), repeatHours: Number(edit.repeatHours), enabled: edit.enabled,
      })
      toast.success('Report saved'); setEdit(null); load()
    } catch (e) { setErrors({ [e.field ?? 'form']: e.message }) } finally { setBusy(false) }
  }
  const sendNow = async (r) => {
    setBusy(true)
    try { const x = await observability.sendReportNow(r.id); (x.failed?.length ? toast.error : toast.success)(`Sent to ${x.sent} of ${r.recipients.length}`, x.failed?.join(' · ') ?? ''); load() }
    catch (e) { toast.error('Could not send', e.message) } finally { setBusy(false) }
  }
  const remove = async (r) => { setBusy(true); try { await observability.deleteReportSchedule(r.id); toast.success('Report deleted'); setEdit(null); load() } catch (e) { toast.error('Could not delete', e.message) } finally { setBusy(false) } }
  const showPreview = async (hours) => { setPreview({ loading: true }); try { setPreview(await observability.reportPreview(hours)) } catch (e) { setPreview(null); toast.error('Could not build the preview', e.message) } }

  return (
    <div className="space-y-4" data-testid="ayn-email-reports">
      <PageHeader icon={Mail} title="Email reports"
        description="A summary of the whole platform emailed to you on a schedule: sales, sign-ins, issues, API speed, ZATCA and server load, per client."
        actions={<div className="flex gap-2">
          <button className={btn} style={inpSt} onClick={() => showPreview(24)}><Eye className="w-4 h-4" /> Preview last 24 h</button>
          <button className={btn} style={{ background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' }} onClick={() => open(null)} data-testid="report-new"><Plus className="w-4 h-4" /> New report</button>
        </div>} />

      {rows?.length === 0 && <Note title="No reports yet">Add one: choose who gets it, when the first one goes out, and how often it repeats. It is sent from the default email account (Ayn → Messaging).</Note>}

      <div className="grid gap-3 lg:grid-cols-2">
        {(rows ?? []).map((r) => (
          <div key={r.id} className="ayn-card p-4 space-y-2 cursor-pointer" onClick={() => open(r)} data-testid="report-row">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4" style={{ color: 'var(--text3)' }} />
              <b style={{ color: 'var(--text)' }}>{r.name}</b>
              <span className="flex-1" />
              <Pill tone={!r.enabled ? 'neutral' : r.lastStatus === 'failed' ? 'bad' : r.lastStatus === 'partly' ? 'warn' : 'ok'}>{!r.enabled ? 'Paused' : r.lastStatus === 'failed' ? 'Last send failed' : r.lastStatus === 'partly' ? 'Partly sent' : 'On'}</Pill>
            </div>
            <div className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              {repeatLabel(r.repeatHours)} · next {stamp(r.nextRunAtUtc)}{r.lastRunAtUtc ? ` · last ${ago(r.lastRunAtUtc)}` : ''}
            </div>
            <div className="text-[length:calc(12px*var(--fz))] truncate" style={{ color: 'var(--text3)' }} dir="ltr">{r.recipients.join(', ')}</div>
            {r.lastError && <div className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--danger, #dc2626)' }}>{r.lastError}</div>}
            <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
              <button className={btn} style={inpSt} disabled={busy} onClick={() => sendNow(r)} data-testid="report-send"><Send className="w-3.5 h-3.5" /> Send now</button>
              <button className={btn} style={inpSt} onClick={() => showPreview(r.repeatHours)}><Eye className="w-3.5 h-3.5" /> Preview</button>
            </div>
          </div>
        ))}
      </div>

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit report' : 'New report'} size={40}
        actions={<div className="flex gap-2 w-full">
          {edit?.id && <button className={btn} style={{ ...inpSt, color: 'var(--danger, #dc2626)' }} disabled={busy} onClick={() => remove(edit)}><Trash2 className="w-4 h-4" /> Delete</button>}
          <span className="flex-1" />
          <button className={btn} style={inpSt} onClick={() => setEdit(null)}>Cancel</button>
          <button className={btn} style={{ background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' }} disabled={busy} onClick={save} data-testid="report-save"><Save className="w-4 h-4" /> Save</button>
        </div>}>
        {edit && (
          <div className="space-y-3 p-1">
            {errors.form && <Note tone="bad">{errors.form}</Note>}
            <Field label="Name" error={errors.name}><input className={inp} style={inpSt} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} data-testid="report-name" /></Field>
            <Field label="Send to" hint="One or more email addresses, separated by commas" error={errors.recipients}>
              <textarea className={`${inp} h-20 py-2`} style={inpSt} dir="ltr" value={edit.recipients} onChange={(e) => setEdit({ ...edit, recipients: e.target.value })} placeholder="you@company.sa, ops@company.sa" data-testid="report-recipients" />
            </Field>
            <Field label="First report at" hint="Your local time. Later ones follow at the same time." error={errors.firstRunAtUtc}>
              <input type="datetime-local" className={inp} style={inpSt} value={edit.firstRunAtUtc} onChange={(e) => setEdit({ ...edit, firstRunAtUtc: e.target.value })} data-testid="report-first" />
            </Field>
            <Field label="Repeat" hint="Each report covers the time since the previous one." error={errors.repeatHours}>
              <select className={inp} style={inpSt} value={edit.repeatHours} onChange={(e) => setEdit({ ...edit, repeatHours: Number(e.target.value) })} data-testid="report-repeat">
                {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} /> <span style={{ color: 'var(--text)' }}>On</span></label>
          </div>
        )}
      </Drawer>

      <Drawer open={!!preview} onClose={() => setPreview(null)} title="Report preview" subtitle={preview?.subject} size={70}>
        {preview?.loading ? <p style={{ color: 'var(--text3)' }}>Building…</p>
          : preview && <iframe title="Report preview" srcDoc={preview.html} sandbox="" className="w-full rounded-lg border" style={{ height: '75vh', borderColor: 'var(--border)', background: '#fff' }} />}
      </Drawer>
    </div>
  )
}

function Field({ label, hint, error, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-[length:calc(12px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>{label}</span>
      {children}
      {error ? <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--danger, #dc2626)' }}>{error}</span>
        : hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}
    </label>
  )
}
