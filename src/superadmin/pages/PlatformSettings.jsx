import { useEffect, useState } from 'react'
import { BellRing, KeyRound, MessageSquare, Save, ShoppingBag, UserPlus } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { useToast } from '../toast'
import { Note } from '../ayn'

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
  { title: 'Orders', icon: ShoppingBag, items: [
    { id: 'new_order', label: 'New online order', hint: 'To the business (its alert mobiles, or the owner\'s mobile).' },
    { id: 'order_events', label: 'Order updates', hint: 'Edited, cancelled, delivered, refunded.' },
  ] },
]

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
      <PageHeader icon={BellRing} title="Client notifications"
        description="Settings that apply to every client. Email goes wherever it applies; an SMS goes only for the actions ticked here." />
      <Note title="The SMS account">The provider, sender and key are set in Messaging → Default account (or a client's own account). Msegat needs this server's static IP registered under Account settings → API.</Note>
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
