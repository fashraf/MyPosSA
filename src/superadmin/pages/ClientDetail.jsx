import { Fragment, useEffect, useState } from 'react'
import Copyable from '../components/Copyable'
import {
  AtSign, BadgeCheck, Ban, RefreshCw, CheckCircle2, Database, FolderOpen, HardDrive, LifeBuoy,
  Clock, LogIn, Mail, Pencil, Phone, Rows3, ShoppingBag, Smartphone, Store, TrendingUp, User, Users,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { deviceService, tenantService, expiryService } from '../services'
import { Consequences, Heading, Note, Pill, Segmented, Stamp, Table, Tabs } from '../ayn'
import { LoginsTable, RecentActivity } from './Observe'
import { MonthCalendar } from './Calendar'
import MessagingAccount from '../components/MessagingAccount'
import { observability } from '../services'
import { ClientFailures, ClientTransactions, OrderSpeed, Sessions } from './Ops'
import { useToast } from '../toast'
import { Drawer as Window } from '../ayn'
import { Async, KpiSkeleton, PageHeader, Skeleton, StatusBadge } from '../components'
import HorizontalTimeline from '../components/Timeline'
import BigConfirm from '../components/BigConfirm'
import { ClientBadge } from '../components/ClientLogo'
import { LIFECYCLE } from '../services/devices'

import { ago, ConfirmDialog, Meter, num, onDate, sar, usePanel, when } from '../lib'
import DataTable from '../../lib/DataTable'

const TABS = ['Overview', 'Menu', 'Calendar', 'Messaging', 'Branches', 'Users', 'Sessions', 'Orders & printing', 'Failures', 'Sign-ins', 'ZATCA', 'Transactions', 'Usage',
              'Subscription', 'Activity', 'Data']

/* The reasons a client is deactivated, from master data rather than typed. */
const REASONS = [
  { value: 'non_payment', label: 'Non-payment' },
  { value: 'requested', label: 'Client requested closure' },
  { value: 'fraud', label: 'Suspected fraud or misuse' },
  { value: 'trial_ended', label: 'Trial ended without conversion' },
  { value: 'duplicate', label: 'Duplicate account' },
  { value: 'migration', label: 'Moved to another account' },
  { value: 'other', label: 'Other — see comment' },
]

export default function ClientDetail() {
  const { id } = useParams()
  const [tab, setTab] = useState('Overview')
  const [salesDay, setSalesDay] = useState(null)
  /* The branch you drilled into, if any. Held here rather than in a route so
     the tab keeps its filters when you come back out. */
  const [branch, setBranch] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)

  const client = usePanel(() => tenantService.get(id), [id])
  const branches = usePanel(() => tenantService.branches(id), [id])
  const devices = usePanel(() => tenantService.devices(id), [id])
  const users = usePanel(() => tenantService.users(id), [id])
  const [userDialog, setUserDialog] = useState(null)
  const [signInDialog, setSignInDialog] = useState(null)
  const [loginsFor, setLoginsFor] = useState(null)
  const usage = usePanel(() => tenantService.usage(id), [id])
  const sub = usePanel(() => tenantService.subscription(id), [id])
  const issues = usePanel(() => tenantService.issues(id), [id])
  const activity = usePanel(() => tenantService.activity(id), [id])
  const sales = usePanel(() => tenantService.transactions(id), [id])
  const hardware = usePanel(() => Promise.resolve([]), [id])

  const c = client.data

  const act = async (fn, reason) => {
    const result = await fn(reason)
    /* The audit row comes back from the service, so this cannot report success
       without something having been recorded. */
    setNotice(result.audit)
    setDialog(null)
    client.retry()
  }

  const axis = { fontSize: 11, fill: 'var(--text3)' }
  const tip = { contentStyle: { background: 'var(--card)', border: '1px solid var(--border)',
                                borderRadius: 8, fontSize: 12 } }

  return (
    <Async loading={client.loading} error={client.error} onRetry={client.retry}
           empty={!client.loading && !c} emptyProps={{ title: 'No such client' }}>
      {c && (
        <div className="space-y-5">
          <PageHeader
            title={<ClientBadge id={c.id} name={c.name} nameAr={c.nameAr} size={40} />}
            description={
              <span className="flex flex-wrap items-center gap-3">
                <span className="font-mono">Client ID: <Copyable value={c.id} /></span>
                <StatusBadge status={c.status} />
                <span>Plan: {c.plan}</span>
                <span>Subscription: {onDate(c.createdOn)} — {onDate(c.subscriptionEnds)}</span>
              </span>
            }
            actions={
              <div className="flex flex-wrap gap-2">
                <Btn icon={RefreshCw} label="Refresh" onClick={() => [client, branches, users, usage, sub, activity, sales].forEach((p) => p.retry?.())} />
                {c.status === 'suspended' ? (
                  <Btn icon={CheckCircle2} label="Activate" tone="success"
                       onClick={() => setDialog('activate')} />
                ) : (
                  <Btn icon={Ban} label="Suspend" tone="danger"
                       onClick={() => setDialog('suspend')} />
                )}
                <Btn icon={LifeBuoy} label="Support access" onClick={() => setDialog('support')} />
                <Btn icon={Ban} label="Close account" tone="danger" onClick={() => setDialog('close')} />
              </div>
            }
          />

          {/* Days remaining, large enough to read without looking for it. */}
          {c.daysToRenewal != null && (
            <div className="rounded-xl border px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2"
                 style={{ background: 'var(--card)', borderColor: 'var(--border)',
                          borderInlineStart: `3px solid ${
                            c.daysToRenewal < 0 ? 'var(--danger)'
                            : c.daysToRenewal <= 14 ? 'var(--warning)' : 'var(--success)'}` }}>
              <span className="flex items-baseline gap-2">
                <span className="font-mono font-bold text-2xl" style={{
                  color: c.daysToRenewal < 0 ? 'var(--danger)'
                       : c.daysToRenewal <= 14 ? 'var(--warning)' : 'var(--text)' }}>
                  {c.daysToRenewal < 0 ? Math.abs(c.daysToRenewal) : c.daysToRenewal}
                </span>
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  {c.daysToRenewal < 0 ? 'days overdue'
                   : c.isTrial ? 'days of trial left' : 'days of subscription left'}
                </span>
              </span>

              <Fact k="Plan" v={c.isTrial ? 'Free trial' : c.plan}
                    tone={c.isTrial ? 'var(--cyan)' : undefined} />
              {c.isTrial && (
                <>
                  <Fact k="Trial length" v={`${c.trialDays ?? 15} days`} />
                  <Fact k="Started" v={onDate(c.createdOn)} />
                </>
              )}
              <Fact k="Expires" v={onDate(c.subscriptionEnds)} />
              <Fact k="Users" v={num(c.users)} />
              <Fact k="Balance" v={c.balanceH ? sar(c.balanceH) : 'Nothing owed'}
                    tone={c.balanceH ? 'var(--danger)' : 'var(--success)'} />
            </div>
          )}

          {notice && (
            <div className="rounded-xl border p-3 flex items-start justify-between gap-3"
                 style={{ background: 'var(--success-light)', borderColor: 'var(--success)' }}>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--success)' }}>
                {notice.label} · recorded as {notice.id} at {when(notice.at)}
                {notice.reason ? ` · "${notice.reason}"` : ''}
              </p>
              <Link to="/superadmin/audit" className="text-[length:calc(12.5px*var(--fz))] shrink-0 hover:underline"
                    style={{ color: 'var(--success)' }}>Audit log</Link>
            </div>
          )}

          <div className="ayn-card">
            <Tabs value={tab} onChange={setTab} items={TABS} />

            {tab === 'Overview' && (
              <div className="p-5 space-y-5">
                {/* The journey first — it frames everything below it. */}
                <section>
                  <Heading>Client journey</Heading>
                  <div className="rounded-xl border px-3 py-2.5"
                       style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
                    <HorizontalTimeline compact points={journey(c)} />
                  </div>
                </section>

                {/* Who to call, in full. A name alone is not enough to act on. */}
                <section>
                  <p className="ayn-heading">Point of contact</p>
                  <div className="rounded-xl border p-4 grid gap-4"
                       style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                    {[
                      [User, 'Name', c.poc?.name],
                      [AtSign, 'Username', c.poc?.username],
                      [Phone, 'Mobile', c.poc?.mobile],
                      [Mail, 'Email', c.poc?.email],
                      [BadgeCheck, 'Role', c.poc?.role],
                    ].map(([Icon, k, v]) => (
                      <div key={k}>
                        <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--text3)' }}>
                          <Icon className="w-3.5 h-3.5" /> {k}
                        </p>
                        <p className="text-[length:calc(12.5px*var(--fz))] mt-1 truncate" style={{ color: 'var(--text)' }}
                           title={v ?? ''}>{v ?? '—'}</p>
                      </div>
                    ))}
                    <div>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Status</p>
                      <div className="mt-1">
                        <StatusBadge status={c.poc?.status === 'active' ? 'active' : 'suspended'} />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Today at this client, in the same shape as the point of contact. */}
                <ClientToday id={id} />

              <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                <Facts title="Scale" rows={[
                  ['Branches', num(c.branches)], ['POS devices', num(c.devices)],
                  ['Online', `${num(c.devicesOnline)} of ${num(c.devices)}`],
                  ['Users', num(c.users)], ['Transactions', num(c.transactions)],
                  ['Sales value', sar(c.salesH)]]} />

                <Facts title="Subscription" rows={[
                  ['Plan', c.plan], ['Status', c.status],
                  ['Start', onDate(c.createdOn)], ['Renewal', onDate(c.subscriptionEnds)],
                  ['Billing cycle', sub.data?.cycle ?? '—'], ['MRR', sar(c.mrrH)]]} />

                <Facts title="Registration" rows={[
                  ['Registered', onDate(c.createdOn)],
                  /* Who did it, not only when. The next question after "when
                     was this activated" is always "and by whom". */
                  ['Registered by', c.registeredBy ?? '—'],
                  /* Where the client was made: Ayn, the web sign-up page or the mobile app. */
                  ['Created from', ({ ayn: 'Ayn', web: 'Web sign-up', app: 'App sign-up' })[c.createdVia] ?? 'Ayn'],
                  ['Database', c.dbName ?? '—'],
                  ['Database login', c.dbIsolated ? 'Own login (isolated)' : 'Shared platform login'],
                  ['Activated', c.activatedAtUtc ? onDate(c.activatedAtUtc) : 'not yet'],
                  ['Activated by', c.activatedBy ?? 'not yet'],
                  ['City', c.region],
                  ['Business type', c.businessType]]} />

                <Facts title="Activity" rows={[
                  ['Last login', ago(c.lastLoginAt)],
                  ['Last transaction', ago(c.lastTransactionAt)],
                  ['Last POS sync', devices.data?.length
                    ? ago(devices.data.map((d) => d.lastSeenAt).sort().at(-1)) : '—'],
                  ['API error rate', `${c.apiErrorRate}%`]]} />

                {c.health?.reasons?.length > 0 && (
                  <div className="rounded-xl border p-4"
                       style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
                    <p className="ayn-heading"
                       style={{ color: 'var(--warning)' }}>Health signals</p>
                    <ul className="space-y-1">
                      {c.health.reasons.map((r) => (
                        <li key={r} className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>— {r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              </div>
            )}

            {tab === 'Branches' && (
              <Async loading={branches.loading} error={branches.error} onRetry={branches.retry}>
                <DataTable rows={branches.data ?? []} searchKeys={['name', 'city']}
                  /* Clicking a branch shows its devices — the next step down
                     from platform, to client, to branch, to device. */
                  onRowClick={(b) => { setBranch(b); setTab('POS') }}
                  columns={[
                    { key: 'name', label: 'Branch' },
                    { key: 'city', label: 'City', dim: true },
                    { key: 'devices', label: 'POS', align: 'right' },
                    { key: 'devicesOnline', label: 'Online', align: 'right',
                      render: (b) => (
                        <span style={{ color: b.devicesOnline < b.devices ? 'var(--warning)' : 'var(--text)' }}>
                          {b.devicesOnline}
                        </span>) },
                    { key: 'users', label: 'Users', align: 'right', dim: true },
                    { key: 'transactions', label: 'Transactions', align: 'right',
                      render: (b) => num(b.transactions) },
                  ]} />
              </Async>
            )}

            {tab === 'POS' && (
              <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
             skeleton={<KpiSkeleton count={5} />}>
                <>
                  {branch && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3"
                         style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                        Showing devices at <span style={{ color: 'var(--text)' }}>{branch.name}</span> only
                      </p>
                      <button onClick={() => setBranch(null)} className="text-[length:calc(12.5px*var(--fz))] hover:underline"
                              style={{ color: 'var(--primary)' }}>
                        Show every branch
                      </button>
                    </div>
                  )}
                <DataTable rows={(devices.data ?? []).filter((d) => !branch || d.branchId === branch.id)}
                  pageSize={25}
                  searchKeys={['id', 'branchName', 'firmware', 'ip']}
                  filters={[{ key: 'branchName', label: 'Branch' }, { key: 'status', label: 'Status' },
                            { key: 'firmware', label: 'Firmware' }]}
                  initialSort={{ key: 'secondsSince', dir: 'desc' }}
                  columns={[
                    { key: 'id', label: 'Device' },
                    { key: 'branchName', label: 'Branch', dim: true },
                    { key: 'type', label: 'Type', dim: true },
                    { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status === 'online' ? 'operational' : 'down'} label={d.status} /> },
                    /* Unknown, not "ready", when the device is offline — a stale
                       reading shown as current is the light that lies. */
                    { key: 'printer', label: 'Printer', dim: true },
                    { key: 'paper', label: 'Paper', dim: true },
                    { key: 'secondsSince', label: 'Last seen', dim: true,
                      render: (d) => ago(d.lastSeenAt) },
                    { key: 'firmware', label: 'Firmware', dim: true },
                    { key: 'ip', label: 'IP', dim: true },
                  ]} />
                </>
              </Async>
            )}

            {tab === 'Hardware' && (
              <Async loading={hardware.loading} error={hardware.error} onRetry={hardware.retry}
                     empty={(hardware.data ?? []).length === 0}
                     emptyProps={{ title: 'No hardware on the register',
                                   body: 'Nothing has been assigned to this client yet.' }}>
                <>
                  <p className="px-4 pt-4 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                    {/* The register, not the terminals. One is what we own and
                        sent them; the other is what is paired and trading. */}
                    Physical devices on the register assigned to this client.
                    The POS tab shows the terminals that are paired and trading.
                  </p>
                  <DataTable rows={hardware.data ?? []} pageSize={25}
                    searchKeys={['serial', 'name', 'manufacturer', 'model', 'branchName']}
                    filters={[{ key: 'status', label: 'Status' }, { key: 'branchName', label: 'Branch' },
                              { key: 'type', label: 'Type' }]}
                    columns={[
                      { key: 'serial', label: 'Serial' },
                      { key: 'name', label: 'Device',
                        render: (d) => `${d.manufacturer} ${d.model}` },
                      { key: 'type', label: 'Type', dim: true },
                      { key: 'branchName', label: 'Branch', dim: true },
                      { key: 'status', label: 'Status', render: (d) => (
                        <span className="inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))]"
                              style={{ color: 'var(--text2)' }}>
                          <span className="w-1.5 h-1.5 rounded-full"
                                style={{ background: LIFECYCLE[d.status]?.tone }} />
                          {LIFECYCLE[d.status]?.label ?? d.status}
                        </span>) },
                      { key: 'lastOnlineAt', label: 'Last online', dim: true,
                        render: (d) => (d.lastOnlineAt ? ago(d.lastOnlineAt) : '—') },
                      { key: 'warrantyEndsOn', label: 'Warranty', render: (d) => {
                        const left = Math.round((new Date(d.warrantyEndsOn) - Date.now()) / 864e5)
                        return (
                          <span style={{ color: left < 0 ? 'var(--text3)'
                                              : left < 90 ? 'var(--warning)' : 'var(--text2)' }}>
                            {left < 0 ? 'expired' : `${left} d`}
                          </span>) } },
                    ]} />
                </>
              </Async>
            )}

            {tab === 'Users' && (
              <Async loading={users.loading} error={users.error} onRetry={users.retry}
        skeleton={<div className="rounded-xl border" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}><Skeleton rows={8} columns={6} /></div>}>
                <>
                  <div className="px-4 pt-4">
                    <Note tone="info" title="Ayn creates only the admin">
                      The admin (highlighted) was created by Ayn when the client was added. The client's admin creates
                      every other account — cashiers, managers, kitchen — from their own POS.
                    </Note>
                  </div>
                  <DataTable rows={users.data ?? []} pageSize={25} onRowClick={(u) => setLoginsFor(u)}
                    searchKeys={['name', 'role', 'branchName', 'email', 'mobile']}
                    filters={[{ key: 'role', label: 'Role' }, { key: 'branchName', label: 'Branch' }]}
                    columns={[
                      { key: 'name', label: 'User', sortValue: (u) => (u.isAdmin ? ' ' : '') + (u.name ?? ''),
                        render: (u) => (
                          <span className="inline-flex items-center gap-2">
                            <span className={u.isAdmin ? 'font-semibold' : ''} style={{ color: 'var(--text)' }}>{u.name}</span>
                            {u.isAdmin && <Pill tone="info" title="Created by Ayn. Owns the client's account and creates the other users.">Admin</Pill>}
                          </span>) },
                      { key: 'email', label: 'Email', render: (u) => u.email ? <span dir="ltr" className="font-mono text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text)' }}>{u.email}</span> : <span style={{ color: 'var(--text3)' }}>—</span> },
                      { key: 'mobile', label: 'Mobile', render: (u) => u.mobile ? <span dir="ltr" className="font-mono text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text)' }}>{u.mobile}</span> : <span style={{ color: 'var(--text3)' }}>—</span> },
                      { key: 'hasPassword', label: 'Password', render: (u) => u.hasPassword === false ? <Pill tone="warn" title="Cannot sign in until a password is set (Forgot password, or Sign-in details here).">Not set</Pill> : <Pill tone="ok">Set</Pill> },
                      { key: 'role', label: 'Role', dim: true },
                      { key: 'createdBy', label: 'Created by', dim: true, render: (u) => u.createdBy ?? 'Client' },
                      { key: 'branchName', label: 'Branch', dim: true },
                      { key: 'lastLoginAt', label: 'Last login', dim: true,
                        render: (u) => ago(u.lastLoginAt) },
                      { key: 'status', label: 'Status',
                        render: (u) => <StatusBadge status={u.status === 'active' ? 'active' : 'suspended'} label={u.status === 'active' ? 'Active' : 'Deactivated'} /> },
                      { key: 'action', label: '', align: 'right',
                        render: (u) => (
                          <span className="inline-flex gap-3 whitespace-nowrap">
                            <button onClick={(e) => { e.stopPropagation(); setSignInDialog(u) }} className="text-[length:calc(12px*var(--fz))] font-semibold hover:underline" style={{ color: 'var(--text)' }}>Sign-in details</button>
                            <button onClick={(e) => { e.stopPropagation(); setUserDialog(u) }} className="text-[length:calc(12px*var(--fz))] font-semibold hover:underline"
                                    style={{ color: u.status === 'active' ? 'var(--danger)' : 'var(--success)' }}>{u.status === 'active' ? 'Deactivate' : 'Activate'}</button>
                          </span>) },
                    ]} />
                  {loginsFor && <UserLoginsDialog clientId={id} user={loginsFor} onClose={() => setLoginsFor(null)} />}
                  {signInDialog && <UserSignInDialog clientId={id} user={signInDialog} onClose={(changed) => { setSignInDialog(null); if (changed) users.retry() }} />}
                  {userDialog && <UserStatusDialog clientId={id} user={userDialog} onClose={(changed) => { setUserDialog(null); if (changed) users.retry() }} />}
                </>
              </Async>
            )}

            {tab === 'Usage' && (
              <Async loading={usage.loading} error={usage.error} onRetry={usage.retry}>
                {usage.data && (
                  <div className="p-5 space-y-5">
                    {/* The resources, each with its own icon — a wall of
                        numbers is read slower than the same numbers labelled
                        by what they are. */}
                    <div className="grid gap-3"
                         style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
                      <Resource icon={Database} label="Database size"
                                value={`${usage.data.database.sizeGb} GB`}
                                sub={`${num(usage.data.database.rows)} rows · ${usage.data.database.tables} tables`} />
                      <Resource icon={Rows3} label="Largest table"
                                value={num(usage.data.database.largestTableRows)}
                                sub={usage.data.database.largestTable} />
                      <Resource icon={FolderOpen} label="Files"
                                value={`${usage.data.files.sizeGb} GB`}
                                sub={`${num(usage.data.files.count)} files`} />
                      <Resource icon={HardDrive} label="Storage used"
                                value={`${usage.data.storage.used} GB`}
                                sub={usage.data.storage.limit == null
                                  ? 'No limit on this plan'
                                  : `of ${usage.data.storage.limit} GB`}
                                tone={usage.data.storage.percent >= 90 ? 'var(--danger)'
                                    : usage.data.storage.percent >= 75 ? 'var(--warning)' : undefined} />
                      <Resource icon={TrendingUp} label="Storage growth"
                                value={`+${usage.data.growth.storagePct}%`}
                                sub="month on month" />
                      <Resource icon={Rows3} label="Rows per day"
                                value={num(usage.data.growth.rowsPerDay)} sub="average" />
                      <Resource icon={Users} label="Users"
                                value={num(usage.data.users.used)}
                                sub={usage.data.users.limit ? `of ${usage.data.users.limit}` : 'No limit'} />
                      <Resource icon={Store} label="Branches"
                                value={num(usage.data.branches.used)}
                                sub={usage.data.branches.limit ? `of ${usage.data.branches.limit}` : 'No limit'} />
                      <Resource icon={Smartphone} label="POS terminals"
                                value={num(usage.data.devices.used)}
                                sub={usage.data.devices.limit ? `of ${usage.data.devices.limit}` : 'No limit'} />
                    </div>

                    <div>
                      <p className="ayn-heading">Against the plan</p>
                      <div className="space-y-4" style={{ maxWidth: 640 }}>
                        {[['Branches', usage.data.branches], ['POS devices', usage.data.devices],
                          ['Users', usage.data.users], ['Monthly transactions', usage.data.transactions],
                          ['Storage', usage.data.storage]].map(([label, m]) => (
                          <Meter key={label} label={label} {...m}
                                 format={label === 'Storage' ? (v) => `${v} GB` : num} />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </Async>
            )}

            {tab === 'Messaging' && <div className="p-4"><ClientMessaging id={id} /></div>}
            {tab === 'Calendar' && <div className="p-4"><MonthCalendar clientId={id} mode="sales" onDay={(date) => { setSalesDay(date); setTab('Transactions') }} /></div>}
            {tab === 'Transactions' && <div className="p-4"><ClientTransactions rows={sales.data ?? []} busy={sales.loading} onRefresh={sales.retry} day={salesDay} onClearDay={() => setSalesDay(null)} /></div>}

            {tab === 'Menu' && <MenuPanel clientId={id} />}
            {tab === 'Data' && <ClearDataPanel clientId={id} clientName={c.name} />}

            {tab === 'Subscription' && (
              <Async loading={sub.loading} error={sub.error} onRetry={sub.retry}>
                <div className="p-5 grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                  <Facts title="Subscription" rows={[
                    ['Reference', sub.data?.id], ['Plan', sub.data?.plan],
                    ['Cycle', sub.data?.cycle], ['Starts', onDate(sub.data?.startsOn)],
                    ['Renews', onDate(sub.data?.renewsOn)],
                    ['Days remaining', num(sub.data?.daysToRenewal)],
                    ['MRR', sar(sub.data?.mrrH)], ['ARR', sar(sub.data?.arrH)]]} />

                  <Facts title="Plan limits" rows={[
                    ['Branches', sub.data?.limits?.branches ?? 'Unlimited'],
                    ['POS devices', sub.data?.limits?.devices ?? 'Unlimited'],
                    ['Users', sub.data?.limits?.users ?? 'Unlimited'],
                    ['Transactions', sub.data?.limits?.transactions
                      ? num(sub.data.limits.transactions) : 'Unlimited'],
                    ['Storage', sub.data?.limits?.storageGb
                      ? `${sub.data.limits.storageGb} GB` : 'Unlimited']]} />
                </div>
              </Async>
            )}

            {tab === 'Audit' && (
              <Async loading={activity.loading} error={activity.error} onRetry={activity.retry}
                     empty={activity.data?.length === 0}>
                <DataTable rows={activity.data ?? []} pageSize={25}
                  initialSort={{ key: 'at', dir: 'desc' }}
                  searchKeys={['label', 'admin', 'action', 'table', 'endpoint']}
                  filters={[{ key: 'operation', label: 'Operation' }, { key: 'admin', label: 'User' },
                            { key: 'table', label: 'Table' }, { key: 'result', label: 'Result' }]}
                  columns={[
                    { key: 'at', label: 'When', render: (a) => when(a.at) },
                    { key: 'operation', label: 'Operation', render: (a) => (
                      <span className="font-bold" style={{ color: OP_TONE[a.operation] }}>{a.operation}</span>) },
                    { key: 'label', label: 'Action' },
                    { key: 'admin', label: 'User', dim: true },
                    { key: 'table', label: 'Table', dim: true },
                    { key: 'endpoint', label: 'API', dim: true },
                    /* Slow calls coloured, so they are noticed beside the action
                       that caused them. */
                    { key: 'durationMs', label: 'Time', align: 'right', render: (a) => (
                      <span style={{ color: a.durationMs > 200 ? 'var(--warning)' : 'var(--text3)' }}>
                        {a.durationMs} ms
                      </span>) },
                    { key: 'result', label: 'Result', render: (a) => (
                      <StatusBadge status={a.result === 'failed' ? 'critical' : 'healthy'} label={a.result} />) },
                  ]} />
              </Async>
            )}

            {tab === 'Activity' && (
              <Async loading={activity.loading} error={activity.error} onRetry={activity.retry}
                     empty={activity.data?.length === 0}>
                <DataTable rows={activity.data ?? []} pageSize={25}
                  initialSort={{ key: 'at', dir: 'desc' }}
                  searchKeys={['label', 'admin', 'action']}
                  columns={[
                    { key: 'at', label: 'When', render: (a) => when(a.at) },
                    { key: 'admin', label: 'Admin', dim: true },
                    { key: 'label', label: 'Action' },
                    { key: 'before', label: 'Before', dim: true },
                    { key: 'after', label: 'After', dim: true },
                    { key: 'result', label: 'Result',
                      render: (a) => <StatusBadge status={a.result === 'failed' ? 'critical' : 'healthy'} label={a.result} /> },
                  ]} />
              </Async>
            )}

            {tab === 'Sessions' && <div className="p-4"><Sessions clientId={id} embedded /></div>}
            {tab === 'Orders & printing' && <div className="p-4"><OrderSpeed clientId={id} embedded /></div>}
            {tab === 'Failures' && <div className="p-4"><ClientFailures clientId={id} /></div>}
            {tab === 'ZATCA' && <div className="p-4"><ClientZatcaLink id={id} /></div>}

            {tab === 'Sign-ins' && (
              <div className="p-4 space-y-4">
                <LoginsTable clientId={id} />
                <RecentActivity clientId={id} embedded />
              </div>
            )}

            {tab === 'Issues' && (
              <Async loading={issues.loading} error={issues.error} onRetry={issues.retry}
                     empty={issues.data?.length === 0}
                     emptyProps={{ title: 'No issues', body: 'Nothing has been raised for this client.' }}>
                <DataTable rows={issues.data ?? []}
                  searchKeys={['title', 'assignee']}
                  columns={[
                    { key: 'id', label: 'Reference' },
                    { key: 'title', label: 'Issue' },
                    { key: 'priority', label: 'Priority', render: (i) => <StatusBadge status={i.priority} /> },
                    { key: 'ageHours', label: 'Age', align: 'right', render: (i) => `${i.ageHours} h` },
                    { key: 'assignee', label: 'Assignee', dim: true },
                    { key: 'status', label: 'Status', dim: true },
                  ]} />
              </Async>
            )}
          </div>

          {dialog === 'suspend' && (
            <BigConfirm
              danger reasons={REASONS} title="Deactivate this client" subtitle={`${c.name} · ${c.id}`}
              confirmLabel="Deactivate client"
              warnings={[
                ...(c.balanceH > 0
                  ? [`This client owes ${sar(c.balanceH)}. Deactivating does not collect it, and they cannot pay while locked out.`]
                  : []),
                ...(c.daysToRenewal > 30
                  ? [`Their subscription still has ${num(c.daysToRenewal)} days to run.`]
                  : []),
              ]}
              /* Four figures, because these are the four that decide it: what
                 they owe, who loses access, whether the subscription is live,
                 and how much of it is still paid for. */
              facts={[
                { label: 'Balance', value: c.balanceH ? sar(c.balanceH) : 'Nothing owed',
                  note: c.balanceH ? 'cannot be paid while locked out' : 'settled',
                  tone: c.balanceH ? 'var(--danger)' : 'var(--success)' },
                { label: 'Users affected', value: num(c.users),
                  note: `across ${num(c.branches)} branches`, tone: 'var(--warning)' },
                { label: 'Subscription', value: c.status,
                  note: `ends ${onDate(c.subscriptionEnds)}` },
                { label: 'Days remaining', value: num(c.daysToRenewal),
                  note: `${num(c.devices)} devices go offline`,
                  tone: c.daysToRenewal > 30 ? 'var(--warning)' : undefined },
              ]}
              timeline={journey(c)}
              disables={[
                `All ${num(c.users)} users refused at sign-in, immediately`,
                'Anyone already signed in loses access when their session renews',
                `All ${num(c.devices)} POS devices stop syncing and cannot take payments`,
                'Their API access stops returning data',
                'Scheduled jobs and notifications for this client stop',
              ]}
              remains={[
                'Their database is untouched — no sales, stock or customers are deleted',
                'Their subscription keeps running and its dates do not change',
                'Their branches, devices and users all return on reactivation',
                'This deactivation is recorded with your reason and can be reversed',
              ]}
              onCancel={() => setDialog(null)}
              onConfirm={(reason) => act((r) => tenantService.suspend(id, r), reason)}
            />
          )}

          {dialog === 'close' && (
            <BigConfirm
              danger reasons={REASONS} title="Close this account" subtitle={`${c.name} · ${c.id}`}
              confirmLabel="Close account"
              warnings={c.balanceH > 0 ? [`This client owes ${sar(c.balanceH)}. Closing does not collect it.`] : []}
              facts={[
                { label: 'Users affected', value: num(c.users), note: 'all signed out', tone: 'var(--danger)' },
                { label: 'Subscription', value: 'Ends today', note: `was ${onDate(c.subscriptionEnds)}`, tone: 'var(--warning)' },
                { label: 'Database', value: 'Kept', note: 'not deleted', tone: 'var(--success)' },
                { label: 'Reversible', value: 'Yes', note: 'restore any time' },
              ]}
              timeline={journey(c)}
              disables={[
                'Everyone at this client is refused at sign-in, immediately',
                `${c.url ?? 'Their address'} stops answering`,
                'The subscription ends today; no renewal is offered',
                'POS devices stop taking sales',
              ]}
              remains={[
                'The client database is kept, not dropped (ZATCA requires records for 6 years)',
                'Users, sales, invoices and settings stay as they are',
                'Restoring the account brings everything back exactly as it was',
                'This closure is recorded with your reason',
              ]}
              onCancel={() => setDialog(null)}
              onConfirm={(reason) => act(async (r) => { await expiryService.cancel(id, r); return tenantService.suspend(id, r) }, reason)}
            />
          )}

          {dialog === 'activate' && (
            <ConfirmDialog
              title="Activate this client"
              body={`${c.name} will be able to sign in again.`}
              consequences={['Users can sign in, if their licence is current',
                             'POS devices resume syncing']}
              confirmLabel="Activate"
              onCancel={() => setDialog(null)}
              onConfirm={() => act(() => tenantService.activate(id))}
            />
          )}

          {dialog === 'support' && (
            <ConfirmDialog
              requireReason title="Support access"
              body={`You are about to access ${c.name}. Your actions will be logged.`}
              consequences={[
                'You act inside their tenant as Super Admin',
                'Every action during the session is recorded against you',
                'The client can see that a support session took place',
              ]}
              confirmLabel="Start support session"
              onCancel={() => setDialog(null)}
              onConfirm={(reason) => act((r) => tenantService.startSupportSession(id, r), reason)}
            />
          )}
        </div>
      )}
    </Async>
  )
}

/**
 * The five moments that matter, with the gap between each.
 *
 * Built from the client's own dates, so it can never disagree with the record
 * shown beside it.
 */
function journey(c) {
  const days = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 864e5) : null)
  const gap = (n) => (n == null ? null : n === 0 ? 'same day' : `${n} days`)

  return [
    { label: 'Registered', value: onDate(c.createdOn), done: true },
    { label: 'Activated', value: c.activatedAtUtc ? onDate(c.activatedAtUtc) : 'not yet',
      done: Boolean(c.activatedAtUtc), gap: gap(days(c.createdOn, c.activatedAtUtc)) },
    { label: 'First login', value: c.firstLoginOn ? onDate(c.firstLoginOn) : 'never',
      done: Boolean(c.firstLoginOn), tone: 'var(--cyan)',
      gap: gap(days(c.activatedAtUtc, c.firstLoginOn)) },
    { label: c.renewals ? `Renewed ×${c.renewals}` : 'Not renewed',
      value: c.lastRenewedOn ? onDate(c.lastRenewedOn) : '—',
      done: Boolean(c.lastRenewedOn), tone: 'var(--success)' },
    { label: 'Expires', value: onDate(c.subscriptionEnds), done: false, tone: 'var(--warning)',
      gap: c.daysToRenewal >= 0 ? `${c.daysToRenewal} left` : `${Math.abs(c.daysToRenewal)} overdue` },
  ]
}

const OP_TONE = {
  INSERT: 'var(--success)', UPDATE: 'var(--warning)',
  DELETE: 'var(--danger)', VIEW: 'var(--text3)',
}

/** One resource, with the icon that says what it is. */
function Resource({ icon: Icon, label, value, sub, tone }) {
  return (
    <div className="rounded-xl border p-3" title={`${label} — ${value}`}
         style={{ background: 'var(--card)', borderColor: 'var(--border)',
                  borderInlineStart: `2px solid ${tone ?? 'var(--primary)'}` }}>
      <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--text3)' }}>
        <Icon className="w-3.5 h-3.5" style={{ color: tone ?? 'var(--primary)' }} /> {label}
      </p>
      <p className="font-mono font-bold text-[length:calc(15px*var(--fz))] mt-1" style={{ color: tone ?? 'var(--text)' }}>{value}</p>
      {sub && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{sub}</p>}
    </div>
  )
}

function Fact({ k, v, tone }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{k}</span>
      <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: tone ?? 'var(--text)' }}>{v}</span>
    </span>
  )
}

