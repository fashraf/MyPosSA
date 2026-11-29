import { useState } from 'react'
import DateRange from '../components/DateRange'
import { Activity, AlertTriangle, TrendingDown, TrendingUp } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { analyticsService, clientService } from '../services'
import { Async, KpiSkeleton, MiniKpi, PageHeader, Select, Skeleton } from '../components'

import SubNav from '../components/SubNav'
import { num, sar, usePanel } from '../lib'
import DataTable from '../../lib/DataTable'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }
const axis = { fontSize: 11, fill: 'var(--text3)' }
const tip = { contentStyle: { background: 'var(--card)', border: '1px solid var(--border)',
                              borderRadius: 8, fontSize: 12 } }

const NAV = [
  { to: '/superadmin/analytics', end: true, label: 'Platform' },
  { to: '/superadmin/analytics/clients', label: 'Clients' },
]

/** How the platform as a whole is behaving. */
/**
 * What the numbers mean, not only what they are.
 *
 * Each panel leads with a sentence saying what the chart shows about the
 * business. A chart nobody can summarise in a sentence is a chart nobody acts
 * on.
 */
export function PlatformAnalytics() {
  const [range, setRange] = useState('30d')
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const sales = usePanel(() => analyticsService.clientSales(range), [range])
  const revenue = usePanel(() => analyticsService.platformRevenue(range), [range])
  const growth = usePanel(() => clientService.growth(range), [range])
  const clients = usePanel(() => clientService.list(), [])

  const total = (s2) => (s2 ?? []).reduce((n, p2) => n + p2.value, 0)
  const avg = (s2) => ((s2 ?? []).length ? total(s2) / s2.length : 0)

  /* First half against second half, which is the comparison a trend line is
     asking you to make by eye. */
  const trend = (s2) => {
    const list = s2 ?? []
    if (list.length < 4) return null
    const half = Math.floor(list.length / 2)
    const a = list.slice(0, half).reduce((n, p2) => n + p2.value, 0) / half
    const b = list.slice(half).reduce((n, p2) => n + p2.value, 0) / (list.length - half)
    return a ? ((b - a) / a) * 100 : null
  }

  const salesTrend = trend(sales.data?.value)
  const txTrend = trend(sales.data?.volume)
  const ticketTrend = trend(sales.data?.averageTicketH)
  const g = growth.data?.totals

  return (
    <div className="space-y-3">
      <PageHeader
        icon={Activity} title="Analytics"
        description="What the platform and its clients are doing, and which way it is moving."
        filters={
          <DateRange value={range} from={from} to={to}
                       onChange={(k, f2, t2) => { setRange(k); setFrom(f2); setTo(t2) }} />
        }
        strip={
          <Async loading={sales.loading} error={sales.error} onRetry={sales.retry}
                 skeleton={<KpiSkeleton count={4} />}>
            <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
              <MiniKpi label="Transactions" value={total(sales.data?.volume)} format={num}
                       hint={pct(txTrend)} />
              <MiniKpi label="Client sales" value={total(sales.data?.value)} format={sar}
                       hint={pct(salesTrend)} />
              <MiniKpi label="Average ticket" value={avg(sales.data?.averageTicketH)} format={sar}
                       hint={pct(ticketTrend)} />
              <MiniKpi label="Platform MRR" value={avg(revenue.data?.mrr)} format={sar}
                       tone="var(--success)" hint="Our revenue" />
            </div>
          </Async>
        }
      />

      <div className="rounded-xl border" style={CARD}><SubNav items={NAV} /></div>

      {/* The reading, before the charts. */}
      <Async loading={sales.loading || growth.loading} error={sales.error} onRetry={sales.retry}
             skeleton={<Skeleton rows={3} />}>
        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          <Insight
            tone={salesTrend >= 0 ? 'good' : 'bad'}
            title={salesTrend >= 0 ? 'Clients are selling more' : 'Clients are selling less'}
            body={`Takings in the second half of this period ran ${Math.abs(salesTrend ?? 0).toFixed(0)}% ${
              salesTrend >= 0 ? 'above' : 'below'} the first half.`}
          />
          <Insight
            /* Volume and value moving apart is the interesting case: more sales
               of smaller baskets is a different business from fewer, larger
               ones, and the two charts alone will not say so. */
            tone={ticketTrend >= 0 ? 'good' : 'warn'}
            title={ticketTrend >= 0 ? 'Baskets are getting bigger' : 'Baskets are getting smaller'}
            body={txTrend > 0 && ticketTrend < 0
              ? 'More transactions, each worth less — volume is carrying the growth.'
              : txTrend < 0 && ticketTrend > 0
                ? 'Fewer transactions, each worth more — value is carrying it.'
                : 'Volume and ticket size are moving the same way.'}
          />
          <Insight
            tone={(g?.net ?? 0) > 0 ? 'good' : 'bad'}
            title={`Net ${(g?.net ?? 0) >= 0 ? 'growth' : 'loss'} of ${Math.abs(g?.net ?? 0)} clients`}
            body={`${num(g?.created)} joined, ${num(g?.churned)} left, ${num(g?.suspended)} suspended.`}
          />
        </div>
      </Async>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))' }}>
        <Panel title="Transaction volume" subtitle="How many sales clients put through.">
          <Async loading={sales.loading} error={sales.error} onRetry={sales.retry}
                 skeleton={<Skeleton rows={5} />}>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={sales.data?.volume ?? []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={axis} /><YAxis tick={axis} />
                <Tooltip {...tip} formatter={(v) => [num(v), 'Transactions']} />
                <Bar dataKey="value" fill="var(--primary)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Async>
        </Panel>

        <Panel title="Average ticket" subtitle="What one sale is worth, on average.">
          <Async loading={sales.loading} error={sales.error} onRetry={sales.retry}
                 skeleton={<Skeleton rows={5} />}>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={sales.data?.averageTicketH ?? []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={axis} />
                <YAxis tick={axis} tickFormatter={(v) => `${Math.round(v / 100)}`} />
                <Tooltip {...tip} formatter={(v) => [sar(v), 'Average']} />
                <Line dataKey="value" stroke="var(--cyan)" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </Async>
        </Panel>

        <Panel title="Clients joining and leaving" subtitle="Net movement over the period.">
          <Async loading={growth.loading} error={growth.error} onRetry={growth.retry}
                 skeleton={<Skeleton rows={5} />}>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={growth.data?.series ?? []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={axis} /><YAxis tick={axis} allowDecimals={false} />
                <Tooltip {...tip} />
                <Area dataKey="created" name="Joined" stroke="var(--success)"
                      fill="var(--success)" fillOpacity={0.14} />
                <Area dataKey="churned" name="Left" stroke="var(--danger)"
                      fill="var(--danger)" fillOpacity={0.14} />
              </AreaChart>
            </ResponsiveContainer>
          </Async>
        </Panel>

        {/* Where the money comes from, which a time series does not show. */}
        <Panel title="Where the sales come from" subtitle="By business type, this period.">
          <Async loading={clients.loading} error={clients.error} onRetry={clients.retry}
                 skeleton={<Skeleton rows={5} />}>
            <ByType clients={clients.data ?? []} />
          </Async>
        </Panel>
      </div>
    </div>
  )
}

const pct = (v) => (v == null ? undefined
  : `${v >= 0 ? '+' : ''}${v.toFixed(0)}% vs first half`)

function Insight({ tone, title, body }) {
  const colour = tone === 'good' ? 'var(--success)'
               : tone === 'bad' ? 'var(--danger)' : 'var(--warning)'
  const Icon = tone === 'good' ? TrendingUp : tone === 'bad' ? TrendingDown : AlertTriangle

  return (
    <div className="rounded-xl border px-3.5 py-3 flex items-start gap-2.5"
         style={{ ...CARD, borderInlineStart: `2px solid ${colour}` }}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: colour }} />
      <div>
        <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>{title}</p>
        <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{body}</p>
      </div>
    </div>
  )
}

