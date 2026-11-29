import { Fragment, useMemo, useState } from 'react'
import Copyable from '../components/Copyable'
import { useNavigate } from 'react-router-dom'
import { Building2, ChevronDown, ChevronRight, CreditCard, LifeBuoy, Pencil, ScrollText, Sparkles, Timer, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { auditService, clientService, fleetService, revenueService, subscriptionService } from '../services'
import { Async, KpiCard, KpiSkeleton, PageHeader, Skeleton, StatusBadge } from '../components'

import { ago, num, onDate, sar, sarExact, usePanel, when } from '../lib'
import DataTable from '../../lib/DataTable'
import SubNav from '../components/SubNav'
import SearchSelect from '../components/SearchSelect'
import { useToast } from '../toast'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const SUB_NAV = [
  { to: '/superadmin/subscriptions', end: true, label: 'Overview' },
  { to: '/superadmin/subscriptions/plans', label: 'Plans' },
]

const REV_NAV = [
  { to: '/superadmin/revenue', end: true, label: 'Overview' },
  { to: '/superadmin/revenue/clients', label: 'Client revenue' },
  { to: '/superadmin/revenue/payments', label: 'Payments' },
]

/** The plans themselves, and who is on each. */
export function Plans() {
  const toast = useToast()
  const plans = usePanel(() => subscriptionService.plans(), [])
  const subs = usePanel(() => subscriptionService.list(), [])
  const [trialDays, setTrialDays] = useState(15)
  const [editing, setEditing] = useState(false)

  const all = subs.data ?? []

  return (
    <div className="space-y-3">
      <PageHeader icon={CreditCard} title="Subscriptions"
                  description="What each plan allows, and who is on it." />
      <div className="rounded-xl border" style={CARD}><SubNav items={SUB_NAV} /></div>

      {/*
        The trial, configured where the plans are.
       
        Its length is one number that decides when every trial client is cut
        off, so it is stated on the page rather than buried in a settings file
        nobody opens.
      */}
      <div className="rounded-xl border px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2"
           style={{ ...CARD, borderInlineStart: '2px solid var(--cyan)' }}>
        <span className="flex items-center gap-2">
          <Sparkles className="w-4 h-4" style={{ color: 'var(--cyan)' }} />
          <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                style={{ color: 'var(--text)' }}>Free plan</span>
        </span>

        <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
          Full functionality, then it stops. No card is taken.
        </span>

        {editing ? (
          <span className="flex items-center gap-2 ms-auto">
            <input type="number" min={1} max={90} value={trialDays}
                   onChange={(e) => setTrialDays(Number(e.target.value))}
                   className="w-20 px-2 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none font-mono"
                   style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>days</span>
            <button onClick={() => {
                      setEditing(false)
                      toast.success(`Trial set to ${trialDays} days`,
                                    'Applies to clients created from now on, not to trials already running.')
                    }}
                    className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Save
            </button>
            <button onClick={() => setEditing(false)} className="text-[length:calc(12.5px*var(--fz))]"
                    style={{ color: 'var(--text3)' }}>Cancel</button>
          </span>
        ) : (
          <span className="flex items-center gap-3 ms-auto">
            <span className="font-mono font-bold text-[length:calc(15px*var(--fz))]" style={{ color: 'var(--cyan)' }}>
              {trialDays} days
            </span>
            <button onClick={() => setEditing(true)} title="Change the trial length"
                    className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                    style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
              <Pencil className="w-3.5 h-3.5" /> Change
            </button>
          </span>
        )}
      </div>

      <Async loading={plans.loading} error={plans.error} onRetry={plans.retry}
             skeleton={<KpiSkeleton count={4} />}>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          {(plans.data ?? []).map((p2) => {
            const on = all.filter((x) => x.plan === p2.key)
            const mrrH = on.reduce((n, x) => n + x.mrrH, 0)
            const trial = p2.isTrial

            return (
              <div key={p2.key} className="rounded-2xl border p-4"
                   style={{ ...CARD,
                            borderColor: trial ? 'var(--cyan)' : 'var(--border)' }}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest inline-flex items-center gap-1.5"
                     style={{ color: trial ? 'var(--cyan)' : 'var(--text)' }}>
                    {trial && <Sparkles className="w-3.5 h-3.5" />}{p2.label ?? p2.key}
                  </p>
                  <p className="font-mono text-[length:calc(12.5px*var(--fz))]"
                     style={{ color: trial ? 'var(--cyan)' : 'var(--primary)' }}>
                    {trial ? `${trialDays} days free`
                      : p2.monthlyH == null ? 'On agreement' : `${sar(p2.monthlyH)}/mo`}
                  </p>
                </div>

                {p2.annualH != null && !trial && (
                  <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
                    {sar(p2.annualH)}/yr — two months free
                  </p>
                )}

                <dl className="mt-3 space-y-1 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                  {[['Branches', p2.branches], ['POS devices', p2.devices], ['Users', p2.users],
                    ['Transactions/mo', p2.transactions], ['Storage', p2.storageGb]].map(([k, v]) => (
                    <div key={k} className="flex items-baseline gap-2">
                      <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
                      <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
                      <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text2)' }}>
                        {v == null ? 'Unlimited' : k === 'Storage' ? `${v} GB` : num(v)}
                      </dd>
                    </div>
                  ))}
                </dl>

                <ul className="mt-3 space-y-0.5">
                  {p2.features.map((fe) => (
                    <li key={fe} className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>— {fe}</li>
                  ))}
                </ul>

                <div className="mt-3 pt-3 flex items-baseline gap-2"
                     style={{ borderTop: '1px solid var(--border)' }}>
                  <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>On this plan</span>
                  <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
                  <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                    {num(on.length)}{!trial && ` · ${sar(mrrH)}`}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </Async>
    </div>
  )
}

/** Revenue per client, largest first. */
export function ClientRevenue() {
  const navigate = useNavigate()
  const summary = usePanel(() => revenueService.summary(), [])

  return (
    <div className="space-y-5">
      <PageHeader icon={TrendingUp} title="Revenue"
                  description="What the platform earns in subscriptions. Client POS takings are a different measure." />
      <div className="rounded-xl border" style={CARD}><SubNav items={REV_NAV} /></div>

      <Async loading={summary.loading} error={summary.error} onRetry={summary.retry}
             skeleton={<KpiSkeleton count={5} />}>
        <div className="rounded-xl border" style={CARD}>
          <DataTable rows={summary.data?.byClient ?? []} pageSize={25}
            onRowClick={(s) => navigate(`/superadmin/clients/${s.clientId}`)}
            initialSort={{ key: 'mrrH', dir: 'desc' }}
            searchKeys={['clientName', 'plan', 'id']}
            filters={[{ key: 'plan', label: 'Plan' }, { key: 'cycle', label: 'Cycle' }]}
            columns={[
              { key: 'clientName', label: 'Client' },
              { key: 'plan', label: 'Plan', dim: true },
              { key: 'cycle', label: 'Cycle', dim: true },
              { key: 'mrrH', label: 'MRR', align: 'right', render: (s) => sar(s.mrrH) },
              { key: 'arrH', label: 'ARR', align: 'right', render: (s) => sar(s.arrH) },
              { key: 'renewsOn', label: 'Renews', dim: true, render: (s) => onDate(s.renewsOn) },
            ]} />
        </div>
      </Async>
    </div>
  )
}

/** Invoices and their state. */
export function Payments() {
  const navigate = useNavigate()
  const payments = usePanel(() => revenueService.payments(), [])

  return (
    <div className="space-y-5">
      <PageHeader icon={TrendingUp} title="Revenue" description="Invoices raised against clients." />
      <div className="rounded-xl border" style={CARD}><SubNav items={REV_NAV} /></div>

      <Async loading={payments.loading} error={payments.error} onRetry={payments.retry}>
        <div className="rounded-xl border" style={CARD}>
          <DataTable rows={payments.data ?? []} pageSize={25}
            onRowClick={(p) => navigate(`/superadmin/clients/${p.clientId}`)}
            initialSort={{ key: 'issuedOn', dir: 'desc' }}
            searchKeys={['id', 'clientName', 'method']}
            filters={[{ key: 'clientName', label: 'Client' }, { key: 'status', label: 'Status' },
                      { key: 'method', label: 'Method' }]}
            columns={[
              { key: 'id', label: 'Invoice', render: (p2) => <Copyable value={p2.id} /> },
              { key: 'clientName', label: 'Client' },
              { key: 'plan', label: 'Plan', dim: true },
              { key: 'amountH', label: 'Amount', align: 'right', render: (p) => sarExact(p.amountH) },
              { key: 'method', label: 'Method', dim: true },
              { key: 'issuedOn', label: 'Issued', dim: true, render: (p) => onDate(p.issuedOn) },
              { key: 'paidOn', label: 'Paid', dim: true, render: (p) => onDate(p.paidOn) },
              { key: 'status', label: 'Status',
                render: (p) => <StatusBadge
                  status={p.status === 'paid' ? 'healthy' : p.status === 'failed' ? 'critical'
                        : p.status === 'pending' ? 'attention' : 'inactive'}
                  label={p.status} /> },
            ]} />
        </div>
      </Async>
    </div>
  )
}

export function Subscriptions() {
  const navigate = useNavigate()
  const subs = usePanel(() => subscriptionService.list(), [])
  const plans = usePanel(() => subscriptionService.plans(), [])

  const all = subs.data ?? []

  return (
    <div className="space-y-5">
      <PageHeader icon={CreditCard} title="Subscriptions" description="Plans, renewals and expiry across the platform." />
      <div className="rounded-xl border" style={CARD}><SubNav items={SUB_NAV} /></div>

      <Async loading={subs.loading} error={subs.error} onRetry={subs.retry}
             skeleton={<KpiSkeleton count={5} />}>
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <KpiCard label="Subscriptions" value={all.length} format={num} />
            <KpiCard label="Active" value={all.filter((s) => s.status === 'active').length} format={num} />
            <KpiCard label="Trial" value={all.filter((s) => s.status === 'trial').length} format={num} />
            <KpiCard label="Expiring in 14 days" value={all.filter((s) => s.daysToRenewal <= 14).length}
                     format={num} invert />
            <KpiCard label="Suspended" value={all.filter((s) => s.status === 'suspended').length}
                     format={num} invert />
          </div>

          <div className="rounded-xl border mt-5" style={CARD}>
            <DataTable rows={all} pageSize={25}
              onRowClick={(s) => navigate(`/superadmin/clients/${s.clientId}`)}
              initialSort={{ key: 'daysToRenewal', dir: 'asc' }}
              searchKeys={['id', 'clientName', 'plan']}
              filters={[{ key: 'plan', label: 'Plan' }, { key: 'cycle', label: 'Cycle' },
                        { key: 'status', label: 'Status' }]}
              columns={[
                { key: 'id', label: 'Reference' },
                { key: 'clientName', label: 'Client' },
                { key: 'plan', label: 'Plan', dim: true },
                { key: 'cycle', label: 'Cycle', dim: true },
                { key: 'startsOn', label: 'Started', dim: true, render: (s) => onDate(s.startsOn) },
                { key: 'renewsOn', label: 'Renews', render: (s) => onDate(s.renewsOn) },
                { key: 'daysToRenewal', label: 'Days left', align: 'right',
                  render: (s) => (
                    <span style={{ color: s.daysToRenewal <= 14 ? 'var(--warning)' : 'var(--text)' }}>
                      {num(s.daysToRenewal)}
                    </span>) },
                { key: 'mrrH', label: 'MRR', align: 'right', render: (s) => sar(s.mrrH) },
                { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
              ]} />
          </div>
        </>
      </Async>
    </div>
  )
}

export function Revenue() {
  const navigate = useNavigate()
  const summary = usePanel(() => revenueService.summary(), [])
  const payments = usePanel(() => revenueService.payments(), [])
  const r = summary.data

  const axis = { fontSize: 11, fill: 'var(--text3)' }

  return (
    <div className="space-y-5">
      <PageHeader icon={TrendingUp} title="Revenue"
                  description="What the platform earns in subscriptions. Client POS takings are a different measure and are not included here." />
      <div className="rounded-xl border" style={CARD}><SubNav items={REV_NAV} /></div>

      <Async loading={summary.loading} error={summary.error} onRetry={summary.retry}
             skeleton={<KpiSkeleton count={5} />}>
        {r && (
          <>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
              <KpiCard label="MRR" value={r.mrrH} previous={r.previousMrrH} format={sar} />
              <KpiCard label="ARR" value={r.arrH} format={sar} />
              <KpiCard label="Collected" value={r.collectedH} format={sar} />
              <KpiCard label="Outstanding" value={r.outstandingH} format={sar} invert />
              <KpiCard label="Overdue" value={r.overdueH} format={sar} invert
                       tone={r.overdueH > 0 ? 'var(--danger)' : undefined} />
            </div>

            <div className="grid gap-4 mt-5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
              <div className="rounded-xl border p-4" style={CARD}>
                <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-3"
                   style={{ color: 'var(--text)' }}>MRR by plan</p>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={r.byPlan}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="plan" tick={axis} />
                    <YAxis tick={axis} tickFormatter={(v) => `${Math.round(v / 1e5)}K`} />
                    <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)',
                                             borderRadius: 8, fontSize: 12 }}
                             formatter={(v) => [sar(v), 'MRR']} />
                    <Bar dataKey="mrrH" fill="var(--primary)" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-xl border p-4" style={CARD}>
                <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-3"
                   style={{ color: 'var(--text)' }}>Largest clients by MRR</p>
                <dl className="space-y-1.5">
                  {r.byClient.slice(0, 8).map((s) => (
                    <div key={s.id} className="flex items-baseline gap-2">
                      <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0 truncate" style={{ color: 'var(--text2)', maxWidth: 180 }}>
                        {s.clientName}
                      </dt>
                      <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
                      <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>
                        {sar(s.mrrH)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <Async loading={payments.loading} error={payments.error} onRetry={payments.retry}>
              <div className="rounded-xl border mt-5" style={CARD}>
                <DataTable rows={payments.data ?? []} pageSize={25}
                  onRowClick={(p) => navigate(`/superadmin/clients/${p.clientId}`)}
                  initialSort={{ key: 'issuedOn', dir: 'desc' }}
                  searchKeys={['id', 'clientName', 'method']}
                  filters={[{ key: 'clientName', label: 'Client' }, { key: 'status', label: 'Status' },
                            { key: 'method', label: 'Method' }]}
                  columns={[
                    { key: 'id', label: 'Invoice', render: (p2) => <Copyable value={p2.id} /> },
                    { key: 'clientName', label: 'Client' },
                    { key: 'plan', label: 'Plan', dim: true },
                    { key: 'amountH', label: 'Amount', align: 'right', render: (p) => sarExact(p.amountH) },
                    { key: 'method', label: 'Method', dim: true },
                    { key: 'issuedOn', label: 'Issued', dim: true, render: (p) => onDate(p.issuedOn) },
                    { key: 'paidOn', label: 'Paid', dim: true, render: (p) => onDate(p.paidOn) },
                    { key: 'status', label: 'Status',
                      render: (p) => <StatusBadge
                        status={p.status === 'paid' ? 'healthy' : p.status === 'failed' ? 'critical'
                              : p.status === 'pending' ? 'attention' : 'inactive'}
                        label={p.status} /> },
                  ]} />
              </div>
            </Async>
          </>
        )}
      </Async>
    </div>
  )
}

export function Support() {
  const navigate = useNavigate()
  const issues = usePanel(() => fleetService.issues(), [])
  const all = issues.data ?? []

  return (
    <div className="space-y-5">
      <PageHeader icon={LifeBuoy} title="Support" description="Issues raised across the platform." />

      <Async loading={issues.loading} error={issues.error} onRetry={issues.retry}
             skeleton={<KpiSkeleton count={4} />}>
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <KpiCard label="Open issues" value={all.filter((i) => i.status === 'open').length}
                     format={num} invert />
            <KpiCard label="High priority" value={all.filter((i) => i.priority === 'high').length}
                     format={num} invert />
            <KpiCard label="Waiting on client" value={all.filter((i) => i.status === 'waiting').length}
                     format={num} />
            <KpiCard label="Resolved" value={all.filter((i) => i.status === 'resolved').length} format={num} />
          </div>

          <div className="rounded-xl border mt-5" style={CARD}>
            <DataTable rows={all} pageSize={25}
              onRowClick={(i) => navigate(`/superadmin/clients/${i.clientId}`)}
              /* Highest priority and oldest first: a high-priority issue two
                 days old is the one that has been waiting longest for someone
                 to look at it. */
              initialSort={{ key: 'ageHours', dir: 'desc' }}
              searchKeys={['id', 'title', 'clientName', 'assignee']}
              filters={[{ key: 'clientName', label: 'Client' }, { key: 'priority', label: 'Priority' },
                        { key: 'status', label: 'Status' }, { key: 'assignee', label: 'Assignee' }]}
              columns={[
                { key: 'id', label: 'Reference' },
                { key: 'clientName', label: 'Client' },
                { key: 'title', label: 'Issue' },
                { key: 'priority', label: 'Priority', render: (i) => <StatusBadge status={i.priority} /> },
                { key: 'ageHours', label: 'Age', align: 'right',
                  render: (i) => (i.ageHours >= 24 ? `${Math.round(i.ageHours / 24)} d` : `${i.ageHours} h`) },
                { key: 'assignee', label: 'Assignee', dim: true },
                { key: 'status', label: 'Status', dim: true },
              ]} />
          </div>
        </>
      </Async>
    </div>
  )
}

export function Audit() {
  const audit = usePanel(() => auditService.list(), [])
  const clients = usePanel(() => clientService.list(), [])

  const [op, setOp] = useState(null)
  const [client, setClient] = useState(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [slowOnly, setSlowOnly] = useState(false)
  const [open, setOpen] = useState(null)

  const rows = useMemo(() => (audit.data ?? []).filter((a) => {
    if (op && a.operation !== op) return false
    if (client && a.clientId !== client) return false
    /* A date range, because "what happened on the 14th" is the usual question
       and scrolling to find it is not an answer. */
    if (from && a.at.slice(0, 10) < from) return false
    if (to && a.at.slice(0, 10) > to) return false
    if (slowOnly && a.durationMs <= 200) return false
    return true
  }), [audit.data, op, client, from, to, slowOnly])

  const slow = (audit.data ?? []).filter((a) => a.durationMs > 200).length

  return (
    <div className="space-y-3">
      <PageHeader
        icon={ScrollText} title="Audit log"
        description="Every Super Admin action, with what changed and how long it took."
        filters={
          <>
            <div style={{ width: 180 }}>
              <SearchSelect value={client} onChange={setClient} placeholder="Any client"
                            icon={Building2}
                            options={(clients.data ?? []).map((c) => ({
                              value: c.id, label: c.name, sub: c.id }))} />
            </div>
            <div style={{ width: 140 }}>
              <SearchSelect value={op} onChange={setOp} placeholder="Any operation"
                            options={['INSERT', 'UPDATE', 'VIEW', 'DELETE'].map((o) => ({
                              value: o, label: o }))} />
            </div>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                   title="From this date"
                   className="px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] outline-none"
                   style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
                   title="Up to this date"
                   className="px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] outline-none"
                   style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />

            {/* Slow calls are the reason anyone opens this page twice. */}
            <button onClick={() => setSlowOnly(!slowOnly)}
                    title="Show only calls over 200 ms"
                    className="px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                    style={slowOnly
                      ? { background: 'var(--warning-light)', borderColor: 'var(--warning)',
                          color: 'var(--warning)' }
                      : { background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
              <Timer className="w-3.5 h-3.5" /> Slow only ({slow})
            </button>
          </>
        }
      />

      <Async loading={audit.loading} error={audit.error} onRetry={audit.retry}
             skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={10} columns={7} /></div>}
             noResults={!audit.loading && rows.length === 0 && (audit.data ?? []).length > 0}
             onClear={() => { setOp(null); setClient(null); setFrom(''); setTo(''); setSlowOnly(false) }}>
        <div className="rounded-xl border overflow-hidden" style={CARD}>
          <table className="w-full">
            <thead>
              <tr style={{ background: 'var(--bg2)' }}>
                {['', 'When', 'Operation', 'Action', 'Client', 'User', 'Table', 'Time', 'Result']
                  .map((h, i) => (
                  <th key={h || i}
                      className={`px-3 py-2.5 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest ${i >= 7 ? 'text-right' : 'text-left'}`}
                      style={{ color: 'var(--text3)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 60).map((a) => {
                const expanded = open === a.id

                return (
                  <Fragment key={a.id}>
                    <tr onClick={() => setOpen(expanded ? null : a.id)} className="cursor-pointer"
                        style={{ borderTop: '1px solid var(--border)',
                                 background: expanded ? 'var(--bg2)' : undefined }}>
                      <td className="px-3 py-2.5" style={{ width: 26 }}>
                        {expanded ? <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />
                                  : <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />}
                      </td>
                      <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{when(a.at)}</td>
                      <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))] font-bold"
                          style={{ color: OP_TONE[a.operation] }}>{a.operation}</td>
                      <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{a.label}</td>
                      <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.clientName}</td>
                      <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.admin}</td>
                      <td className="px-3 py-2.5 font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.table}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-[length:calc(12.5px*var(--fz))]"
                          style={{ color: a.durationMs > 200 ? 'var(--warning)' : 'var(--text3)' }}>
                        {a.durationMs} ms
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <StatusBadge status={a.result === 'failed' ? 'critical' : 'healthy'} label={a.result} />
                      </td>
                    </tr>

                    {expanded && (
                      <tr style={{ background: 'var(--bg2)' }}>
                        <td colSpan={9} className="px-6 py-4">
                          <div className="grid gap-4"
                               style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
                            <AuditFacts title="Call" mono rows={[
                              ['Method', a.method], ['API', a.endpoint], ['Table', a.table],
                              ['Rows affected', num(a.rowsAffected)], ['Duration', `${a.durationMs} ms`]]} />
                            <AuditFacts title="Who" rows={[
                              ['User', a.admin], ['Client', a.clientName],
                              ['From', a.ip], ['When', when(a.at)], ['Reference', a.id]]} />
                            <div>
                              <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
                                 style={{ color: 'var(--text3)' }}>What changed</p>
                              {a.before == null && a.after == null ? (
                                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                                  Nothing — this was a read.
                                </p>
                              ) : (
                                <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                  <div className="rounded-lg border p-2.5"
                                       style={{ background: 'var(--danger-light)', borderColor: 'var(--danger)' }}>
                                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>Before</p>
                                    <p className="font-mono text-[length:calc(12.5px*var(--fz))] mt-1"
                                       style={{ color: 'var(--text)' }}>{a.before ?? '—'}</p>
                                  </div>
                                  <div className="rounded-lg border p-2.5"
                                       style={{ background: 'var(--success-light)', borderColor: 'var(--success)' }}>
                                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--success)' }}>After</p>
                                    <p className="font-mono text-[length:calc(12.5px*var(--fz))] mt-1"
                                       style={{ color: 'var(--text)' }}>{a.after ?? '—'}</p>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>

          <p className="px-4 py-2.5 text-[length:calc(12.5px*var(--fz))]"
             style={{ borderTop: '1px solid var(--border)', color: 'var(--text3)' }}>
            Showing {Math.min(60, rows.length)} of {num(rows.length)}
            {rows.length !== (audit.data ?? []).length && ` (filtered from ${num((audit.data ?? []).length)})`}
          </p>
        </div>
      </Async>
    </div>
  )
}

const OP_TONE = {
  INSERT: 'var(--success)', UPDATE: 'var(--warning)',
  DELETE: 'var(--danger)', VIEW: 'var(--text3)',
}

function AuditFacts({ title, rows, mono }) {
  return (
    <div>
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
         style={{ color: 'var(--text3)' }}>{title}</p>
      <dl className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className={`text-[length:calc(12.5px*var(--fz))] shrink-0 truncate ${mono ? 'font-mono' : ''}`}
                style={{ color: 'var(--text)', maxWidth: 200 }} title={String(v ?? '')}>{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
