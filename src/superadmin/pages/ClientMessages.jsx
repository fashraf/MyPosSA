import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, Mail, MessageSquare, Search, Send, XCircle } from 'lucide-react'
import { PageHeader } from '../components'
import SearchSelect from '../components/SearchSelect'
import { clientService, observability } from '../services'
import { usePanel } from '../lib'
import { ClientBadge } from '../components/ClientLogo'
import { EVENT } from '../components/MessagingAccount'
import { Heading, Note, Panel, Pill, Segmented, Stamp, StatCard, Table } from '../ayn'

const tone = (s) => (s === 'sent' ? 'ok' : s === 'failed' ? 'bad' : 'neutral')
const ms = (v) => (v == null ? '—' : v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`)

/**
 * Client audit → Emails & SMS: every message a client sent (sign-in codes, password resets, order messages, tests),
 * with filters, how fast they went, why the failed ones failed, and which account the client sends with.
 */
export default function ClientMessages() {
  const clients = usePanel(() => clientService.list(), [])
  const [clientId, setClientId] = useState(null)
  const [days, setDays] = useState('7')
  const [channel, setChannel] = useState('')
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t) }, [text])

  const r = usePanel(() => observability.messages({ days, channel: channel || undefined, status: status || undefined, kind: kind || undefined, q: q || undefined, clientId: clientId || undefined, take: 1000 }),
    [days, channel, status, kind, q, clientId])
  const setup = usePanel(() => (clientId ? observability.clientMessaging(clientId) : Promise.resolve(null)), [clientId])
  const d = r.data
  const m = d?.matched ?? {}
  const options = useMemo(() => (clients.data ?? []).map((c) => ({ value: c.id, label: c.name, sub: c.id })), [clients.data])
  const p = setup.data?.profile

  return (
    <div className="space-y-4">
      <PageHeader icon={Send} title="Emails & SMS" description="Every message clients sent: sign-in codes, password resets, order messages and tests — with the result, the speed and the reason for each failure." />

      <div className="ayn-card p-4 grid gap-3" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,3fr)' }}>
        <SearchSelect label="Client" value={clientId} onChange={setClientId} options={options} placeholder="All clients" />
        <label className="block">
          <span className="block mb-1 text-[length:calc(11.5px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Search</span>
          <span className="flex items-center gap-2 h-9 px-3 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
            <Search className="w-4 h-4" style={{ color: 'var(--text3)' }} />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Email, mobile, subject, order number or error" className="flex-1 bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]" />
          </span>
        </label>
        <div className="flex flex-wrap gap-2" style={{ gridColumn: '1 / -1' }}>
          <Segmented value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
          <Segmented value={channel} onChange={setChannel} options={[['', 'Email + SMS'], ['email', 'Email'], ['sms', 'SMS']]} />
          <Segmented value={status} onChange={setStatus} options={[['', 'All results'], ['sent', 'Sent'], ['failed', 'Failed'], ['skipped', 'Skipped']]} />
          <Segmented value={kind} onChange={setKind} options={[['', 'All kinds'], ['otp', 'Sign-in code'], ['forgot_password', 'Password reset'], ['new_order', 'Orders'], ['test', 'Tests']]} />
        </div>
      </div>

      {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}

      <div className="ayn-grid">
        <StatCard icon={Send} label="Messages" value={m.total ?? 0} sub="match the filters" />
        <StatCard icon={CheckCircle2} label="Sent" value={m.sent ?? 0} tone="ok" sub={m.total ? `${Math.round(100 * (m.sent ?? 0) / m.total)}% delivered to the provider` : undefined} onClick={() => setStatus('sent')} />
        <StatCard icon={XCircle} label="Failed" value={m.failed ?? 0} tone={m.failed ? 'bad' : 'neutral'} onClick={() => setStatus('failed')} />
        <StatCard icon={AlertTriangle} label="Skipped" value={m.skipped ?? 0} tone={m.skipped ? 'warn' : 'neutral'} sub="not set up / switched off" onClick={() => setStatus('skipped')} />
        <StatCard icon={Clock} label="Typical send time" value={ms(d?.speed?.medianMs)} sub={`slowest ${ms(d?.speed?.slowestMs)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Why messages failed" subtitle="Grouped by reason, most common first">
          {(d?.reasons ?? []).length === 0
            ? <p style={{ color: 'var(--text3)' }}>{r.loading ? 'Reading…' : 'Nothing failed in this period.'}</p>
            : <dl className="ayn-dl">{d.reasons.map((x) => (
                <div key={x.reason}><dt style={{ color: 'var(--text)' }}>{x.channel === 'sms' ? 'SMS · ' : 'Email · '}{x.reason}</dt><dd>{x.count}×</dd></div>))}</dl>}
        </Panel>
        <Panel title="Good to know" subtitle={clientId ? 'How this client sends' : 'How sending works'}>
          {clientId && p ? (
            <dl className="ayn-dl">
              <div><dt>Account</dt><dd>{p.useDefault ? 'Platform default account' : 'Its own account'}</dd></div>
              {!p.useDefault && <div><dt>Email</dt><dd>{p.emailEnabled ? `On · ${p.smtpHost ?? '—'} · from ${p.fromEmail ?? '—'}` : 'Off'}</dd></div>}
              {!p.useDefault && <div><dt>SMS</dt><dd>{p.smsEnabled ? `On · ${p.smsProvider} · ${p.smsSender ?? '—'}` : 'Off'}</dd></div>}
              <div><dt>Change it</dt><dd><Link to={`/superadmin/clients/${clientId}`} className="underline">Client → Messaging</Link></dd></div>
            </dl>
          ) : (
            <ul className="list-disc ps-4 space-y-1 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              <li>A code is only sent after the account is found and the password is right; it goes to the address on record, never to what was typed.</li>
              <li>Codes are valid for 10 minutes. "Sent" means the mail or SMS provider accepted it; spam folders are outside our view.</li>
              <li>"Skipped" means email or SMS is switched off or not fully set up for that client.</li>
              <li>Each client uses the default account unless it has its own (Client → Messaging).</li>
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Message log" subtitle="Open a row for the full detail" pad={false}>
        <Table pageSize={25} rows={(d?.items ?? []).map((x, i) => ({ ...x, id: i }))} empty={r.loading ? 'Reading…' : 'No messages match.'}
          expand={(x) => (
            <div className="ayn-card p-4 max-w-3xl">
              <Heading>Message detail</Heading>
              <dl className="ayn-dl">
                <div><dt>Kind</dt><dd>{x.channel === 'email' ? 'Email' : 'SMS'} · {EVENT[x.event] ?? x.event}</dd></div>
                <div><dt>To</dt><dd dir="ltr">{x.recipient}</dd></div>
                {x.subject && <div><dt>Subject</dt><dd>{x.subject}</dd></div>}
                {x.reference && <div><dt>For</dt><dd dir="ltr">{x.reference}</dd></div>}
                <div><dt>Result</dt><dd>{x.status}</dd></div>
                {x.error && <div><dt>Reason</dt><dd style={{ color: 'var(--danger)' }}>{x.error}</dd></div>}
                <div><dt>Sent with</dt><dd>{x.provider ?? '—'}</dd></div>
                {x.providerId && <div><dt>Provider reference</dt><dd className="font-mono">{x.providerId}</dd></div>}
                <div><dt>Took</dt><dd>{ms(x.durationMs)}</dd></div>
                <div><dt>When</dt><dd><Stamp at={x.at} /></dd></div>
              </dl>
            </div>
          )}
          columns={[
            ['When', (x) => <Stamp at={x.at} />],
            ...(clientId ? [] : [['Client', (x) => <ClientBadge id={x.clientId} name={x.client} size={22} />]]),
            ['Channel', (x) => <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text)' }}>{x.channel === 'email' ? <Mail className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}{x.channel === 'email' ? 'Email' : 'SMS'}</span>],
            ['What', (x) => <span style={{ color: 'var(--text)' }}>{EVENT[x.event] ?? x.event}</span>],
            ['To', (x) => <span dir="ltr" className="font-mono text-[length:calc(12px*var(--fz))]">{x.recipient}</span>],
            ['Result', (x) => <Pill tone={tone(x.status)}>{x.status}</Pill>],
            ['Took', (x) => ms(x.durationMs), { align: 'right' }],
            ['Reason', (x) => <span style={{ color: x.error ? 'var(--danger)' : 'var(--text3)' }}>{x.error ?? '—'}</span>, { max: 340 }],
          ]} />
      </Panel>
    </div>
  )
}