function Facts({ title, rows }) {
  return (
    <div>
      <p className="ayn-heading">{title}</p>
      <dl className="space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Btn({ icon: Icon, label, tone, onClick }) {
  const styles = {
    danger: { color: 'var(--danger)', borderColor: 'var(--danger)' },
    success: { color: 'var(--success)', borderColor: 'var(--success)' },
  }[tone] ?? { color: 'var(--text)', borderColor: 'var(--border)' }

  return (
    <button onClick={onClick} disabled={!onClick}
            className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ background: 'var(--card2)', ...styles }}>
      <Icon className="w-4 h-4" /> {label}
    </button>
  )
}


/** Deactivate / activate one of the client's users (usually the admin), with what it means. */
/**
 * Clear a client's old data (test sales, demo products, store modules, the audit log) so it starts clean.
 * People, roles, branches and the company profile always stay. Shows the counts first; the client's name confirms.
 */
function ClearDataPanel({ clientId, clientName }) {
  const toast = useToast()
  const counts = usePanel(() => observability.dataCounts(clientId), [clientId])
  const [pick, setPick] = useState({ sales: false, products: false, store: false, audit: false })
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const c = counts.data ?? {}
  const any = Object.values(pick).some(Boolean)
  const options = [
    ['sales', 'Sales and orders', `${c.sales ?? 0} sales · ${c.sessions ?? 0} restaurant days · ${c.creditNotes ?? 0} returns. Invoice numbers restart at 1.`],
    ['products', 'Products and stock', `${c.products ?? 0} products · ${c.categories ?? 0} categories · ${c.movements ?? 0} stock movements.`],
    ['store', 'Everything else in the business', `Customers, discounts, expenses, payroll, cash, ledger, vendors (${c.storeModules ?? 0} modules). Devices start these over.`],
    ['audit', 'Audit log', `${c.audit ?? 0} entries.`],
  ]
  const run = async () => {
    setBusy(true)
    try {
      const r = await observability.clearData(clientId, { ...pick, confirm })
      toast.success('Cleared', (r.cleared ?? []).join('; '))
      setPick({ sales: false, products: false, store: false, audit: false }); setConfirm(''); counts.retry()
    } catch (e) { toast.error('Could not clear', e.message) } finally { setBusy(false) }
  }
  return (
    <div className="p-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="ayn-card p-4 space-y-3">
        <Heading>Clear old data</Heading>
        {options.map(([key, label, sub]) => (
          <label key={key} className="flex items-start gap-3 py-2 border-b border-dotted last:border-0" style={{ borderColor: 'var(--border)' }}>
            <input type="checkbox" className="mt-1" checked={pick[key]} onChange={(e) => setPick((p) => ({ ...p, [key]: e.target.checked }))} data-testid={`clear-${key}`} />
            <span><span className="block font-semibold" style={{ color: 'var(--text)' }}>{label}</span>
              <span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>{counts.loading ? 'Counting…' : sub}</span></span>
          </label>
        ))}
        <label className="block pt-2"><span className="text-[length:calc(12px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Type the client's name to confirm: <b style={{ color: 'var(--text)' }}>{clientName}</b></span>
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1 w-full h-9 px-3 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)' }} data-testid="clear-confirm" /></label>
        <button onClick={run} disabled={!any || busy || confirm.trim().toLowerCase() !== clientName.trim().toLowerCase()}
                className="h-9 px-4 rounded-lg font-semibold disabled:opacity-40" style={{ background: 'var(--danger)', color: '#fff' }} data-testid="clear-run">
          {busy ? 'Clearing…' : 'Clear the chosen data'}
        </button>
      </div>
      <div className="space-y-3">
        <Note tone="warn" title="This cannot be undone">The chosen data is deleted from this client's database. Take a backup first if you may need it.</Note>
        <div className="ayn-card p-4">
          <Heading>Always kept</Heading>
          <dl className="ayn-dl">
            <div><dt>People</dt><dd>{c.people ?? '—'}</dd></div>
            <div><dt>Branches</dt><dd>{c.branches ?? '—'}</dd></div>
            <div><dt>Company profile, roles, messaging</dt><dd>Kept</dd></div>
          </dl>
        </div>
      </div>
    </div>
  )
}

