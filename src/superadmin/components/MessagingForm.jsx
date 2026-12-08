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
const SECURITY = { ssl: 'SSL/TLS', starttls: 'STARTTLS', none: 'None' }
const onOff = (v) => (v ? 'On' : 'Off')

/** What Save will change, as [label, from, to]; secrets show only "kept" or "new". */
function changeRows(a, b, isDefault) {
  const rows = []
  if (!isDefault) rows.push(['Account', a.useDefault ? 'Default account' : 'Own account', b.useDefault ? 'Default account' : 'Own account'])
  if (!isDefault && b.useDefault) return rows
  rows.push(
    ['Email', onOff(a.emailEnabled), onOff(b.emailEnabled)], ['SMTP host', a.smtpHost, b.smtpHost], ['Port', a.smtpPort, b.smtpPort],
    ['Security', SECURITY[a.smtpSecurity] ?? a.smtpSecurity, SECURITY[b.smtpSecurity] ?? b.smtpSecurity], ['Username', a.smtpUser, b.smtpUser],
    ['Password', a.smtpPasswordSet ? 'Saved' : 'None', b.smtpPassword ? 'New password' : a.smtpPasswordSet ? 'Saved' : 'None'],
    ['From address', a.fromEmail, b.fromEmail], ['From name', a.fromName, b.fromName], ['Reply-to', a.replyTo, b.replyTo],
    ['SMS', onOff(a.smsEnabled), onOff(b.smsEnabled)], ['SMS provider', a.smsProvider, b.smsProvider], ['Sender name', a.smsSender, b.smsSender],
    ['SMS key', a.smsKeySet ? 'Saved' : 'None', b.smsKey ? 'New key' : a.smsKeySet ? 'Saved' : 'None'],
    ['SMS sent for', eventsText(a.smsEvents), eventsText(b.smsEvents)],
  )
  return rows
}

/** The actions that may spend an SMS. Unticked ones send nothing (email still goes where it applies). */
export const SMS_EVENTS = [
  { id: 'signup_code', label: 'Sign-up activation code', hint: 'A new client registering for the first time' },
  { id: 'welcome', label: 'Account activated (welcome)', hint: 'After the sign-up code is accepted' },
  { id: 'login_otp', label: 'Sign-in code (OTP)', hint: 'Only when the client also has "code by SMS" on' },
  { id: 'forgot_password', label: 'Forgot password code' },
  { id: 'new_order', label: 'New online order', hint: 'To the business' },
  { id: 'order_events', label: 'Order updates', hint: 'Accepted, ready, delivered … to the customer' },
]
const SMS_DEFAULT = ['signup_code', 'login_otp', 'forgot_password']
const eventsText = (e) => { const on = e ?? SMS_DEFAULT; return on.length ? SMS_EVENTS.filter((x) => on.includes(x.id)).map((x) => x.label).join(', ') : 'Nothing' }

/**
 * One email (SMTP) + SMS account. For a client it can follow the platform default or have its own.
 * Save asks for confirmation; Test sends a real email/SMS and the result is written to the message log.
 */
