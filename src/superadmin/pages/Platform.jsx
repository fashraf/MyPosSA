import { Note, Pill } from '../ayn'
import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Gauge, HeartPulse, Layers, Smartphone, Timer, Users2, XCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { fleetService, platformService } from '../services'
import {
  Async, FilterBar, Freshness, KpiCard, KpiSkeleton, MiniKpi, PageHeader, Select, Skeleton, StatusBadge,
} from '../components'

import { ago, num, usePanel, when } from '../lib'
import DataTable from '../../lib/DataTable'

/** Every POS device on the platform. */
const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

export function Devices() {
  const navigate = useNavigate()
  const devices = usePanel(() => fleetService.devices(), [])
  const [status, setStatus] = useState('all')
  const [offline, setOffline] = useState('all')

  const all = devices.data ?? []

  const rows = useMemo(() => all.filter((d) => {
    if (status !== 'all' && d.status !== status) return false
    /* Offline duration, because a device down for a minute and one down for a
       day need different responses. */
    if (offline === '10m' && d.secondsSince < 600) return false
    if (offline === '1h' && d.secondsSince < 3600) return false
    if (offline === '1d' && d.secondsSince < 86400) return false
    return true
  }), [all, status, offline])

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Smartphone} title="POS devices" description="Every device across every client."
        filters={
          <FilterBar>
            <Select label="Status" value={status} onChange={setStatus} options={[
              { value: 'all', label: 'All' }, { value: 'online', label: 'Online' },
              { value: 'offline', label: 'Offline' }]} />
            <Select label="Offline for" value={offline} onChange={setOffline} options={[
              { value: 'all', label: 'Any' }, { value: '10m', label: 'Over 10 minutes' },
              { value: '1h', label: 'Over 1 hour' }, { value: '1d', label: 'Over 1 day' }]} />
          </FilterBar>
        }
      />

      <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
             skeleton={<KpiSkeleton count={5} />}>
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <KpiCard label="Devices" value={all.length} format={num} />
            <KpiCard label="Online" value={all.filter((d) => d.status === 'online').length} format={num} />
            <KpiCard label="Offline" value={all.filter((d) => d.status === 'offline').length} format={num} invert />
            <KpiCard label="Printer errors" value={all.filter((d) => d.printer === 'error').length}
                     format={num} invert />
            <KpiCard label="Paper low or out" value={all.filter((d) => d.paper === 'low').length}
                     format={num} invert />
          </div>

          <div className="rounded-xl border mt-5" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
            <DataTable rows={rows} pageSize={25}
              onRowClick={(d) => navigate(`/superadmin/clients/${d.clientId}`)}
              initialSort={{ key: 'secondsSince', dir: 'desc' }}
              searchKeys={['id', 'clientName', 'branchName', 'firmware', 'ip']}
              filters={[{ key: 'clientName', label: 'Client' }, { key: 'branchName', label: 'Branch' },
                        { key: 'type', label: 'Device type' }, { key: 'firmware', label: 'Firmware' }]}
              columns={[
                { key: 'id', label: 'Device' },
                { key: 'clientName', label: 'Client', dim: true },
                { key: 'branchName', label: 'Branch', dim: true },
                { key: 'type', label: 'Type', dim: true },
                { key: 'status', label: 'Status',
                  render: (d) => <StatusBadge status={d.status === 'online' ? 'operational' : 'down'}
                                              label={d.status} /> },
                { key: 'printer', label: 'Printer', dim: true },
                { key: 'paper', label: 'Paper', dim: true },
                { key: 'secondsSince', label: 'Last seen', dim: true, render: (d) => ago(d.lastSeenAt) },
                { key: 'firmware', label: 'Firmware', dim: true },
              ]} />
          </div>
        </>
      </Async>
    </div>
  )
}

