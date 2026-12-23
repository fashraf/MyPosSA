import { useEffect, useState } from 'react'
import { ClientBadge } from '../components/ClientLogo'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, CreditCard, Gauge as GaugeIcon, LogIn, ShoppingBag, Users2 } from 'lucide-react'
import TodayPanels from '../components/TodayPanels'
import ServerDetails from '../components/ServerDetails'
import { billing, clientService, observability } from '../services'
import { PageHeader } from '../components'
import SearchSelect from '../components/SearchSelect'
import { sar } from '../lib'
import { Gauge, Note, Panel, Pill, Stamp, StatCard, Table, ago, num } from '../ayn'
import { Refresh, TrendCards, useData } from './Ops'

/**
 * The first screen: how the server is, the last sign-in and order, anything critical, today against yesterday,
 * who needs attention and what clients just did. The client filter narrows every panel to one client.
 */
export default function Overview() {
  const navigate = useNavigate()
  const [clientId, setClientId] = useState(null)
  const [clients, setClients] = useState([])
  useEffect(() => { clientService.list().then(setClients).catch(() => setClients([])) }, [])
  const pulse = useData(() => observability.pulse(clientId), [clientId], 60000)
  const attention = useData(() => clientService.needingAttention(), [], 120000)
  const activity = useData(() => observability.clientActivity(clientId), [clientId], 60000)
  const pay = useData(() => billing.report(7), [], 120000)
  const server = useData(() => observability.serverDetails(), [], 600000)
  const p = pay.data
  const d = pulse.data
  const reload = () => { pulse.reload(); attention.reload(); activity.reload() }

  return (
    <div className="space-y-4">
      <PageHeader icon={GaugeIcon} title="Overview" description="The server, the last sign-in and order, anything critical, and today against yesterday."
        actions={
          <div className="flex items-center gap-2">
            <div style={{ width: 200 }}>
              <SearchSelect value={clientId} onChange={(v) => setClientId(v ?? null)} placeholder="All clients" clearable
                            options={clients.map((c) => ({ value: c.id, label: c.name }))} />
            </div>
            <Refresh busy={pulse.busy} onClick={reload} />
          </div>} />

      {pulse.error && <Note tone="bad" title="Could not load">{pulse.error}</Note>}

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="Server load" subtitle={d ? `Read ${ago(d.at)} · ${d.load.requestsLastMinute ?? 0} requests in the last minute` : 'Reading…'}
               right={<Link to="/superadmin/platform/usage" className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>Usage →</Link>}>
          <Link to="/superadmin/platform/usage" title="Open usage and server load" className="grid grid-cols-2 md:grid-cols-4 gap-2 rounded-xl hover:bg-black/[.02]">
            <Gauge label="CPU" value={d?.load.cpuPct} />
            <Gauge label="Memory" value={d?.load.memoryPct} warn={75} bad={90} />
            <Gauge label="Disk used" value={d?.load.diskUsedPct} warn={80} bad={92} />
            <Gauge label="DB connections" value={d?.load.dbConnections == null || d.load.dbConnections < 0 ? null : Math.min(100, d.load.dbConnections)} suffix="" warn={60} bad={85} />
          </Link>
          <ServerDetails data={server.data} />
        </Panel>

        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard icon={ShoppingBag} label="Last order" to="/superadmin/orders/speed" value={d?.lastOrder ? sar(d.lastOrder.totalH) : '—'}
                    sub={d?.lastOrder ? <span className="flex flex-col"><span style={{ color: 'var(--text2)' }}>{d.lastOrder.client} · invoice {d.lastOrder.invoiceNo}</span><Stamp at={d.lastOrder.at} /></span> : 'No orders yet'} />
          <StatCard icon={LogIn} label="Last sign-in" to="/superadmin/platform/users" value={d?.lastLogin?.user ?? '—'}
                    sub={d?.lastLogin ? <span className="flex flex-col"><span style={{ color: 'var(--text2)' }}>{d.lastLogin.client}</span><Stamp at={d.lastLogin.at} /></span> : 'Nobody today'} />
          <StatCard icon={Users2} label="Today" to="/superadmin/calendar" value={`${num(d?.ordersToday ?? 0)} orders`} sub={`${sar(d?.salesTodayH ?? 0)} · ${num(d?.usersSignedInToday ?? 0)} people signed in`} />
          <StatCard icon={d?.critical?.length ? AlertTriangle : CheckCircle2} label="Critical" value={num(d?.critical?.length ?? 0)}
                    tone={d?.critical?.length ? 'bad' : 'ok'} alert={d?.critical?.length ? d.critical.map((c) => c.text).join('\n') : null}
                    sub={d?.critical?.length ? d.critical[0].text : 'No database or API failures'} />
          {/* Subscription payments, last 7 days: done, processing, failed; red when one needs a look. */}
          <div className="sm:col-span-2" data-testid="overview-payments">
            <StatCard icon={CreditCard} label="Subscription payments · 7 days" to="/superadmin/billing/invoices"
                      tone={p?.attention?.length ? 'bad' : 'ok'}
                      value={p ? `${num(p.paid.count)} paid · ${sar(p.paid.amountH)}` : '—'}
                      sub={p ? `${num(p.processing.count)} processing · ${num(p.failed.count)} failed · ${num(p.cancelled.count)} cancelled${p.attention.length ? ` · ${p.attention.length} need a look: ${p.attention[0].reason} (${p.attention[0].sideName})` : ''}${p.mode !== 'live' ? ' · TEST mode' : ''}` : 'Loading…'} />
          </div>
        </div>
      </div>

      <TodayPanels clientId={clientId} />

      <TrendCards clientId={clientId} />

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Clients needing attention" subtitle="Each with the reason" pad={false}
               right={<Link to="/superadmin/clients" className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>All clients →</Link>}>
          <Table pageSize={10} rows={(attention.data ?? []).filter((c) => !clientId || c.id === clientId)} empty="No client needs attention." onRow={(c) => navigate(`/superadmin/clients/${c.id}`)}
            columns={[
              ['Client', (c) => <Link to={`/superadmin/clients/${c.id}`} className="hover:underline"><ClientBadge id={c.id} name={c.name} size={28} nameClass="font-medium" /></Link>],
              ['Why', (c) => <span title={c.otherIssues?.join('\n') || undefined}>{c.issue}{c.otherIssues?.length ? ` (+${c.otherIssues.length})` : ''}</span>],
              ['Priority', (c) => <Pill tone={c.priority === 'high' ? 'bad' : 'warn'}>{c.priority}</Pill>],
            ]} />
        </Panel>
        <Panel title="Recent activity" subtitle="The last 10 things people did (sign-ins, sales, changes). Background syncing is not shown." pad={false}
               right={<Link to="/superadmin/audit/activity" className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>All →</Link>}>
          <Table pageSize={10} rows={(activity.data?.items ?? []).slice(0, 10).map((a, i) => ({ ...a, id: i }))} empty="No activity yet."
            columns={[
              ['When', (a) => <span title={a.at}>{ago(a.at)}</span>],
              ['Client', (a) => a.client],
              ['Who', (a) => a.user ?? '—'],
              ['What', (a) => <Pill tone={a.result !== 'success' || a.action === 'LOGIN_FAILED' ? 'bad' : /VOID|DELETE/.test(a.action) ? 'warn' : 'neutral'}>{a.what ?? a.action.replaceAll('_', ' ').toLowerCase()}</Pill>],
              ['Area', (a) => a.module],
            ]} />
        </Panel>
      </div>
      {d?.openSessions != null && <p className="text-[length:calc(11.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--text3)' }}><Clock className="w-3.5 h-3.5" /> {d.openSessions} session(s) open right now · <Link to="/superadmin/sessions" className="underline">Sessions</Link></p>}
    </div>
  )
}