/** Everything one person did to sign in: completed sign-ins (and how), failures, device and IP. */
function UserLoginsDialog({ clientId, user, onClose }) {
  const [days, setDays] = useState(90)
  const r = usePanel(() => observability.userLogins(clientId, user.id, days), [clientId, user.id, days])
  const d = r.data
  return (
    <Window open onClose={onClose} title={`Sign-ins · ${user.name}`}
            subtitle={[user.email, user.mobile, user.role].filter(Boolean).join(' · ')}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']]} />
          {d && <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            <b style={{ color: 'var(--text)' }}>{d.succeeded}</b> signed in · <b style={{ color: d.failed ? 'var(--danger)' : 'var(--text)' }}>{d.failed}</b> failed
            {d.last && <> · last <Stamp at={d.last} /></>}
          </span>}
        </div>
        {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}
        <div className="ayn-card overflow-hidden">
          <Table pageSize={25} rows={(d?.items ?? []).map((x, i) => ({ ...x, id: i }))} empty={r.loading ? 'Reading…' : 'No sign-ins in this period.'}
            columns={[
              ['When', (x) => <Stamp at={x.at} />],
              ['Result', (x) => <Pill tone={x.ok ? 'ok' : 'bad'}>{x.ok ? 'Signed in' : 'Failed'}</Pill>],
              ['How', (x) => <span style={{ color: 'var(--text)' }}>{x.method}</span>],
              ['Device', (x) => x.device ?? '—'],
              ['IP address', (x) => <span className="font-mono">{x.ip ?? '—'}</span>],
              ['Reason', (x) => <span style={{ color: x.reason ? 'var(--danger)' : 'var(--text3)' }}>{x.reason ?? '—'}</span>, { max: 320 }],
            ]} />
        </div>
      </div>
    </Window>
  )
}