export default function MessagingForm({ load, save, test, isDefault = false, hasDefault = true, loadDefault }) {
  const toast = useToast()
  const [p, setP] = useState(null)
  const [orig, setOrig] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [to, setTo] = useState({ email: '', mobile: '' })
  const [results, setResults] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [def, setDef] = useState(null)
  const reload = () => {
    setLoadError(null)
    if (loadDefault) loadDefault().then(setDef).catch(() => setDef(null))
    return load().then((r) => { const v = { smtpSecurity: 'ssl', smtpPort: 465, ...(r ?? {}), smtpPassword: '', smsKey: '' }; setP(v); setOrig(v) })
      .catch((e) => setLoadError(e.message || 'The server did not answer.'))
  }
  useEffect(() => { reload() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /* Never stuck on "Reading…": a failed read says why, with Try again. */
  if (loadError) return (
    <Note tone="bad" title="Could not read the email and SMS settings">
      {loadError} <button onClick={reload} className="underline ms-1">Try again</button>
    </Note>
  )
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
    <div className="space-y-4">
      {!isDefault && (
        <div className="ayn-card p-3 flex flex-wrap items-center gap-3">
          <Segmented value={p.useDefault ? 'default' : 'own'} onChange={(v) => setP((c) => ({ ...c, useDefault: v === 'default' }))}
                     options={[['default', 'Use the default account'], ['own', 'This client has its own account']]} />
          {p.useDefault && !hasDefault && <Note tone="warn" title="No default account yet">Set one up on Health → Messaging, or give this client its own.</Note>}
        </div>
      )}

      {!own && <AccountSummary title="The default account this client sends with" a={def} />}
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
            {p.smsProvider === 'msegat' && <F label="Username" hint="Your Msegat login user name (not the sender name)"><input className={inputCls} style={inputSt} dir="ltr" value={p.smsUser ?? ''} onChange={set('smsUser')} /></F>}
            <F label={p.smsProvider === 'unifonic' ? 'AppSid' : 'API key / token'} hint={p.smsKeySet ? 'A key is saved. Leave empty to keep it.' : 'Stored encrypted; never shown again.'}>
              <input className={inputCls} style={inputSt} dir="ltr" type="password" value={p.smsKey} onChange={set('smsKey')} placeholder={p.smsKeySet ? '••••••••' : ''} autoComplete="new-password" />
            </F>
            <F label="Send an SMS for" hint="Tick only what is worth an SMS. Everything else is email only.">
              <div className="space-y-1.5" data-testid="sms-events">
                {SMS_EVENTS.map((e) => {
                  const on = (p.smsEvents ?? SMS_DEFAULT).includes(e.id)
                  return (
                    <label key={e.id} className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" className="mt-1" checked={on} data-event={e.id}
                        onChange={() => setP((c) => { const cur = c.smsEvents ?? SMS_DEFAULT; return { ...c, smsEvents: on ? cur.filter((x) => x !== e.id) : [...cur, e.id] } })} />
                      <span><span style={{ color: 'var(--text)' }}>{e.label}</span>{e.hint && <span className="block text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{e.hint}</span>}</span>
                    </label>
                  )
                })}
              </div>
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

      <Confirm open={confirm} busy={busy} title={isDefault ? 'Save the default email and SMS account?' : 'Save this client\'s email and SMS settings?'}
               onCancel={() => setConfirm(false)} onConfirm={doSave} confirmLabel="Confirm and save"
               impact={isDefault ? 'Every client set to "Use the default account" sends its emails and SMS with this from the next message.'
                 : p.useDefault ? 'This client will send with the default account from the next message.' : 'Only this client\'s emails and SMS change, from the next message.'}
               changes={changeRows(orig ?? {}, p, isDefault)} />
      <p className="flex items-center gap-1.5 text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}><ShieldCheck className="w-3.5 h-3.5" /> Passwords and keys are encrypted and never sent back to the browser.</p>
    </div>
  )
}

/** Read-only view of an account (the default one a client follows): what is set and what is missing. */
function AccountSummary({ title, a }) {
  if (!a) return <Note tone="warn" title="No default account yet">Nothing is set on Health → Messaging → Default account, so this client cannot send email or SMS until one is saved there, or the client gets its own.</Note>
  const emailReady = a.emailEnabled && a.smtpHost && a.fromEmail
  const smsReady = a.smsEnabled && a.smsProvider && a.smsKeySet
  const Row = ({ k, v }) => (
    <div className="flex justify-between gap-3 py-1 border-b border-dotted text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border2)' }}>
      <span style={{ color: 'var(--text3)' }}>{k}</span><span className="truncate" style={{ color: 'var(--text)' }} dir="ltr">{v || '—'}</span>
    </div>
  )
  return (
    <div className="space-y-2">
      <p className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider" style={{ color: 'var(--text3)' }}>{title}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ayn-card p-4">
          <div className="flex items-center gap-2 mb-2"><Mail className="w-4 h-4" /><b style={{ color: 'var(--text)' }}>Email (SMTP)</b><span className="flex-1" />
            <span className="text-[length:calc(11.5px*var(--fz))] font-medium" style={{ color: emailReady ? 'var(--success)' : 'var(--danger)' }}>{emailReady ? 'Ready' : a.emailEnabled ? 'Incomplete' : 'Off'}</span></div>
          <Row k="Host" v={a.smtpHost && `${a.smtpHost}:${a.smtpPort ?? ''}`} />
          <Row k="Security" v={SECURITY[a.smtpSecurity] ?? a.smtpSecurity} />
          <Row k="Username" v={a.smtpUser} />
          <Row k="Password" v={a.smtpPasswordSet ? 'Saved (hidden)' : 'Not set'} />
          <Row k="From" v={a.fromEmail && `${a.fromName ? `${a.fromName} ` : ''}<${a.fromEmail}>`} />
        </div>
        <div className="ayn-card p-4">
          <div className="flex items-center gap-2 mb-2"><MessageSquare className="w-4 h-4" /><b style={{ color: 'var(--text)' }}>SMS</b><span className="flex-1" />
            <span className="text-[length:calc(11.5px*var(--fz))] font-medium" style={{ color: smsReady ? 'var(--success)' : 'var(--text3)' }}>{smsReady ? 'Ready' : a.smsEnabled ? 'Incomplete' : 'Off'}</span></div>
          <Row k="Provider" v={a.smsProvider} />
          <Row k="Sender" v={a.smsSender} />
          <Row k="Key" v={a.smsKeySet ? 'Saved (hidden)' : 'Not set'} />
          <Row k="Sent for" v={eventsText(a.smsEvents)} />
        </div>
      </div>
    </div>
  )
}
