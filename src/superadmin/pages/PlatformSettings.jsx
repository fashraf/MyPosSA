import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BellRing, Copy, KeyRound, MessageSquare, QrCode, Save, Settings2, ShoppingBag, Sparkles, UserPlus } from 'lucide-react'
import QRCode from 'qrcode'
import { PageHeader } from '../components'
import { observability } from '../services'
import { useToast } from '../toast'
import { Note, Tabs } from '../ayn'
import { AiMenuSettingsPanel } from './AiMenu'

/**
 * The actions that may spend an SMS, for every client at once. Email always goes where it applies; SMS cost money,
 * so each one is a choice made here (not in each client's POSMAIN, and not per messaging account).
 */
export const SMS_GROUPS = [
  { title: 'Account activation', icon: UserPlus, items: [
    { id: 'signup_code', label: 'Sign-up activation code', hint: 'A new client registering for the first time gets the code by SMS as well as email.' },
    { id: 'welcome', label: 'Account activated (welcome)', hint: 'After the code is accepted: "Your account is active".' },
  ] },
  { title: 'Sign-in', icon: KeyRound, items: [
    { id: 'login_otp', label: 'Sign-in code (OTP)', hint: 'The code also goes to the person\'s own mobile.' },
    { id: 'forgot_password', label: 'Forgot password code' },
  ] },
  { title: 'Subscription', icon: KeyRound, items: [
    { id: 'subscription_reminders', label: 'Subscription reminders', hint: 'Trial ending, plan ending or ended, Free sales cap, no sign-in — only the reminders set to SMS in Billing → Reminders.' },
  ] },
  { title: 'Orders', icon: ShoppingBag, items: [
    { id: 'new_order', label: 'New online order', hint: 'To the business (its alert mobiles, or the owner\'s mobile).' },
    { id: 'order_events', label: 'Order updates', hint: 'Edited, cancelled, delivered, refunded.' },
  ] },
]

/** Ayn → Settings: what applies to every client, one tab per topic. */
export function PlatformSettings() {
  const loc = useLocation(), nav = useNavigate()
  const tab = loc.pathname.endsWith('/qr') ? 'qr' : loc.pathname.endsWith('/ai') ? 'ai' : 'notifications'
  const go = (v) => nav(v === 'notifications' ? '/superadmin/client-settings' : `/superadmin/client-settings/${v}`)
  return (
    <div className="space-y-4" data-testid="ayn-platform-settings">
      <PageHeader icon={Settings2} title="Settings" description="Settings that apply to every client." />
      <Tabs value={tab} onChange={go} items={[['notifications', 'Client notifications'], ['qr', 'QR code'], ['ai', 'AI menu import']]} />
      {tab === 'qr' ? <QrCodeSettings /> : tab === 'ai' ? <AiSettings /> : <ClientNotifications />}
    </div>
  )
}