/** Sales by business type, largest first, as a share of the whole. */
function ByType({ clients }) {
  const byType = {}
  for (const c of clients) {
    const k = c.businessType ?? 'Other'
    byType[k] = (byType[k] ?? 0) + c.salesH
  }

  const rows = Object.entries(byType).sort(([, a], [, b]) => b - a).slice(0, 7)
  const top = rows[0]?.[1] ?? 1
  const all = Object.values(byType).reduce((n, v) => n + v, 0) || 1

  return (
    <div className="space-y-2">
      {rows.map(([type, value]) => (
        <div key={type}>
          <div className="flex items-baseline gap-2">
            <span className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text2)' }}>{type}</span>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>
              {sar(value)}
            </span>
            <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0 w-9 text-right"
                  style={{ color: 'var(--text3)' }}>
              {Math.round((value / all) * 100)}%
            </span>
          </div>
          <div className="h-1 rounded-full mt-1" style={{ background: 'var(--bg3)' }}>
            <div className="h-full rounded-full"
                 style={{ width: `${(value / top) * 100}%`, background: 'var(--primary)' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The same measures, per client, so the outliers are visible. */
export function ClientAnalytics() {
  const clients = usePanel(() => clientService.list(), [])
  const rows = (clients.data ?? []).map((c) => ({
    ...c,
    /* Derived here rather than stored: an average that disagrees with the two
       figures it comes from is worse than no average. */
    averageTicketH: c.transactions ? Math.round(c.salesH / c.transactions) : 0,
    offline: c.devices - c.devicesOnline,
  }))

  return (
    <div className="space-y-5">
      <PageHeader icon={Activity} title="Analytics" description="How the platform and its clients are behaving." />
      <div className="rounded-xl border" style={CARD}><SubNav items={NAV} /></div>

      <Async loading={clients.loading} error={clients.error} onRetry={clients.retry}
             skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={8} columns={6} /></div>}>
        <div className="rounded-xl border" style={CARD}>
          <DataTable rows={rows} pageSize={25}
            initialSort={{ key: 'salesH', dir: 'desc' }}
            searchKeys={['name', 'id', 'plan', 'region', 'industry']}
            filters={[{ key: 'plan', label: 'Plan' }, { key: 'region', label: 'Region' },
                      { key: 'industry', label: 'Industry' }]}
            columns={[
              { key: 'name', label: 'Client' },
              { key: 'plan', label: 'Plan', dim: true },
              { key: 'industry', label: 'Industry', dim: true },
              { key: 'transactions', label: 'Transactions', align: 'right',
                render: (c) => num(c.transactions) },
              { key: 'salesH', label: 'Sales', align: 'right', render: (c) => sar(c.salesH) },
              { key: 'averageTicketH', label: 'Avg ticket', align: 'right',
                render: (c) => sar(c.averageTicketH) },
              { key: 'devices', label: 'POS', align: 'right',
                render: (c) => `${c.devicesOnline}/${c.devices}` },
              { key: 'mrrH', label: 'MRR', align: 'right', render: (c) => sar(c.mrrH) },
            ]} />
        </div>
      </Async>
    </div>
  )
}

function Panel({ title, subtitle, children }) {
  return (
    <div className="rounded-xl border" style={CARD}>
      <div className="px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)' }}>
        <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
            style={{ color: 'var(--text)' }}>{title}</h3>
        {subtitle && <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{subtitle}</p>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}
