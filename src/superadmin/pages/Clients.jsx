import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import Copyable from '../components/Copyable'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Ban, Building2, CalendarClock, CheckCircle2, Plus, SlidersHorizontal, Sparkles,
} from 'lucide-react'
import { clientService, observability } from './../services'
import ClientLogo from '../components/ClientLogo'
import { ShoppingBag, Clock3, LogIn, AlertOctagon } from 'lucide-react'
import { Async, PageHeader, Skeleton, StatusBadge } from '../components'
import SearchSelect from '../components/SearchSelect'
import { num, onDate, sar, usePanel } from '../lib'
import DataTable from '../../lib/DataTable'
/** Every organisation on the platform. */
const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

export default function Clients() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const clients = usePanel(() => clientService.list(), [])
  const pulse = usePanel(() => observability.pulse(), [])
  const todayBy = useMemo(() => Object.fromEntries((pulse.data?.clients ?? []).map((c) => [String(c.id), c])), [pulse.data])

  const [status, setStatus] = useState(params.get('status') ?? 'all')
  const [plan, setPlan] = useState('all')
  const [industry, setIndustry] = useState('all')
  const [region, setRegion] = useState('all')
  const [activity, setActivity] = useState('all')

  const all = clients.data ?? []

  const rows = useMemo(() => all.filter((c) => {
    if (status === 'expiring') {
      if (!(c.daysToRenewal <= 14 && c.daysToRenewal >= 0)) return false
    } else if (status !== 'all' && c.status !== status) return false
    if (plan !== 'all' && c.plan !== plan) return false
    if (industry !== 'all' && (c.businessType ?? c.industry) !== industry) return false
    if (region !== 'all' && c.region !== region) return false
    if (activity === 'today' && c.daysSinceActivity > 0) return false
    if (activity === 'week' && c.daysSinceActivity > 7) return false
    if (activity === 'quiet' && c.daysSinceActivity < 7) return false
    return true
  }).map((c) => ({ ...c, id: c.id, today: todayBy[String(c.id)] })), [all, status, plan, industry, region, activity, todayBy])

  const count = (f) => all.filter(f).length

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Building2}
        title="Clients"
        description="Every organisation using the platform."
        actions={<div className="flex gap-2"><button onClick={clients.retry} title="Read again" className="h-9 px-3 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5" style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }}><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
          <Link to="/superadmin/clients/new" title="Create a client and provision its tenant"
                className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5"
                style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Plus className="w-4 h-4" /> Add client
          </Link></div>
        }
        strip={
          /* The cards are the filter. Clicking one narrows the list below
             rather than opening a separate page — the count and the rows
             behind it are the same question. */
          <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            {[
              ['all', 'Total', all.length, 'var(--primary)', Building2],
              ['active', 'Active', count((c) => c.status === 'active'), 'var(--success)', CheckCircle2],
              ['trial', 'Trial', count((c) => c.status === 'trial'), 'var(--cyan)', Sparkles],
              ['expiring', 'Expiring', count((c) => c.daysToRenewal <= 14 && c.daysToRenewal >= 0),
               'var(--warning)', CalendarClock],
              ['suspended', 'Suspended', count((c) => c.status === 'suspended'), 'var(--danger)', Ban],
            ].map(([key, label, value, tone, Icon]) => {
              const on = status === key
              return (
                <button key={key} onClick={() => setStatus(key)}
                        title={`Show ${label.toLowerCase()} clients`}
                        className="rounded-xl border px-3 py-2.5 text-start transition-all"
                        style={{
                          background: on ? 'var(--bg2)' : 'var(--card)',
                          borderColor: on ? tone : 'var(--border)',
                          borderInlineStart: `2px solid ${tone}`,
                          boxShadow: on ? `0 0 0 1px ${tone}` : undefined,
                        }}>
                  <span className="flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                    <Icon className="w-3.5 h-3.5" style={{ color: tone }} /> {label}
                  </span>
                  <span className="block font-mono font-bold text-[length:calc(15px*var(--fz))] mt-0.5"
                        style={{ color: 'var(--text)' }}>{num(value)}</span>
                </button>
              )
            })}
          </div>
        }
      />

      <Async loading={clients.loading} error={clients.error} onRetry={clients.retry}
             skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={8} columns={7} /></div>}>
        <div className="space-y-2">
          {/* Filters, search and detailed search share the table's single toolbar row. */}
          <div className="rounded-xl border" style={CARD}>
            <DataTable rows={rows} pageSize={25}
              toolbar={<>
            <span className="text-[length:calc(12.5px*var(--fz))] shrink-0 flex items-center gap-1.5" style={{ color: 'var(--text3)' }}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filter
            </span>

            <div style={{ width: 160 }}>
              <SearchSelect value={plan === 'all' ? null : plan} onChange={(v) => setPlan(v ?? 'all')}
                            placeholder="Any plan"
                            options={[...new Set(all.map((c) => c.plan))].map((p2) => ({ value: p2, label: p2 }))} />
            </div>
            <div style={{ width: 175 }}>
              <SearchSelect value={industry === 'all' ? null : industry}
                            onChange={(v) => setIndustry(v ?? 'all')} placeholder="Any business type"
                            options={[...new Set(all.map((c) => c.businessType ?? c.industry))]
                              .map((i) => ({ value: i, label: i }))} />
            </div>
            <div style={{ width: 160 }}>
              <SearchSelect value={region === 'all' ? null : region} onChange={(v) => setRegion(v ?? 'all')}
                            placeholder="Any city"
                            options={[...new Set(all.map((c) => c.region))].map((r) => ({ value: r, label: r }))} />
            </div>
            <div style={{ width: 160 }}>
              <SearchSelect value={activity === 'all' ? null : activity}
                            onChange={(v) => setActivity(v ?? 'all')} placeholder="Any activity"
                            options={[{ value: 'today', label: 'Active today' },
                                      { value: 'week', label: 'Active this week' },
                                      { value: 'quiet', label: 'Quiet 7 days+' }]} />
            </div>

            {(plan !== 'all' || industry !== 'all' || region !== 'all' || activity !== 'all' || status !== 'all') && (
              <button onClick={() => { setPlan('all'); setIndustry('all'); setRegion('all')
                                       setActivity('all'); setStatus('all') }}
                      title="Clear every filter"
                      className="px-2.5 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                      style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
                Clear
              </button>
            )}
              </>}
              onRowClick={(r) => navigate(`/superadmin/clients/${r.id}`)}
              initialSort={{ key: 'daysToRenewal', dir: 'asc' }}
              searchKeys={['name', 'id', 'businessType', 'region', 'plan', 'pocName', 'pocMobile']}
              filters={[{ key: 'name', label: 'Client name' }, { key: 'id', label: 'Client ID' },
                        { key: 'branches', label: 'Min branches', type: 'min' },
                        { key: 'devices', label: 'Min devices', type: 'min' }]}
              columns={[
                { key: 'name', label: 'Client', render: (c) => (
                  <div className="flex items-center gap-2.5">
                  <ClientLogo id={c.id} name={c.name} />
                  <div>
                    <p style={{ color: 'var(--text)' }}>{c.name}</p>
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                      <Copyable value={c.id} /> · {c.businessType}
                    </p>
                  </div></div>) },
                { key: 'today', label: 'Today', sortable: false, render: (c) => <TodayIcons t={c.today} /> },
                { key: 'plan', label: 'Plan', render: (c) => (
                  <span className="inline-flex items-center gap-1.5">
                    {c.isTrial && <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--cyan)' }} />}
                    {c.plan}
                  </span>) },
                { key: 'region', label: 'City', dim: true },
                { key: 'branches', label: 'Br', align: 'right', dim: true },
                { key: 'devices', label: 'POS', align: 'right', render: (c) => (
                  <span style={{ color: c.devices - c.devicesOnline >= 3 ? 'var(--warning)' : 'var(--text)' }}>
                    {c.devicesOnline}/{c.devices}
                  </span>) },
                { key: 'users', label: 'Users', align: 'right', dim: true },
                { key: 'mrrH', label: 'MRR', align: 'right', render: (c) => sar(c.mrrH) },
                /* Expiry on the list itself, so finding who is about to lapse
                   does not mean opening every client. */
                { key: 'subscriptionEnds', label: 'Expires', dim: true,
                  render: (c) => onDate(c.subscriptionEnds) },
                { key: 'daysToRenewal', label: 'Days left', align: 'right', render: (c) => (
                  <span className="font-bold" style={{
                    color: c.daysToRenewal < 0 ? 'var(--danger)'
                         : c.daysToRenewal <= 14 ? 'var(--warning)' : 'var(--text2)' }}>
                    {c.daysToRenewal < 0 ? `${Math.abs(c.daysToRenewal)} over` : c.daysToRenewal}
                  </span>) },
                { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status} /> },
              ]} />
          </div>
        </div>
      </Async>
    </div>
  )
}

