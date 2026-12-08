import { useState } from 'react'
import { Mail, MessageSquare } from 'lucide-react'
import { observability } from '../services'
import { usePanel } from '../lib'
import { ClientBadge } from './ClientLogo'
import MessagingForm from './MessagingForm'
import { Note, Panel, Pill, Segmented, Stamp, Table, Tabs } from '../ayn'

export const EVENT = { signup: 'Sign-up code', welcome: 'Welcome', platform_report: 'Platform report', otp: 'Sign-in code', forgot_password: 'Password reset', new_order: 'New order', order_edited: 'Order edited', order_cancelled: 'Order cancelled', order_delivered: 'Order delivered', order_refund: 'Refund', test: 'Test' }
const tone = (s) => (s === 'sent' ? 'ok' : s === 'failed' ? 'bad' : 'neutral')

/**
 * One messaging account (the platform default, or one client's) in two tabs:
 * Configure (email and SMS side by side, save, test) and Log (what went, to whom, and the result).
 */
export default function MessagingAccount({ clientId = null, isDefault = false, hasDefault, load, save, test }) {
  /* A client following the default account sees that account's details (read-only). */
  const loadDefault = isDefault ? undefined : () => observability.messagingDefault().then((d) => (d && (d.smtpHost || d.smsProvider || d.updatedAt) ? d : null))
  const [tab, setTab] = useState('configure')
  return (
    <div className="space-y-4">
      <Tabs bare value={tab} onChange={setTab} items={[['configure', 'Configure'], ['log', 'Log']]} />
      {tab === 'configure'
        ? <MessagingForm isDefault={isDefault} hasDefault={hasDefault} load={load} save={save} test={test} loadDefault={loadDefault} />
        : <MessageLog clientId={clientId} account={isDefault ? 'default' : undefined} />}
    </div>
  )
}

/** Messages sent: filter by channel and result; each row says what went, to whom, and why it failed. */
export function MessageLog({ clientId, account }) {
  const [channel, setChannel] = useState('')
  const [status, setStatus] = useState('')
  const [days, setDays] = useState('30')
  const r = usePanel(() => observability.messages({ days, channel: channel || undefined, status: status || undefined, clientId: clientId || undefined, account }),
    [days, channel, status, clientId, account])
  const items = r.data?.items ?? []
  return (
    <div className="space-y-3">
      {account === 'default' && <Note tone="info" title="Sent with the default account">Messages from every client that uses the default account.</Note>}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={channel} onChange={setChannel} options={[['', 'Email + SMS'], ['email', 'Email'], ['sms', 'SMS']]} />
        <Segmented value={status} onChange={setStatus} options={[['', 'All'], ['sent', 'Sent'], ['failed', 'Failed'], ['skipped', 'Skipped']]} />
        <Segmented value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
      </div>
      {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}
      <Panel pad={false}>
        <Table rows={items.map((x, i) => ({ ...x, id: i }))} empty={r.loading ? 'Reading…' : 'No messages in this period.'} columns={[
          ['When', (x) => <Stamp at={x.at} />],
          ...(clientId ? [] : [['Client', (x) => <ClientBadge id={x.clientId} name={x.client} size={24} />]]),
          ['Channel', (x) => <span className="inline-flex items-center gap-1.5">{x.channel === 'email' ? <Mail className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}{x.channel === 'email' ? 'Email' : 'SMS'}</span>],
          ['What', (x) => <span className="flex flex-col"><span style={{ color: 'var(--text)' }}>{EVENT[x.event] ?? x.event}{x.reference ? ` · ${x.reference}` : ''}</span>{x.subject && <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{x.subject}</span>}</span>, { max: 320 }],
          ['To', (x) => <span className="font-mono text-[length:calc(12px*var(--fz))]" dir="ltr">{x.recipient}</span>],
          ['Result', (x) => <Pill tone={tone(x.status)}>{x.status}</Pill>],
          ['Details', (x) => <span style={{ color: 'var(--text2)' }}>{x.error ?? (x.status === 'sent' ? `Accepted${x.provider ? ` · ${x.provider}` : ''}` : '')}</span>, { max: 380 }],
        ]} />
      </Panel>
    </div>
  )
}
