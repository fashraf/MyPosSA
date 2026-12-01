import { useEffect, useState } from 'react'
import { Mail, MessageSquare, Save, Send, ShieldCheck } from 'lucide-react'
import { useToast } from '../toast'
import { Confirm, Note, Section, Segmented, stamp } from '../ayn'

const inputCls = 'w-full h-10 px-3 rounded-lg border bg-transparent outline-none'
const inputSt = { borderColor: 'var(--border)', color: 'var(--text)' }
const F = ({ label, hint, children }) => (
  <label className="block">
    <span className="block mb-1 text-[length:calc(11.5px*var(--fz))] font-medium" style={{ color: 'var(--text3)' }}>{label}</span>
    {children}
    {hint && <span className="block mt-1 text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}
  </label>
)
const Toggle = ({ on, onChange, label }) => (
  <button type="button" onClick={() => onChange(!on)} className="inline-flex items-center gap-2">
    <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: on ? 'var(--success)' : 'var(--border2)' }}>
      <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ insetInlineStart: on ? 18 : 2 }} />
    </span>
    <span style={{ color: 'var(--text)' }}>{label}</span>
  </button>
)
const PROVIDERS = [['taqnyat', 'Taqnyat'], ['unifonic', 'Unifonic'], ['msegat', 'Msegat']]

/**
 * One email (SMTP) + SMS account. For a client it can follow the platform default or have its own.
 * Save asks for confirmation; Test sends a real email/SMS and the result is written to the message log.
 */