/** Change a user's email, mobile or password (when they cannot sign in). Shows exactly what will change before saving. */
function UserSignInDialog({ clientId, user, onClose }) {
  const toast = useToast()
  const [email, setEmail] = useState(user.email ?? '')
  const [mobile, setMobile] = useState(user.mobile ?? '')
  const [password, setPassword] = useState('')
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const changes = [
    email.trim().toLowerCase() !== (user.email ?? '').toLowerCase() && ['Email', user.email || '—', email.trim().toLowerCase()],
    mobile.trim() !== (user.mobile ?? '') && ['Mobile', user.mobile || '—', mobile.trim()],
    password && ['Password', user.hasPassword ? 'Set' : 'Not set', 'New password'],
  ].filter(Boolean)
  const problem = password && password.length < 8 ? 'The password needs at least 8 characters.'
    : email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ? 'That email does not look right.' : null
  const save = async () => {
    setBusy(true)
    try {
      await observability.setUserSignIn(clientId, user.id, { email: email.trim() || null, mobile: mobile.trim() || null, password: password || null })
      toast.success('Saved', `${user.name}: ${changes.map((c) => c[0].toLowerCase()).join(', ')} changed`)
      onClose(true)
    } catch (e) { toast.error('Could not save', e.message); setReview(false) } finally { setBusy(false) }
  }
  const field = 'mt-1 w-full h-9 px-3 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))]'
  return (
    <Window open onClose={() => onClose(false)} title={`Sign-in details · ${user.name}`} subtitle="Email and mobile both work for signing in. The password is never shown."
            actions={review
              ? <span className="inline-flex gap-2"><button onClick={() => setReview(false)} className="h-8 px-3 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-semibold" style={{ borderColor: 'var(--border)' }}>Back</button>
                  <button onClick={save} disabled={busy} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-semibold disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>{busy ? 'Saving…' : 'Confirm and save'}</button></span>
              : <button onClick={() => setReview(true)} disabled={!changes.length || !!problem} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-semibold disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>Review changes</button>}>
      <div className="max-w-2xl space-y-4">
        {review ? (
          <div className="ayn-card p-4">
            <div className="ayn-heading">You are about to change</div>
            <dl className="ayn-dl">
              {changes.map(([k, from, to]) => <div key={k}><dt>{k}</dt><dd><span style={{ color: 'var(--text3)', fontWeight: 500 }}>{from}</span> → {to}</dd></div>)}
            </dl>
            <p className="mt-3 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Recorded in the client's audit log (what changed, never the password).</p>
          </div>
        ) : (
          <>
            <label className="block"><span className="text-[length:calc(12px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Email (unique across all clients)</span>
              <input dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={field} style={{ borderColor: 'var(--border)' }} /></label>
            <label className="block"><span className="text-[length:calc(12px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Mobile</span>
              <input dir="ltr" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="05xxxxxxxx" className={field} style={{ borderColor: 'var(--border)' }} /></label>
            <label className="block"><span className="text-[length:calc(12px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>New password (leave empty to keep the current one)</span>
              <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} style={{ borderColor: 'var(--border)' }} /></label>
            {problem && <Note tone="bad" title={problem} />}
            {!user.hasPassword && <Note tone="warn" title="No password yet">This person cannot sign in until a password is set here or with Forgot password.</Note>}
          </>
        )}
      </div>
    </Window>
  )
}

