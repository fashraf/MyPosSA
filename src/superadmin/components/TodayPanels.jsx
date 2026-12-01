import { useState } from 'react'
import { AlertTriangle, LogIn, Mail, ShoppingBag, UserPlus, Building2, XCircle } from 'lucide-react'
import { observability } from '../services'
import { sar } from '../lib'
import { ClientBadge } from './ClientLogo'
import { Note, Panel, Pill, Segmented, Stamp, Table, num } from '../ayn'
import { useData } from '../pages/Ops'

const KIND = {
  login: { label: 'Sign-in', tone: 'neutral', icon: LogIn },
  order: { label: 'Order', tone: 'ok', icon: ShoppingBag },
  void: { label: 'Cancelled', tone: 'warn', icon: XCircle },
  user: { label: 'New user', tone: 'info', icon: UserPlus },
  error: { label: 'Error', tone: 'bad', icon: AlertTriangle },
  message: { label: 'Message', tone: 'neutral', icon: Mail },
  messageFailed: { label: 'Message failed', tone: 'bad', icon: Mail },
  client: { label: 'New client', tone: 'info', icon: Building2 },
}
const clock = (at) => (at ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—')
const FILTERS = [['', 'All'], ['login', 'Sign-ins'], ['order', 'Orders'], ['user', 'New users'], ['error', 'Errors'], ['message', 'Messages']]
const matches = (f, kind) => !f || kind === f || (f === 'order' && kind === 'void') || (f === 'message' && kind === 'messageFailed')

/** Overview → Today: who signed in today (and when), and everything that happened today across the clients. */
export default function TodayPanels({ clientId }) {
  const today = useData(() => observability.today(clientId), [clientId])
  const [filter, setFilter] = useState('')
  const [moreLogins, setMoreLogins] = useState(false)
  const [moreFeed, setMoreFeed] = useState(false)
  const d = today.data
  const t = d?.totals ?? {}
  const chips = [
    ['Sign-ins', `${num(t.logins ?? 0)}`, `${num(t.people ?? 0)} people`, 'login'],
    ['Orders', num(t.orders ?? 0), sar(t.salesH ?? 0), 'order'],
    ['New users', num(t.newUsers ?? 0), t.newClients ? `${t.newClients} new client(s)` : 'No new clients', 'user'],
    ['Errors', num(t.errors ?? 0), `${num(t.failedLogins ?? 0)} failed sign-ins`, 'error'],
    ['Messages', num(t.messages ?? 0), `${num(t.failedMessages ?? 0)} failed`, 'message'],
  ]
  const feed = (d?.feed ?? []).filter((f) => matches(filter, f.kind))
  return (
    <div className="space-y-3">
      {today.error && <Note tone="bad" title="Could not read today">{today.error}</Note>}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {chips.map(([label, value, sub, kind]) => {
          const bad = (kind === 'error' && t.errors) || (kind === 'message' && t.failedMessages)
          return (
            <button key={label} type="button" onClick={() => setFilter(filter === kind ? '' : kind)}
                    className="ayn-card p-3 text-start transition-colors hover:bg-black/[.02]"
                    style={{ outline: filter === kind ? '2px solid var(--primary)' : undefined }}>
              <span className="block text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider" style={{ color: 'var(--text3)' }}>Today · {label}</span>
              <span className="block mt-1 text-[length:calc(20px*var(--fz))] font-semibold tabular-nums" style={{ color: bad ? 'var(--danger)' : 'var(--text)' }}>{value}</span>
              <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{sub}</span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Who signed in today" subtitle={d ? `${num(t.people ?? 0)} people · ${d.day}` : 'Reading…'} pad={false}>
          <Table pageSize={25} rows={(d?.logins ?? []).slice(0, moreLogins ? undefined : 10).map((l) => ({ ...l, id: `${l.clientId}:${l.login}` }))} empty={today.busy ? 'Reading…' : 'Nobody has signed in today.'}
            columns={[
              ['Person', (l) => <span className="flex flex-col"><b style={{ color: 'var(--text)' }}>{l.name}</b><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }} dir="ltr">{l.login}</span></span>],
              ...(clientId ? [] : [['Client', (l) => <ClientBadge id={l.clientId} name={l.client} size={22} />]]),
              ['Role', (l) => (l.role ?? '—').replace('rol_', '')],
              ['Last sign-in', (l) => <span className="flex flex-col"><Stamp at={l.last} /><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{l.count > 1 ? `${num(l.count)} times · first ${clock(l.first)}` : 'Once today'}</span></span>],
            ]} />
          {(d?.logins?.length ?? 0) > 10 && <ShowMore open={moreLogins} total={(d?.logins?.length ?? 0)} onClick={() => setMoreLogins((v) => !v)} />}
        </Panel>

        <Panel title="Today's activity" subtitle="Sign-ins, orders, new users, errors and messages, newest first" pad={false}
               right={<Segmented value={filter} onChange={setFilter} options={FILTERS} />}>
          <Table pageSize={25} rows={feed.slice(0, moreFeed ? undefined : 10).map((f, i) => ({ ...f, id: i }))} empty={today.busy ? 'Reading…' : 'Nothing yet today.'}
            columns={[
              ['When', (f) => <Stamp at={f.at} />],
              ['What', (f) => { const k = KIND[f.kind] ?? KIND.message; const Icon = k.icon; return <Pill tone={k.tone}><Icon className="w-3 h-3 inline -mt-0.5 me-1" />{k.label}</Pill> }],
              ['Details', (f) => <span className="flex flex-col"><span style={{ color: 'var(--text)' }}>{f.title}</span>{f.detail && <span className="text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{f.detail}</span>}</span>, { max: 360 }],
              ...(clientId ? [] : [['Client', (f) => <ClientBadge id={f.clientId} name={f.client} size={22} />]]),
            ]} />
          {feed.length > 10 && <ShowMore open={moreFeed} total={feed.length} onClick={() => setMoreFeed((v) => !v)} />}
        </Panel>
      </div>
    </div>
  )
}

function ShowMore({ open, total, onClick }) {
  return (
    <button type="button" onClick={onClick} className="w-full py-2.5 text-[length:calc(12px*var(--fz))] font-medium border-t hover:bg-black/[.02]"
            style={{ borderColor: 'var(--border)', color: 'var(--text2)' }}>
      {open ? 'Show the latest 10 only' : `Show more (${total})`}
    </button>
  )
}