/** Sizes in printer dots (px): 8 px = 1 mm on thermal paper. A QR code is square, so width and height move together. */
export function QrCodeSettings() {
  const toast = useToast()
  const [cfg, setCfg] = useState(null)
  const [size, setSize] = useState('')
  const [src, setSrc] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { observability.qrSetting().then((r) => { setCfg(r); setSize(r.widthPx ?? '') }).catch((e) => toast.error('Could not load', e.message)) }, [toast])
  const n = Number(size) || cfg?.defaults?.paper58 || 256
  const ok = cfg && n >= cfg.min && n <= cfg.max
  /* A sample ZATCA QR (tags 1–5, seller "Nazad test"): it scans like a receipt's, so a phone shows whether this size reads. */
  useEffect(() => {
    const enc = new TextEncoder(); const tag = (t, v) => { const b = enc.encode(v); return [t, b.length, ...b] }
    const bytes = [...tag(1, 'Nazad test · اختبار'), ...tag(2, '300000000000003'), ...tag(3, new Date().toISOString().slice(0, 19) + 'Z'), ...tag(4, '115.00'), ...tag(5, '15.00')]
    const b64 = btoa(String.fromCharCode(...bytes))
    if (!ok) { setSrc(''); return }
    let live = true
    QRCode.toDataURL(b64, { width: n, margin: 1, errorCorrectionLevel: 'M' }).then((u) => live && setSrc(u))
    return () => { live = false }
  }, [n, ok])
  const save = async (clear) => {
    setBusy(true)
    try {
      const v = clear ? null : Number(size)
      const r = await observability.saveQrSetting({ widthPx: v, heightPx: v })
      setSize(r.widthPx ?? ''); setCfg((c) => ({ ...c, widthPx: r.widthPx, heightPx: r.heightPx }))
      toast.success(clear ? 'Back to each paper\'s default' : `QR size set to ${r.widthPx} × ${r.heightPx} px for every client`)
    } catch (e) { toast.error('Could not save', e.message) } finally { setBusy(false) }
  }
  const inp = 'h-9 px-3 rounded-lg border bg-transparent w-28 tabular-nums'
  const st = { borderColor: 'var(--border)', color: 'var(--text)' }
  if (!cfg) return null
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]" data-testid="ayn-qr-settings">
      <div className="ayn-card p-4 space-y-3">
        <div className="flex items-center gap-2"><QrCode className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b style={{ color: 'var(--text)' }}>Receipt QR size</b></div>
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
          The ZATCA QR on every client's receipts and on the order screen. When set, it wins over any size saved on a printer in POSMAIN.
        </p>
        <div className="flex items-end gap-2">
          <label className="space-y-1"><span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Width (px)</span>
            <input className={inp} style={st} dir="ltr" type="number" step="8" min={cfg.min} max={cfg.max} value={size} placeholder={String(cfg.defaults.paper58)}
              onChange={(e) => setSize(e.target.value)} data-testid="qr-width" /></label>
          <span className="pb-2" style={{ color: 'var(--text3)' }}>×</span>
          <label className="space-y-1"><span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Height (px)</span>
            <input className={inp} style={st} dir="ltr" type="number" step="8" min={cfg.min} max={cfg.max} value={size} placeholder={String(cfg.defaults.paper58)}
              onChange={(e) => setSize(e.target.value)} data-testid="qr-height" /></label>
        </div>
        <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: ok ? 'var(--text3)' : 'var(--danger, #dc2626)' }}>
          {ok ? `A QR code is square, so width and height stay equal. ${n} px ≈ ${Math.round(n / 8)} mm on paper. Empty = default (${cfg.defaults.paper58} px on 58 mm, ${cfg.defaults.paper80} px on 80 mm).`
            : `Choose between ${cfg.min} and ${cfg.max} px.`}
        </p>
        <div className="flex gap-2">
          <button onClick={() => save(false)} disabled={busy || !ok || !size || Number(size) === cfg.widthPx} data-testid="qr-save"
            className="h-9 px-4 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Save className="w-4 h-4" /> Save for all clients</button>
          {cfg.widthPx && <button onClick={() => save(true)} disabled={busy} className="h-9 px-3 rounded-lg border" style={st}>Use default</button>}
        </div>
      </div>
      <div className="ayn-card p-4 flex flex-col items-center justify-center gap-3 overflow-auto" data-testid="qr-preview">
        {src && <img src={src} width={n} height={n} alt="Sample ZATCA QR" style={{ width: n, height: n, imageRendering: 'pixelated' }} />}
        <p className="text-center text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>
          Sample ZATCA QR at {n} × {n} px (seller "Nazad test"). Scan it with your phone. On paper it prints at about {Math.round(n / 8)} mm.
        </p>
      </div>
    </div>
  )
}

/**
 * The Anthropic key that lets every client import items from photos of their printed menu (POSMAIN → Items → Import).
 * Stored encrypted on the server; Ayn only ever sees its last 4 characters.
 */
