import { useState } from 'react'
import { Mail } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { usePanel } from '../lib'
import { ClientBadge } from '../components/ClientLogo'
import { Note, Panel, Pill, Segmented, Stamp, StatCard, Table } from '../ayn'

/** Every email and SMS sent by every client: what, to whom, whether it went, and why not. */
export default function Messages() {
  const [status, setStatus] = useState('')
  const r = usePanel(() => observability.messages(status || undefined), [status])
  const d = r.data
  return (
    <div className="space-y-4">
      <PageHeader icon={Mail} title="Messages" description="Every email and SMS sent by clients — sign-in codes, password resets, new-order alerts — with the reason when one failed."
                  actions={<Segmented value={status} onChange={setStatus} options={[['', 'All'], ['failed', 'Failed'], ['sent', 'Sent'], ['skipped', 'Skipped']]} />} />
      {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}
      {d && (
        <div className="ayn-grid">
          <StatCard label="Sent" value={d.totals.sent} tone="ok" onClick={() => setStatus('sent')} />
          <StatCard label="Failed" value={d.totals.failed} tone={d.totals.failed ? 'bad' : 'neutral'} onClick={() => setStatus('failed')} />
          <StatCard label="Skipped" value={d.totals.skipped} sub="No SMS provider yet" onClick={() => setStatus('skipped')} />
        </div>
      )}
      <Panel pad={false}>
        <Table rows={(d?.items ?? []).map((x, i) => ({ ...x, id: i }))} empty={r.loading ? 'Reading…' : 'No messages yet.'} columns={[
          ['When', (x) => <Stamp at={x.at} />],
          ['Client', (x) => <ClientBadge id={x.clientId} name={x.client} size={24} />],
          ['What', (x) => `${x.channel === 'email' ? 'Email' : 'SMS'} · ${({ otp: 'Sign-in code', forgot_password: 'Forgot password', new_order: 'New order', test: 'Test' })[x.event] ?? x.event}`],
          ['To', (x) => <span className="font-mono text-[length:calc(12px*var(--fz))]">{x.recipient}</span>],
          ['Result', (x) => <Pill tone={x.status === 'sent' ? 'ok' : x.status === 'failed' ? 'bad' : 'neutral'}>{x.status}</Pill>],
          ['Why', (x) => <span style={{ color: 'var(--text2)' }}>{x.error ?? (x.status === 'sent' ? 'Accepted by the email service' : '')}</span>, { max: 420 }],
        ]} />
      </Panel>
    </div>
  )
}
