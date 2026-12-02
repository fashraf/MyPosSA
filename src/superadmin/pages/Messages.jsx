import { useState } from 'react'
import { Mail } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { usePanel } from '../lib'
import { ClientBadge } from '../components/ClientLogo'
import MessagingAccount from '../components/MessagingAccount'
import { Note, Panel, Pill, Segmented, Stamp, StatCard, Table, Tabs } from '../ayn'

const EVENT = { otp: 'Sign-in code', forgot_password: 'Password reset', new_order: 'New order', order_edited: 'Order edited', order_cancelled: 'Order cancelled', order_delivered: 'Order delivered', order_refund: 'Refund', test: 'Test' }
const tone = (s) => (s === 'sent' ? 'ok' : s === 'failed' ? 'bad' : 'neutral')

/** Health → Messaging: how many emails and SMS went out, failed or were skipped, per client; the default account. */
export default function Messages() {
  const [tab, setTab] = useState('overview')
  const [days, setDays] = useState('30')
  const [status, setStatus] = useState('')
  const [channel, setChannel] = useState('')
  const [client, setClient] = useState(null)
  const r = usePanel(() => observability.messages({ days, status: status || undefined, channel: channel || undefined, clientId: client || undefined }), [days, status, channel, client])
  const d = r.data
  const t = d?.totals ?? { email: {}, sms: {}, all: {} }
  return (
    <div className="space-y-4">
      <PageHeader icon={Mail} title="Messaging" description="Email and SMS for every client: how many were sent, failed or skipped, why, and the accounts they send with."
                  actions={<Tabs bare value={tab} onChange={setTab} items={[['overview', 'Overview'], ['log', 'Message log'], ['default', 'Default account']]} />} />

      {tab === 'default' && (
        <>
          <Note tone="info" title="The default account">Clients that are set to "Use the default account" send with this. A client can have its own account on its Messaging tab.</Note>
          <MessagingAccount isDefault load={observability.messagingDefault} save={observability.saveMessagingDefault} test={observability.testMessagingDefault} />
        </>
      )}

      {tab !== 'default' && (
        <>
          <div className="flex flex-wrap gap-2">
            <Segmented value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
            <Segmented value={channel} onChange={setChannel} options={[['', 'Email + SMS'], ['email', 'Email'], ['sms', 'SMS']]} />
            {client && <button onClick={() => setClient(null)} className="h-8 px-3 rounded-lg border text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)' }}>All clients ✕</button>}
          </div>
          {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}
          <div className="ayn-grid">
            <StatCard icon={Mail} label="Emails sent" value={t.email.sent ?? 0} sub={`${t.email.total ?? 0} in all`} tone="ok" onClick={() => { setChannel('email'); setStatus('sent'); setTab('log') }} />
            <StatCard icon={Mail} label="Emails failed" value={t.email.failed ?? 0} tone={t.email.failed ? 'bad' : 'neutral'} onClick={() => { setChannel('email'); setStatus('failed'); setTab('log') }} />
            <StatCard label="SMS sent" value={t.sms.sent ?? 0} sub={`${t.sms.total ?? 0} in all`} tone="ok" onClick={() => { setChannel('sms'); setStatus('sent'); setTab('log') }} />
            <StatCard label="SMS failed / skipped" value={`${t.sms.failed ?? 0} / ${t.sms.skipped ?? 0}`} tone={t.sms.failed ? 'bad' : 'neutral'} onClick={() => { setChannel('sms'); setStatus(''); setTab('log') }} />
          </div>
        </>
      )}

      {tab === 'overview' && (
        <>
          <Panel title="By client" subtitle="Click a client to see only its messages" pad={false}>
            <Table rows={(d?.perClient ?? []).map((x) => ({ ...x, id: x.clientId }))} empty={r.loading ? 'Reading…' : 'No messages in this period.'}
                   onRow={(x) => { setClient(x.clientId); setTab('log') }} columns={[
              ['Client', (x) => <ClientBadge id={x.clientId} name={x.client} size={24} />],
              ['Email sent', (x) => x.email.sent, { align: 'right' }], ['Email failed', (x) => <b style={{ color: x.email.failed ? 'var(--danger)' : undefined }}>{x.email.failed}</b>, { align: 'right' }],
              ['SMS sent', (x) => x.sms.sent, { align: 'right' }], ['SMS failed / skipped', (x) => `${x.sms.failed} / ${x.sms.skipped}`, { align: 'right' }],
              ['Last message', (x) => <Stamp at={x.lastAt} />], ['Last problem', (x) => <span style={{ color: 'var(--text2)' }}>{x.lastFailure ?? '—'}</span>, { max: 360 }],
            ]} />
          </Panel>
          <Panel title="By kind" pad={false}>
            <Table rows={(d?.byEvent ?? []).map((x) => ({ ...x, id: x.event }))} empty="—" columns={[
              ['Kind', (x) => EVENT[x.event] ?? x.event], ['Total', (x) => x.total, { align: 'right' }], ['Failed', (x) => x.failed, { align: 'right' }],
            ]} />
          </Panel>
        </>
      )}

      {tab === 'log' && (
        <Panel pad={false} right={<Segmented value={status} onChange={setStatus} options={[['', 'All'], ['sent', 'Sent'], ['failed', 'Failed'], ['skipped', 'Skipped']]} />}>
          <Table rows={(d?.items ?? []).map((x, i) => ({ ...x, id: i }))} empty={r.loading ? 'Reading…' : 'No messages.'} columns={[
            ['When', (x) => <Stamp at={x.at} />],
            ['Client', (x) => <ClientBadge id={x.clientId} name={x.client} size={24} />],
            ['What', (x) => `${x.channel === 'email' ? 'Email' : 'SMS'} · ${EVENT[x.event] ?? x.event}${x.reference ? ` · ${x.reference}` : ''}`],
            ['To', (x) => <span className="font-mono text-[length:calc(12px*var(--fz))]">{x.recipient}</span>],
            ['Result', (x) => <Pill tone={tone(x.status)}>{x.status}</Pill>],
            ['Details', (x) => <span style={{ color: 'var(--text2)' }}>{x.error ?? (x.status === 'sent' ? `Accepted${x.provider ? ` · ${x.provider}` : ''}` : '')}</span>, { max: 420 }],
          ]} />
        </Panel>
      )}
    </div>
  )
}