export function AiSettings() {
  const toast = useToast()
  const [s, setS] = useState(null)
  const [key, setKey] = useState('')
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState({})
  useEffect(() => { observability.aiSetting().then((r) => { setS(r); setModel(r.model) }).catch((e) => toast.error('Could not load', e.message)) }, [toast])
  const save = async (body, msg) => {
    setBusy(true); setErr({})
    try { const r = await observability.saveAiSetting(body); setS(r); setModel(r.model); setKey(''); toast.success(msg) }
    catch (e) { setErr({ [e.field ?? 'form']: e.message }) } finally { setBusy(false) }
  }
  const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full'
  const st = { borderColor: 'var(--border)', color: 'var(--text)' }
  if (!s) return null
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,30rem)_1fr]" data-testid="ayn-ai-settings">
      <div className="ayn-card p-4 space-y-3">
        <div className="flex items-center gap-2"><Sparkles className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b style={{ color: 'var(--text)' }}>Anthropic key</b>
          <span className="ms-auto px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))]" style={{ background: s.keySet ? 'color-mix(in srgb, var(--success) 15%, transparent)' : 'var(--bg3)', color: s.keySet ? 'var(--success)' : 'var(--text3)' }} data-testid="ai-state">
            {s.keySet ? `On · key …${s.keyEnd}` : 'Off'}</span></div>
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
          With a key, clients can import menus from photos, PDFs and the camera (Items → Import items). Without one, Excel and typing still work.
        </p>
        <label className="block space-y-1"><span className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Anthropic API key</span>
          <input className={inp} style={st} dir="ltr" type="password" autoComplete="new-password" value={key} onChange={(e) => setKey(e.target.value)}
            placeholder={s.keySet ? `Saved (…${s.keyEnd}). Paste a new key to replace it.` : 'sk-ant-…'} data-testid="ai-key" />
          {err.apiKey && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--danger, #dc2626)' }}>{err.apiKey}</span>}
        </label>
        <label className="block space-y-1"><span className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Model</span>
          <input className={inp} style={st} dir="ltr" value={model} onChange={(e) => setModel(e.target.value)} data-testid="ai-model" />
          <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: err.model ? 'var(--danger, #dc2626)' : 'var(--text3)' }}>{err.model ?? `Default ${s.defaultModel}. Reads Arabic and English menus well.`}</span>
        </label>
        {err.form && <Note tone="bad">{err.form}</Note>}
        <div className="flex gap-2">
          <button onClick={() => save({ apiKey: key || undefined, model }, 'Saved')} disabled={busy || (!key && model === s.model)} data-testid="ai-save"
            className="h-9 px-4 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Save className="w-4 h-4" /> Save</button>
          {s.keySet && <button onClick={() => save({ clear: true }, 'Photo reading switched off')} disabled={busy} className="h-9 px-3 rounded-lg border" style={st} data-testid="ai-clear">Remove key</button>}
        </div>
      </div>
      <Note title="Cost and privacy">
        Each file is one request to Anthropic, roughly a few US cents for a menu page; the bill goes to the account that owns the key.
        Files are kept in the client's own database (for checking and re-reading) and deleted after the retention period below; nothing is saved to the client's items until they review and confirm.
        Nothing is used to train a model. Create a key at console.anthropic.com → API keys, and also set a monthly spend limit there.
      </Note>
      <div className="lg:col-span-2"><AiMenuSettingsPanel /></div>
    </div>
  )
}

/* The public IP this server sends SMS from: the one address to register with Msegat. */
function ServerIp() {
  const toast = useToast()
  const [r, setR] = useState(null)
  useEffect(() => { observability.outboundIp().then(setR).catch(() => setR({ ip: null })) }, [])
  return (
    <Note title="Msegat needs this server's IP address">
      Every SMS is sent by this server, never by phones or browsers, so Msegat needs exactly one address registered (one per server: staging and production).
      {r && (r.ip
        ? <span className="flex items-center gap-2 mt-2"><code className="px-2 py-0.5 rounded" style={{ background: 'var(--bg3)' }} data-testid="server-ip">{r.ip}</code>
            <button onClick={() => { navigator.clipboard?.writeText(r.ip); toast.success('Copied') }} className="inline-flex items-center gap-1" style={{ color: 'var(--primary)' }}><Copy className="w-3.5 h-3.5" /> Copy</button>
            <span>→ Msegat → Account settings → API → allowed IPs.</span></span>
        : <span className="block mt-2">Could not look up the address from the server right now.</span>)}
    </Note>
  )
}

/** Ayn → Settings → Client notifications. */
export function ClientNotifications() {
  const toast = useToast()
  const [events, setEvents] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { observability.platformNotifications().then((r) => { setEvents(r.smsEvents ?? []); setSaved(r.smsEvents ?? []) }).catch((e) => toast.error('Could not load the settings', e.message)) }, [toast])
  const toggle = (id) => setEvents((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const dirty = events && saved && [...events].sort().join() !== [...saved].sort().join()
  const save = async () => {
    setBusy(true)
    try { const r = await observability.savePlatformNotifications({ smsEvents: events }); setSaved(r.smsEvents); setEvents(r.smsEvents); toast.success('Saved for every client') }
    catch (e) { toast.error('Could not save', e.message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-4" data-testid="ayn-client-notifications">
      <p className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}><BellRing className="w-4 h-4" />Email goes wherever it applies; an SMS goes only for the actions ticked here. The SMS account (provider, sender, key) is in Messaging → Default account.</p>
      <ServerIp />
      {events && (
        <div className="grid gap-3 lg:grid-cols-3">
          {SMS_GROUPS.map((g) => (
            <div key={g.title} className="ayn-card p-4 space-y-3">
              <div className="flex items-center gap-2"><g.icon className="w-4 h-4" style={{ color: 'var(--text3)' }} /><b style={{ color: 'var(--text)' }}>{g.title}</b></div>
              {g.items.map((e) => (
                <label key={e.id} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" className="mt-1" checked={events.includes(e.id)} onChange={() => toggle(e.id)} data-event={e.id} />
                  <span>
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text)' }}><MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />SMS · {e.label}</span>
                    {e.hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{e.hint}</span>}
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={busy || !dirty} data-testid="client-notifications-save"
          className="h-9 px-4 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Save className="w-4 h-4" /> Save</button>
        {dirty && <span className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>Not saved yet</span>}
      </div>
    </div>
  )
}