function UserStatusDialog({ clientId, user, onClose }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const deactivating = user.status === 'active'
  const save = async () => {
    try {
      await observability.setUserStatus(clientId, user.id, !deactivating, reason || null)
      toast.success(deactivating ? 'User deactivated' : 'User activated', `${user.name}`)
      onClose(true)
    } catch (e) { toast.error('Could not update', e.message) }
  }
  return (
    <Window open onClose={() => onClose(false)} title={`${deactivating ? 'Deactivate' : 'Activate'} ${user.name}${user.isAdmin ? ' (admin)' : ''}`}
            subtitle={user.username}
            actions={<button onClick={save} disabled={deactivating && !reason.trim()} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                             style={{ background: deactivating ? 'var(--danger)' : 'var(--success)', color: '#fff' }}>{deactivating ? 'Deactivate' : 'Activate'}</button>}>
      <div className="max-w-2xl space-y-3">
        <div className="rounded-xl border p-3.5 text-[length:calc(12.5px*var(--fz))]" style={{ background: deactivating ? 'var(--warning-light)' : 'var(--success-light)', borderColor: 'var(--border)' }}>
          <p className="font-semibold mb-1" style={{ color: 'var(--text)' }}>What happens</p>
          {deactivating ? (
            <ul className="list-disc ps-4 space-y-0.5" style={{ color: 'var(--text2)' }}>
              <li>{user.name} is refused at sign-in straight away and signed out of every device.</li>
              {user.isAdmin && <li>This is the client's admin: nobody at the client can add or change users until an admin is active again.</li>}
              <li>Their sales, sessions and history are kept; nothing is deleted.</li>
              <li>The client keeps working for everyone else. You can activate {user.name} again at any time.</li>
            </ul>
          ) : <p style={{ color: 'var(--text2)' }}>{user.name} can sign in again with their existing password.</p>}
        </div>
        {deactivating && (
          <label className="block">
            <span className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Reason (recorded in the audit log)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Left the company" className="mt-1 w-full h-9 px-3 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)' }} />
          </label>
        )}
      </div>
    </Window>
  )
}