export default function MessagingForm({ load, save, test, isDefault = false, hasDefault = true }) {
  const toast = useToast()
  const [p, setP] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [to, setTo] = useState({ email: '', mobile: '' })
  const [results, setResults] = useState(null)
  const reload = () => load().then((r) => setP({ smtpSecurity: 'ssl', smtpPort: 465, ...r, smtpPassword: '', smsKey: '' })).catch((e) => toast.error('Could not load', e.message))
  useEffect(() => { reload() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return <p style={{ color: 'var(--text3)' }}>Reading…</p>
  const set = (k) => (v) => setP((c) => ({ ...c, [k]: v?.target ? v.target.value : v }))
  const own = isDefault || !p.useDefault

  const doSave = async () => {
    setBusy(true)
    try { await save({ ...p, smtpPort: p.smtpPort ? Number(p.smtpPort) : null }); toast.success('Saved'); setConfirm(false); await reload() }
    catch (e) { toast.error('Could not save', e.message) } finally { setBusy(false) }
  }
  const doTest = async () => {
    setBusy(true)
    try { const r = await test({ email: to.email || null, mobile: to.mobile || null }); setResults(r) }
    catch (e) { toast.error('Test failed', e.message) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4 max-w-4xl">
      {!isDefault && (
        <div className="ayn-card p-3 flex flex-wrap items-center gap-3">
          <Segmented value={p.useDefault ? 'default' : 'own'} onChange={(v) => setP((c) => ({ ...c, useDefault: v === 'default' }))}
                     options={[['default', 'Use the default account'], ['own', 'This client has its own account']]} />
          {p.useDefault && !hasDefault && <Note tone="warn" title="No default account yet">Set one up on Health → Messaging, or give this client its own.</Note>}
        </div>
      )}

      {own && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="ayn-card p-4 space-y-3">
            <div className="flex items-center gap-2"><Mail className="w-4 h-4" /><b style={{ color: 'var(--text)' }}>Email (SMTP)</b><span className="flex-1" /><Toggle on={p.emailEnabled} onChange={set('emailEnabled')} label={p.emailEnabled ? 'On' : 'Off'} /></div>
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <F label="SMTP host"><input className={inputCls} style={inputSt} dir="ltr" value={p.smtpHost ?? ''} onChange={set('smtpHost')} placeholder="smtp.resend.com" /></F>
              <F label="Port"><input className={inputCls} style={inputSt} dir="ltr" inputMode="numeric" value={p.smtpPort ?? ''} onChange={set('smtpPort')} placeholder="465" /></F>
            </div>
            <F label="Security"><Segmented value={p.smtpSecurity ?? 'ssl'} onChange={set('smtpSecurity')} options={[['ssl', 'SSL/TLS (465)'], ['starttls', 'STARTTLS (587)'], ['none', 'None']]} /></F>
            <div className="grid gap-3 sm:grid-cols-2">
              <F label="Username"><input className={inputCls} style={inputSt} dir="ltr" value={p.smtpUser ?? ''} onChange={set('smtpUser')} placeholder="resend" autoComplete="off" /></F>
              <F label="Password / API key" hint={p.smtpPasswordSet ? 'A password is saved. Leave empty to keep it.' : 'Stored encrypted; never shown again.'}>
                <input className={inputCls} style={inputSt} dir="ltr" type="password" value={p.smtpPassword} onChange={set('smtpPassword')} placeholder={p.smtpPasswordSet ? '••••••••' : ''} autoComplete="new-password" />
              </F>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <F label="From address" hint="On a verified sending domain"><input className={inputCls} style={inputSt} dir="ltr" value={p.fromEmail ?? ''} onChange={set('fromEmail')} placeholder="noreply@wateeq.com" /></F>
              <F label="From name"><input className={inputCls} style={inputSt} value={p.fromName ?? ''} onChange={set('fromName')} placeholder="Nazad" /></F>
            </div>
            <F label="Reply-to (optional)"><input className={inputCls} style={inputSt} dir="ltr" value={p.replyTo ?? ''} onChange={set('replyTo')} /></F>
          </div>

          <div className="ayn-card p-4 space-y-3">
            <div className="flex items-center gap-2"><MessageSquare className="w-4 h-4" /><b style={{ color: 'var(--text)' }}>SMS</b><span className="flex-1" /><Toggle on={p.smsEnabled} onChange={set('smsEnabled')} label={p.smsEnabled ? 'On' : 'Off'} /></div>
            <F label="Provider"><Segmented value={p.smsProvider ?? ''} onChange={set('smsProvider')} options={PROVIDERS} /></F>
            <F label="Sender name" hint="The sender ID approved by the provider"><input className={inputCls} style={inputSt} dir="ltr" value={p.smsSender ?? ''} onChange={set('smsSender')} placeholder="NAZAD" /></F>
            {p.smsProvider === 'msegat' && <F label="Username"><input className={inputCls} style={inputSt} dir="ltr" value={p.smsUser ?? ''} onChange={set('smsUser')} /></F>}
            <F label={p.smsProvider === 'unifonic' ? 'AppSid' : 'API key / token'} hint={p.smsKeySet ? 'A key is saved. Leave empty to keep it.' : 'Stored encrypted; never shown again.'}>
              <input className={inputCls} style={inputSt} dir="ltr" type="password" value={p.smsKey} onChange={set('smsKey')} placeholder={p.smsKeySet ? '••••••••' : ''} autoComplete="new-password" />
            </F>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => setConfirm(true)} disabled={busy} className="h-9 px-4 rounded-lg inline-flex items-center gap-2 font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Save className="w-4 h-4" /> Save</button>
        {p.updatedAt && <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Last saved {stamp(p.updatedAt)}{p.updatedBy ? ` by ${p.updatedBy}` : ''}</span>}
      </div>

      <Section title="Test">
        <div className="ayn-card p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
            <F label="Send a test email to"><input className={inputCls} style={inputSt} dir="ltr" value={to.email} onChange={(e) => setTo({ ...to, email: e.target.value })} placeholder="you@company.sa" /></F>
            <F label="Send a test SMS to"><input className={inputCls} style={inputSt} dir="ltr" value={to.mobile} onChange={(e) => setTo({ ...to, mobile: e.target.value })} placeholder="05xxxxxxxx" /></F>
            <button onClick={doTest} disabled={busy || (!to.email && !to.mobile)} className="h-10 px-4 rounded-lg border inline-flex items-center gap-2 disabled:opacity-40" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}><Send className="w-4 h-4" /> Send test</button>
          </div>
          <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Save first: the test uses the saved account. Every test is written to the message log.</p>
          {results?.map((r) => (
            <Note key={r.channel} tone={r.ok ? 'ok' : r.status === 'skipped' ? 'warn' : 'bad'} title={`${r.channel === 'email' ? 'Email' : 'SMS'}: ${r.ok ? 'sent' : r.status}`}>{r.error ?? 'Accepted by the provider.'}</Note>
          ))}
        </div>
      </Section>

      <Confirm open={confirm} title="Save these email and SMS settings?" onCancel={() => setConfirm(false)} onConfirm={doSave} confirmLabel="Confirm and save"
               body={!isDefault && p.useDefault ? 'This client will send with the default account.' : `Email ${p.emailEnabled ? `on via ${p.smtpHost || '—'}:${p.smtpPort || '—'}` : 'off'} · SMS ${p.smsEnabled ? `on via ${p.smsProvider || '—'}` : 'off'}. Passwords left empty are kept.`} />
      <p className="flex items-center gap-1.5 text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}><ShieldCheck className="w-3.5 h-3.5" /> Passwords and keys are encrypted and never sent back to the browser.</p>
    </div>
  )
}
