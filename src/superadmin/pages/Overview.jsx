import { useCallback, useEffect, useState } from 'react'
import DateRange from '../components/DateRange'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, Gauge } from 'lucide-react'
import { clientService, superAdminService, observability } from '../services'
import { USE_MOCKS } from '../../lib/env'
import {
  Async, ChartCard, FilterBar, Freshness, KpiSkeleton, MiniKpi, PageHeader, Select, StatusBadge,
} from '../components'
import SearchSelect from '../components/SearchSelect'


const sar = (h) => {
  const v = (h ?? 0) / 100
  if (v >= 1e6) return `SAR ${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `SAR ${Math.round(v / 1e3)}K`
  return `SAR ${v.toFixed(0)}`
}
const num = (n) => (n ?? 0).toLocaleString('en')
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min`
  if (m < 1440) return `${Math.round(m / 60)} h`
  return `${Math.round(m / 1440)} d`
}

/** One hook for every panel, so each gets its own loading and error state. */
function usePanel(fn, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null })

  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then((data) => setState({ loading: false, error: null, data }))
        .catch((error) => setState({ loading: false, error, data: null }))
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { run() }, [run])
  return { ...state, retry: run }
}

export default function Overview() {
  const [range, setRange] = useState('today')
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const [scope, setScope] = useState('all')
  const [region, setRegion] = useState('all')

  const kpis = usePanel(() => superAdminService.overview(range), [range])
  const attention = usePanel(() => clientService.needingAttention(), [])
  /* What clients did (sales, sign-ins, changes) — from each client's own audit trail. In the demo, Ayn's own events. */
  const activity = usePanel(() => (USE_MOCKS ? superAdminService.activity(10)
    : observability.clientActivity().then((d) => d.items.slice(0, 12).map((a, i) => ({
      id: `${a.clientId}-${i}`, at: a.at, clientId: a.clientId, clientName: a.client,
      label: `${a.user ?? 'Someone'} · ${a.action.replaceAll('_', ' ').toLowerCase()}`,
      detail: [a.module, a.entity && a.entityId ? `${a.entity} #${a.entityId}` : null].filter(Boolean).join(' · '),
      severity: a.result !== 'success' ? 'warning' : 'info',
    })))), [])

  const k = kpis.data ?? {}

  return (
    <div className="space-y-3">
      <PageHeader
        icon={Gauge}
        title="Platform Overview"
        description="Health, growth and activity across the platform."
        actions={<Freshness at={kpis.data ? Date.now() : null}
                            onRefresh={kpis.retry} busy={kpis.loading} />}
        filters={
          <FilterBar>
            <DateRange value={range} from={from} to={to}
                       onChange={(k, f2, t2) => { setRange(k); setFrom(f2); setTo(t2) }} />
            <div style={{ width: 150 }}>
              <SearchSelect value={scope === 'all' ? null : scope} onChange={(v) => setScope(v ?? 'all')}
                            placeholder="All clients"
                            options={[{ value: 'active', label: 'Active' },
                                      { value: 'trial', label: 'Trial' },
                                      { value: 'suspended', label: 'Suspended' }]} />
            </div>
            <div style={{ width: 150 }}>
              <SearchSelect value={region === 'all' ? null : region} onChange={(v) => setRegion(v ?? 'all')}
                            placeholder="All regions"
                            options={['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'Tabuk', 'Abha']
                              .map((r) => ({ value: r, label: r }))} />
            </div>
          </FilterBar>
        }
        strip={
          <Async loading={kpis.loading} error={kpis.error} onRetry={kpis.retry}
                 skeleton={<KpiSkeleton count={12} />}>
            {/* Twelve figures in four columns, beside the heading rather than
                below it — the space under a title is the most expensive on the
                page. */}
            <div className="grid gap-1.5"
                 style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
              <MiniKpi label="Total clients" value={k.clients?.total} previous={k.clients?.previous}
                       format={num} to="/superadmin/clients" />
              <MiniKpi label="Active" value={k.active?.total} previous={k.active?.previous}
                       format={num} tone="var(--success)" to="/superadmin/clients?status=active" />
              <MiniKpi label="Trial" value={k.trial?.total} previous={k.trial?.previous}
                       format={num} tone="var(--cyan)" to="/superadmin/clients?status=trial" />
              <MiniKpi label="Suspended" value={k.suspended?.total} previous={k.suspended?.previous}
                       format={num} invert tone="var(--danger)" to="/superadmin/clients?status=suspended" />

              <MiniKpi label="Active POS" value={k.devices?.total} previous={k.devices?.previous}
                       format={num} to="/superadmin/platform/devices" />
              <MiniKpi label="Online POS" value={k.devicesOnline?.total} previous={k.devicesOnline?.previous}
                       format={num} tone="var(--success)" to="/superadmin/platform/devices"
                       hint={k.devices?.total
                         ? `${Math.round((k.devicesOnline?.total / k.devices.total) * 100)}% of fleet` : undefined} />
              <MiniKpi label="Transactions" value={k.transactions?.total} previous={k.transactions?.previous}
                       format={num} to="/superadmin/analytics" />
              <MiniKpi label="Client sales" value={k.clientSalesH?.total} previous={k.clientSalesH?.previous}
                       format={sar} hint="Clients' takings" to="/superadmin/analytics" />

              <MiniKpi label="MRR" value={k.mrrH?.total} previous={k.mrrH?.previous}
                       format={sar} tone="var(--success)" hint="Our revenue" to="/superadmin/revenue" />
              <MiniKpi label="Expiring" value={k.expiring?.total} previous={k.expiring?.previous}
                       format={num} invert tone="var(--warning)" hint="Within 14 days"
                       to="/superadmin/subscriptions/expiry" />
              <MiniKpi label="Health" value={k.uptime?.total} previous={k.uptime?.previous}
                       format={(v) => `${(v ?? 0).toFixed(2)}%`} to="/superadmin/platform/health" />
              <MiniKpi label="Open issues" value={k.openIssues?.total} previous={k.openIssues?.previous}
                       format={num} invert tone="var(--danger)" to="/superadmin/support" />
            </div>
          </Async>
        }
      />

      <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' }}>
        {/* The reason travels with the row: a list of names under "requires
            attention" tells nobody what to do about any of them. */}
        <ChartCard title="Clients requiring attention"
                   subtitle="Each with the signal that raised it.">
          <Async loading={attention.loading} error={attention.error} onRetry={attention.retry}
                 empty={attention.data?.length === 0}
                 emptyProps={{ title: 'Nothing needs attention',
                               body: 'No client is currently failing a health rule.' }}>
            <table className="w-full">
              <thead>
                <tr style={{ background: 'var(--bg2)' }}>
                  {['Client', 'Issue', 'Priority', ''].map((h, i) => (
                    <th key={h || i}
                        className={`px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-widest ${i === 3 ? 'text-right' : 'text-left'}`}
                        style={{ color: 'var(--text3)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(attention.data ?? []).map((c) => (
                  <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}>
                    <td className="px-4 py-3">
                      <p className="text-[12.5px]" style={{ color: 'var(--text)' }}>{c.name}</p>
                      <p className="font-mono text-[12.5px]" style={{ color: 'var(--text3)' }}>{c.id}</p>
                    </td>
                    <td className="px-4 py-3 text-[12.5px]" style={{ color: 'var(--text2)' }}>
                      {c.issue}
                      {c.otherIssues?.length > 0 && (
                        <span className="block text-[12.5px]" style={{ color: 'var(--text3)' }}>
                          and {c.otherIssues.length} more
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={c.priority} /></td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/superadmin/clients/${c.id}`}
                            className="text-[12.5px] inline-flex items-center gap-1 hover:underline"
                            style={{ color: 'var(--primary)' }}>
                        View client <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Async>
        </ChartCard>

        <ChartCard title="Recent activity" subtitle="What each client did, newest first."
                   right={<Link to="/superadmin/audit/activity" className="text-[12px] hover:underline" style={{ color: 'var(--text2)' }}>All →</Link>}>
          <Async loading={activity.loading} error={activity.error} onRetry={activity.retry}
                 empty={activity.data?.length === 0}>
            <ul>
              {(activity.data ?? []).map((e) => (
                <li key={e.id} className="px-4 py-2.5 flex items-start gap-3"
                    style={{ borderTop: '1px solid var(--border)' }}>
                  <span className="font-mono text-[12.5px] shrink-0 w-12 flex items-center gap-1"
                        style={{ color: 'var(--text3)' }}>
                    <Clock className="w-3 h-3" />{ago(e.at)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link to={`/superadmin/clients/${e.clientId}`}
                          className="text-[12.5px] hover:underline block truncate"
                          style={{ color: 'var(--text)' }}>{e.clientName}</Link>
                    <span className="text-[12.5px] block truncate"
                          style={{ color: e.severity === 'warning' ? 'var(--warning)' : 'var(--text2)' }}>
                      {e.label}{e.detail ? ` · ${e.detail}` : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Async>
        </ChartCard>
      </div>
    </div>
  )
}