/** Client users across the platform. Read-only here, by design. */
export function Users() {
  const navigate = useNavigate()
  const users = usePanel(() => fleetService.users(), [])

  return (
    <div className="space-y-5">
      <PageHeader icon={Users2} title="Platform users" description="Client users across every organisation." />

      <Note tone="info" title="Ayn creates only each client's admin">
        The admin (highlighted) was created by Ayn when the client was added; everyone else was created by that client's admin
        in their own POS. Read-only here — users are managed inside their own client.
      </Note>

      <Async loading={users.loading} error={users.error} onRetry={users.retry}
        skeleton={<div className="rounded-xl border" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}><Skeleton rows={8} columns={6} /></div>}>
        <div className="rounded-xl border" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <DataTable rows={users.data ?? []} pageSize={25}
            onRowClick={(u) => navigate(`/superadmin/clients/${u.clientId}`)}
            searchKeys={['name', 'clientName', 'role', 'username', 'email']}
            initialSort={{ key: 'clientName', dir: 'asc' }}
            filters={[{ key: 'clientName', label: 'Client' }, { key: 'role', label: 'Role' },
                      { key: 'status', label: 'Status' }]}
            columns={[
              { key: 'clientName', label: 'Client' },
              { key: 'name', label: 'User',
                render: (u) => (
                  <span className="inline-flex items-center gap-2">
                    <span className={u.isAdmin ? 'font-semibold' : ''} style={{ color: 'var(--text)' }}>{u.name}</span>
                    {u.isAdmin && <Pill tone="info" title="Created by Ayn. Owns the client's account and creates the other users.">Admin</Pill>}
                  </span>) },
              { key: 'username', label: 'Username', dim: true },
              { key: 'role', label: 'Role', dim: true },
              { key: 'createdBy', label: 'Created by', dim: true },
              { key: 'lastLoginAt', label: 'Last login', dim: true, render: (u) => (u.lastLoginAt ? ago(u.lastLoginAt) + ' ago' : 'Never') },
              { key: 'status', label: 'Status',
                render: (u) => <StatusBadge status={u.status === 'active' ? 'active' : 'suspended'} /> },
            ]} />
        </div>
      </Async>
    </div>
  )
}

export function Usage() {
  const usage = usePanel(() => fleetService.usage(), [])
  const u = usage.data

  return (
    <div className="space-y-5">
      <PageHeader icon={Gauge} title="Platform usage" description="What the platform is carrying." />

      <Async loading={usage.loading} error={usage.error} onRetry={usage.retry}
             skeleton={<Skeleton rows={6} />}>
        {u && (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
            <Block title="API requests" rows={[
              ['Today', num(u.api.today)], ['This month', num(u.api.month)],
              ['Average per minute', num(u.api.perMinute)], ['Peak per minute', num(u.api.peakPerMinute)]]} />
            <Block title="Transactions" rows={[
              ['Today', num(u.transactions.today)], ['This month', num(u.transactions.month)],
              ['Per minute', num(u.transactions.perMinute)]]} />
            <Block title="Active users" rows={[
              ['Today', num(u.activeUsers.today)], ['This month', num(u.activeUsers.month)]]} />
            <Block title="POS heartbeats" rows={[
              ['Today', num(u.heartbeats.today)], ['Per minute', num(u.heartbeats.perMinute)]]} />
            <Block title="Storage" rows={[
              ['Used', `${num(u.storage.usedGb)} GB`], ['Limit', `${num(u.storage.limitGb)} GB`],
              ['Database', `${num(u.storage.databaseGb)} GB`], ['Files', `${num(u.storage.filesGb)} GB`]]} />
            <Block title="Notifications" rows={[
              ['Today', num(u.notifications.today)], ['This month', num(u.notifications.month)],
              ['Failed', num(u.notifications.failed)]]} />
          </div>
        )}
      </Async>
    </div>
  )
}