function ClientZatcaLink({ id }) {
  return (
    <div className="ayn-card p-4 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
      ZATCA setup and the signed invoices for this client are on the <Link to={`/superadmin/zatca?client=${id}`} className="underline" style={{ color: 'var(--text)' }}>ZATCA phase 2</Link> screen (click the client there).
    </div>
  )
}

/** Client → Messaging: follow the default account or use the client's own; test sends land in its message log. */
function ClientMessaging({ id }) {
  const [hasDefault, setHasDefault] = useState(true)
  return (
    <MessagingAccount clientId={id} hasDefault={hasDefault}
      load={() => observability.clientMessaging(id).then((r) => { setHasDefault(r.hasDefault); return r.profile })}
      save={(body) => observability.saveClientMessaging(id, body)}
      test={(body) => observability.testClientMessaging(id, body)} />
  )
}

/** Client → Overview → Today: the day's session (when it opened), sign-ins (how many, first and last person), orders. */
function ClientToday({ id }) {
  const t = usePanel(() => observability.today(id), [id])
  const d = t.data
  const session = d?.sessions?.[0]
  const logins = d?.logins ?? []
  const byTime = [...logins].sort((a, b) => new Date(a.first) - new Date(b.first))
  const first = byTime[0]
  const last = [...logins].sort((a, b) => new Date(b.last) - new Date(a.last))[0]
  const clock = (at) => (at ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—')
  const cells = [
    [Clock, "Today's session", session ? `#${session.sessionNo} · opened ${clock(session.openedAt)}` : 'Not opened today',
      session ? `${session.openedBy ?? '—'}${session.closedAt ? ` · closed ${clock(session.closedAt)}` : ' · open now'}` : null],
    [LogIn, 'Sign-ins today', num(d?.totals?.logins ?? 0), `${num(d?.totals?.people ?? 0)} people`],
    [User, 'First in', first ? first.name : '—', first ? clock(first.first) : null],
    [User, 'Last in', last ? last.name : '—', last ? clock(last.last) : null],
    [ShoppingBag, 'Orders today', num(d?.totals?.orders ?? 0), sar(d?.totals?.salesH ?? 0)],
  ]
  return (
    <section>
      <p className="ayn-heading">
        Today{d?.day ? ` · ${d.day}` : ''}
      </p>
      <div className="rounded-xl border p-4 grid gap-4"
           style={{ background: 'var(--bg2)', borderColor: 'var(--border)', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {t.error ? <p style={{ color: 'var(--danger)' }}>{t.error.message}</p> : cells.map(([Icon, k, v, sub]) => (
          <div key={k} className="min-w-0">
            <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--text3)' }}><Icon className="w-3.5 h-3.5" /> {k}</p>
            <p className="text-[length:calc(12.5px*var(--fz))] mt-1 truncate font-medium" style={{ color: 'var(--text)' }} title={String(v)}>{t.loading && !d ? '…' : v}</p>
            {sub && <p className="text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{sub}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

/* Menu & type: the client's kind of business and which menu entries its POSMAIN shows. Same defaults as POSMAIN
   (src/config/menuByType.ts); only differences from the defaults are stored. */
const BUSINESS_TYPES = [['retail', 'Retail'], ['grocery', 'Grocery'], ['restaurant', 'Restaurant'], ['cafe', 'Café'], ['barber', 'Barber'],
  ['salon', 'Salon'], ['laundry', 'Laundry'], ['repair', 'Repair shop'], ['professional', 'Professional services'], ['education', 'Education'],
  ['wholesale', 'Wholesale'], ['other', 'Other']]
const MENU_GROUPS = [
  ['Main menu', [['kitchen', 'Kitchen'], ['collection', 'Collection & dispatch']]],
  ['Operations', [['restaurant', 'Business day']]],
  ['Manage', [['catalog', 'Products & services'], ['inventory', 'Inventory'], ['ingredients', 'Ingredients'], ['vendors', 'Vendors'],
    ['customers', 'Customers'], ['discounts', 'Discounts'], ['finance', 'Finance'], ['zatca', 'ZATCA e-invoices']]],
  ['Settings', [['bills', 'Bill builder'], ['devices', 'Devices']]],
]
const ENTRIES = MENU_GROUPS.flatMap(([, items]) => items.map(([k]) => k))
const INDUSTRY = (t) => (['restaurant', 'cafe', 'bakery'].includes(t) ? 'food' : ['retail', 'grocery', 'wholesale'].includes(t) ? 'retail'
  : ['barber', 'salon'].includes(t) ? 'beauty' : t === 'laundry' ? 'laundry' : ['repair', 'professional', 'education'].includes(t) ? 'services' : t ? 'more' : null)
const OFF = { food: [], retail: ['kitchen', 'collection', 'ingredients'], beauty: ['kitchen', 'collection', 'ingredients'],
  laundry: ['kitchen', 'ingredients'], services: ['kitchen', 'collection', 'ingredients'], more: ['kitchen', 'ingredients'] }
const defaultOn = (type, e) => { const i = INDUSTRY(type); return !i || !OFF[i].includes(e) }
const resolveMenu = (type, o) => Object.fromEntries(ENTRIES.map((e) => [e, o?.[e] ?? defaultOn(type, e)]))

function MenuPanel({ clientId }) {
  const toast = useToast()
  const cfg = usePanel(() => observability.menu(clientId), [clientId])
  const [type, setType] = useState('')
  const [on, setOn] = useState(resolveMenu('', {}))
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!cfg.data) return
    setType(cfg.data.businessType ?? ''); setOn(resolveMenu(cfg.data.businessType, cfg.data.overrides))
  }, [cfg.data])
  const savedType = cfg.data?.businessType ?? ''
  const saved = resolveMenu(savedType, cfg.data?.overrides)
  const dirty = type !== savedType || ENTRIES.some((e) => on[e] !== saved[e])
  const save = async () => {
    setBusy(true)
    try {
      const overrides = Object.fromEntries(ENTRIES.filter((e) => on[e] !== defaultOn(type, e)).map((e) => [e, on[e]]))
      await observability.saveMenu(clientId, { businessType: type || null, overrides })
      toast.success('Menu saved', 'The client sees it the next time POSMAIN loads.'); cfg.retry()
    } catch (e) { toast.error('Could not save the menu', e.message) } finally { setBusy(false) }
  }
  return (
    <div className="p-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" data-testid="client-menu">
      <div className="ayn-card p-4 space-y-4">
        <div>
          <Heading>Kind of business</Heading>
          <select value={type} onChange={(e) => { setType(e.target.value); setOn(resolveMenu(e.target.value, {})) }}
                  className="mt-2 w-full sm:w-72 h-9 px-3 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }} data-testid="menu-type">
            <option value="">Not set (full menu)</option>
            {BUSINESS_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <p className="mt-1 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>Sets the recommended menu. Changing it starts the switches again from that type.</p>
        </div>
        {MENU_GROUPS.map(([group, items]) => (
          <div key={group}>
            <div className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text3, var(--text2))' }}>{group}</div>
            {items.map(([k, label]) => {
              const rec = defaultOn(type, k)
              return (
                <label key={k} className="flex items-center gap-3 py-2 border-b border-dotted last:border-0 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                  <span className="flex-1">
                    <span className="block font-semibold" style={{ color: on[k] ? 'var(--text)' : 'var(--text2)' }}>{label}</span>
                    <span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                      {rec ? 'Recommended' : 'Not usually needed'}{on[k] !== rec ? ' · changed' : ''}
                    </span>
                  </span>
                  <input type="checkbox" className="h-4 w-4" checked={on[k]} onChange={(e) => setOn((o) => ({ ...o, [k]: e.target.checked }))} data-testid={`menu-${k}`} />
                </label>
              )
            })}
          </div>
        ))}
        <div className="flex gap-2 justify-end">
          <button onClick={() => setOn(resolveMenu(type, {}))} className="h-9 px-3 rounded-lg border font-semibold" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Use recommended</button>
          <button onClick={save} disabled={!dirty || busy} className="h-9 px-4 rounded-lg font-semibold disabled:opacity-40" style={{ background: 'var(--accent, #1e3a8a)', color: '#fff' }} data-testid="menu-save">Save menu</button>
        </div>
      </div>
      <div className="ayn-card p-4 space-y-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text2)' }}>
        <Heading>How it works</Heading>
        <p>The client's POSMAIN menu follows this: sidebar, phone menu, quick links, search and dashboard shortcuts.</p>
        <p>Always shown: Dashboard, Point of Sale, Sales, Users, Roles, Branches, Company, Settings.</p>
        <p>Hiding an entry hides it from the menu only. No data is deleted and permissions do not change.</p>
      </div>
    </div>
  )
}