const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')

/** Today at a glance: order placed? session open since when, by whom? who signed in and when? */
function TodayIcons({ t }) {
  if (!t) return <span style={{ color: 'var(--text3)' }}>—</span>
  const Dot = ({ on, tone, Icon, n, title }) => (
    <span title={title} className="relative inline-grid place-items-center w-8 h-8 rounded-full"
          style={{ background: on ? `color-mix(in srgb, ${tone} 14%, transparent)` : 'var(--bg3)', color: on ? tone : 'var(--text3)' }}>
      <Icon className="w-4 h-4" />
      {on && n != null && <span className="absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full grid place-items-center text-white font-semibold tabular-nums" style={{ background: tone, fontSize: 9.5 }}>{n > 99 ? '99+' : n}</span>}
      {on && n == null && <span className="absolute top-0 end-0 w-2 h-2 rounded-full animate-pulse" style={{ background: tone }} />}
    </span>
  )
  const people = (t.signedIn ?? []).map((p) => `${p.name} · ${hm(p.last)}${p.times > 1 ? ` (${p.times}×)` : ''}`).join('\n')
  return (
    <span className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Dot on={t.ordersToday > 0} tone="var(--success)" Icon={ShoppingBag} n={t.ordersToday}
           title={t.ordersToday ? `${t.ordersToday} order(s) today · first at ${hm(t.firstOrderAt)} · last at ${hm(t.lastOrderAt)}` : 'No order yet today'} />
      <Dot on={!!t.sessionOpenedAt} tone="var(--cyan)" Icon={Clock3}
           title={t.sessionOpenedAt ? `Session ${t.sessionNo ?? ''} open since ${hm(t.sessionOpenedAt)}${t.sessionOpenedBy ? ` by ${t.sessionOpenedBy}` : ''}` : 'No session open'} />
      <Dot on={(t.signedIn ?? []).length > 0} tone="var(--purple)" Icon={LogIn} n={(t.signedIn ?? []).length}
           title={(t.signedIn ?? []).length ? `Signed in today:\n${people}` : 'Nobody signed in today'} />
      {(t.failedSignIns > 0 || t.serverErrorsLastHour > 0) && <Dot on tone="var(--danger)" Icon={AlertOctagon} n={t.failedSignIns + t.serverErrorsLastHour}
           title={`${t.failedSignIns} failed sign-in(s) today · ${t.serverErrorsLastHour} server error(s) in the last hour`} />}
    </span>
  )
}