export function Health() {
  const health = usePanel(() => platformService.health(), [])
  const [filter, setFilter] = useState('all')
  const h = health.data
  const services = h?.services ?? []

  const counts = {
    all: services.length,
    operational: services.filter((x) => x.status === 'operational').length,
    degraded: services.filter((x) => x.status === 'degraded').length,
    down: services.filter((x) => x.status === 'down').length,
    slow: services.filter((x) => (x.latencyMs ?? 0) > 150).length,
  }

  const shown = services.filter((x) => {
    if (filter === 'all') return true
    if (filter === 'slow') return (x.latencyMs ?? 0) > 150
    return x.status === filter
  })

  return (
    <div className="space-y-3">
      <PageHeader
        icon={HeartPulse} title="System health"
        description="Service status, and the numbers behind it."
        actions={<Freshness at={h ? Date.now() : null} onRefresh={health.retry} busy={health.loading} />}
        strip={
          <Async loading={health.loading} error={health.error} onRetry={health.retry}
                 skeleton={<KpiSkeleton count={4} />}>
            {/* The cards filter the table. A count you cannot click is a count
                you then have to go and find by eye. */}
            <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
              {[
                ['all', 'All services', counts.all, 'var(--primary)', Layers],
                ['operational', 'Operational', counts.operational, 'var(--success)', CheckCircle2],
                ['degraded', 'Degraded', counts.degraded, 'var(--warning)', AlertTriangle],
                ['down', 'Down', counts.down, 'var(--danger)', XCircle],
                ['slow', 'Slow (over 150 ms)', counts.slow, 'var(--warning)', Timer],
              ].map(([key, label, value, tone, Icon]) => {
                const on = filter === key
                return (
                  <button key={key} onClick={() => setFilter(key)}
                          title={`Show ${label.toLowerCase()}`}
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
                          style={{ color: value > 0 && (key === 'down' || key === 'degraded')
                                     ? tone : 'var(--text)' }}>
                      {num(value)}
                    </span>
                  </button>
                )
              })}
            </div>
          </Async>
        }
      />

      <Async loading={health.loading} error={health.error} onRetry={health.retry}
             skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={6} columns={5} /></div>}
             noResults={!health.loading && shown.length === 0 && services.length > 0}
             onClear={() => setFilter('all')}>
        <>
          <div className="rounded-xl border overflow-hidden" style={CARD}>
            <table className="w-full">
              <thead>
                <tr style={{ background: 'var(--bg2)' }}>
                  {['Service', 'Status', 'Uptime', 'Latency', 'Error rate'].map((c2, i) => (
                    <th key={c2}
                        className={`px-4 py-2.5 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest ${i > 1 ? 'text-end' : 'text-start'}`}
                        style={{ color: 'var(--text3)' }}>{c2}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((sv) => (
                  <tr key={sv.key} style={{ borderTop: '1px solid var(--border)' }}>
                    <td className="px-4 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{sv.label}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={sv.status} /></td>
                    <td className="px-4 py-2.5 text-end font-mono text-[length:calc(12.5px*var(--fz))]"
                        style={{ color: sv.uptime < 99.9 ? 'var(--warning)' : 'var(--text2)' }}>
                      {sv.uptime}%
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono text-[length:calc(12.5px*var(--fz))]"
                        style={{ color: (sv.latencyMs ?? 0) > 150 ? 'var(--warning)' : 'var(--text2)' }}>
                      {sv.latencyMs == null ? '—' : `${sv.latencyMs} ms`}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono text-[length:calc(12.5px*var(--fz))]"
                        style={{ color: sv.errorRate > 1 ? 'var(--warning)' : 'var(--text2)' }}>
                      {sv.errorRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {h && (
            <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
              <MiniKpi label="API response" value={h.metrics.apiResponseMs}
                       previous={h.metrics.apiResponsePreviousMs} invert format={(v) => `${v} ms`} />
              <MiniKpi label="Error rate" value={h.metrics.errorRatePct}
                       previous={h.metrics.errorRatePreviousPct} invert format={(v) => `${v}%`} />
              <MiniKpi label="Failed jobs" value={h.metrics.failedJobs}
                       previous={h.metrics.failedJobsPrevious} invert format={num} />
              <MiniKpi label="Last backup" value={h.metrics.lastBackupAt}
                       format={(v) => `${ago(v)} ago`} hint={when(h.metrics.lastBackupAt)} />
            </div>
          )}
        </>
      </Async>
    </div>
  )
}

function Block({ title, rows }) {
  return (
    <div className="rounded-xl border p-4" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-3"
         style={{ color: 'var(--text3)' }}>{title}</p>
      <dl className="space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
