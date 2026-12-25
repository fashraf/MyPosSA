import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClientBadge } from '../components/ClientLogo'
import { Link } from 'react-router-dom'
import { markFetched, onRefresh } from '../fresh'
import {
  Activity, AlertTriangle, Bug, CheckCircle2, Clock, Database, Eye, Globe, HardDrive, HeartPulse, KeyRound, LogIn, MonitorSmartphone,
  PencilLine, RefreshCw, Server, Timer, Users2, Wifi, Zap,
} from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { useToast } from '../toast'
import { sar } from '../lib'
import {
  Bars, Drawer, Meter, Note, Panel, Pill, Segmented, Spark, Stamp, StatCard, Table, Toolbar, ago, bytes, ms, num, when,
} from '../ayn'

/** Loads once, again on refresh, and every `every` ms when set. */
function useData(load, deps = [], every = 0) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const run = useCallback(() => {
    setBusy(true)
    return load().then((d) => { setData(d); setError(''); markFetched() }).catch((e) => setError(e.message)).finally(() => setBusy(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  useEffect(() => onRefresh(run), [run])
  /* `every` is kept for callers but no longer polls: data is read on open and on Refresh only. */
  void every
  return { data, error, busy, reload: run }
}

function Refresh({ busy, onClick, at }) {
  return (
    <button onClick={onClick} className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12px*var(--fz))]"
            style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }} title="Read the figures again now">
      <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> {at ? `Read ${ago(at)}` : 'Refresh'}
    </button>
  )
}

function Failed({ error, unreachable }) {
  return (
    <>
      {error && <Note tone="bad" title="Could not load">{error}</Note>}
      {unreachable?.length > 0 && (
        <Note tone="warn" title={`${unreachable.length} client database${unreachable.length === 1 ? '' : 's'} could not be read`}>
          {unreachable.map((u) => `${u.client}: ${u.error}`).join(' · ')}
        </Note>
      )}
    </>
  )
}

const statusTone = (s) => (s === 'operational' ? 'ok' : s === 'degraded' ? 'warn' : s === 'down' ? 'bad' : 'neutral')
const statusWord = (s) => ({ operational: 'Operational', degraded: 'Degraded', down: 'Down' }[s] ?? s)

/*══════════════════════════════════════════ System health ══*/

export function SystemHealth() {
  const { data: d, error, busy, reload } = useData(() => observability.system(), [], 60000)
  const [open, setOpen] = useState(null)

  return (
    <div className="space-y-4">
      <PageHeader icon={HeartPulse} title="System health" description="The application, the API and every database, live. Click a card for detail."
                  actions={<Refresh busy={busy} onClick={reload} at={d?.readAtUtc} />} />
      <Failed error={error} unreachable={d?.database?.unreachable} />
      {d && (
        <>
          <div className="ayn-grid">
            <StatCard icon={Server} label="Application" value={statusWord(d.app.status)} tone={statusTone(d.app.status)}
                      sub={`Up ${Math.round(d.app.uptimeMinutes / 60)} h · ${d.app.memoryMb} MB`} onClick={() => setOpen('app')}
                      title={`Environment ${d.app.environment}. Started ${when(d.app.startedAtUtc)}.`} />
            <StatCard icon={Zap} label="API" value={statusWord(d.api.status)} tone={statusTone(d.api.status)}
                      sub={`${num(d.api.requests24h)} requests · 24 h`} chart={<Spark data={d.api.requestsByHour} color="var(--cyan)" />} onClick={() => setOpen('api')} />
            <StatCard icon={Timer} label="API speed (p95)" value={ms(d.api.p95Ms)} tone={d.api.p95Ms >= d.api.slowThresholdMs ? 'warn' : 'ok'}
                      sub={`avg ${ms(d.api.avgMs)} · ${d.api.slow24h} slow`} chart={<Spark data={d.api.latencyByHour} color="var(--purple)" />}
                      alert={d.api.slow24h ? `${d.api.slow24h} requests took over ${ms(d.api.slowThresholdMs)}` : null} onClick={() => setOpen('api')} />
            <StatCard icon={AlertTriangle} label="API errors" value={`${d.api.errorRatePct}%`} tone={d.api.errors24h ? 'bad' : 'ok'}
                      sub={`${d.api.errors24h} server errors · 24 h`} chart={<Bars data={d.api.errorsByHour} color="var(--danger)" />}
                      alert={d.api.errors24h ? 'Server errors in the last 24 hours' : null} onClick={() => setOpen('api')} />
            <StatCard icon={Database} label="Databases" value={statusWord(d.database.status)} tone={statusTone(d.database.status)}
                      sub={`${d.app.clientsReachable}/${d.app.clients} clients reachable`} onClick={() => setOpen('db')} />
            <StatCard icon={HardDrive} label="Database size" value={bytes(d.database.totalBytes)} sub={`control ${bytes(d.database.controlBytes)}`}
                      chart={<Meter value={d.database.totalBytes} max={Math.max(d.database.totalBytes * 1.5, 10 * 1024 ** 3)} />} onClick={() => setOpen('db')} />
            <StatCard icon={Activity} label="SQL queries" value={num(d.database.queries24h)} tone={d.database.slowQueries24h ? 'warn' : 'ok'}
                      sub={`avg ${ms(d.database.avgQueryMs)} · ${d.database.slowQueries24h} slow`} chart={<Spark data={d.database.queriesByHour} color="var(--success)" />}
                      alert={d.database.slowQueries24h ? `${d.database.slowQueries24h} queries over ${ms(d.database.slowThresholdMs)}` : null}
                      onClick={() => setOpen('sql')} />
            <StatCard icon={Eye} label="Last read" value={ago(d.lastRead?.at)} sub={d.lastRead ? `${d.lastRead.client} · ${d.lastRead.user ?? 'anonymous'}` : 'No reads yet'}
                      title={d.lastRead ? `${d.lastRead.path}\n${when(d.lastRead.at)}` : undefined} onClick={() => setOpen('rw')} />
            <StatCard icon={PencilLine} label="Last write" value={ago(d.lastWrite?.at)} sub={d.lastWrite ? `${d.lastWrite.client} · ${d.lastWrite.user ?? '—'}` : 'No changes yet'}
                      title={d.lastWrite ? `${d.lastWrite.what}\n${when(d.lastWrite.at)}` : undefined} onClick={() => setOpen('rw')} />
            <StatCard icon={LogIn} label="Last sign-in" value={ago(d.lastLogin?.at)} sub={d.lastLogin ? `${d.lastLogin.user} · ${d.lastLogin.client}` : 'No sign-ins yet'}
                      title={d.lastLogin ? `${d.lastLogin.user} at ${d.lastLogin.client}\nfrom ${d.lastLogin.ip ?? 'unknown address'} · ${when(d.lastLogin.at)}` : undefined}
                      onClick={() => setOpen('logins')} />
            <StatCard icon={KeyRound} label="Sign-ins · 24 h" value={num(d.logins.succeeded24h)} tone={d.logins.failed24h > 5 ? 'warn' : 'neutral'}
                      sub={`${d.logins.failed24h} failed`} chart={<Bars data={d.logins.byHour} color="var(--primary)" />}
                      alert={d.logins.failed24h > 5 ? 'Many failed sign-ins' : null} onClick={() => setOpen('logins')} />
          </div>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Panel title="Who signed in" subtitle="Latest sign-ins across every client" pad={false}
                   right={<Link to="/superadmin/analytics/activity" className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>All activity →</Link>}>
              <Table rows={d.logins.recent} empty="No sign-ins yet." columns={[
                ['When', (r) => <span title={when(r.at)}>{ago(r.at)}</span>],
                ['User', (r) => <span className="font-medium" style={{ color: 'var(--text)' }}>{r.user}</span>],
                ['Client', (r) => <Link to={`/superadmin/clients/${r.clientId}`} className="hover:underline">{r.client}</Link>],
                ['From', (r) => r.ip ?? '—', { mono: true }],
                ['Result', (r) => r.ok ? <Pill tone="ok">Signed in</Pill> : <Pill tone="bad">Failed</Pill>],
              ]} />
            </Panel>
            <Panel title="Database size by client" subtitle={`Total ${bytes(d.database.totalBytes)}`}>
              <div className="space-y-2.5">
                {d.database.clients.length === 0 && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>No client databases yet.</p>}
                {d.database.clients.slice(0, 8).map((c) => (
                  <div key={c.id} title={`${c.name}: ${bytes(c.bytes)}, answered in ${c.ms} ms`}>
                    <div className="flex items-center justify-between text-[length:calc(12px*var(--fz))] mb-1">
                      <Link to={`/superadmin/clients/${c.id}`} className="truncate hover:underline" style={{ color: 'var(--text)' }}>{c.name}</Link>
                      <span className="tabular-nums shrink-0 ms-2" style={{ color: 'var(--text3)' }}>{bytes(c.bytes)} · {c.ms} ms</span>
                    </div>
                    <Meter value={c.bytes} max={d.database.clients[0]?.bytes || 1} height={5} color="var(--cyan)" />
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <HealthDrawer open={open} onClose={() => setOpen(null)} d={d} />
        </>
      )}
    </div>
  )
}

function BigChart({ title, data, color, format = (v) => v, kind = 'line' }) {
  const max = Math.max(...data.map((x) => x.value), 0)
  return (
    <Panel title={title} subtitle={`Last 24 hours · highest ${format(max)}`}>
      {kind === 'bars' ? <Bars data={data} color={color} height={80} label={(x) => `${x.hour}: ${format(x.value)}`} /> : <Spark data={data} color={color} height={80} />}
      <div className="flex justify-between text-[length:calc(11px*var(--fz))] mt-1.5" style={{ color: 'var(--text3)' }}>
        <span>{data[0]?.hour}</span><span>{data[12]?.hour}</span><span>{data.at(-1)?.hour}</span>
      </div>
    </Panel>
  )
}

function HealthDrawer({ open, onClose, d }) {
  const titles = { app: 'Application', api: 'API', db: 'Databases', sql: 'SQL queries', rw: 'Last read and write', logins: 'Sign-ins' }
  return (
    <Drawer open={!!open} onClose={onClose} title={titles[open]} subtitle={`Read ${when(d.readAtUtc)}`}>
      {open === 'app' && (
        <Panel title="Application">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[length:calc(12.5px*var(--fz))]">
            {[['Status', statusWord(d.app.status)], ['Environment', d.app.environment], ['Version', d.app.version ?? '—'], ['Started', when(d.app.startedAtUtc)],
              ['Up for', `${Math.floor(d.app.uptimeMinutes / 60)} h ${d.app.uptimeMinutes % 60} min`], ['Memory', `${d.app.memoryMb} MB`], ['Threads', d.app.threads],
              ['Clients', `${d.app.clientsReachable} of ${d.app.clients} reachable`]].map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-2"><dt style={{ color: 'var(--text3)' }}>{k}</dt><span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border2)' }} /><dd style={{ color: 'var(--text)' }}>{v}</dd></div>
            ))}
          </dl>
        </Panel>
      )}
      {open === 'api' && (
        <>
          <div className="ayn-grid">
            <StatCard label="Requests" value={num(d.api.requests24h)} />
            <StatCard label="Average" value={ms(d.api.avgMs)} />
            <StatCard label="p95" value={ms(d.api.p95Ms)} tone={d.api.p95Ms >= d.api.slowThresholdMs ? 'warn' : 'ok'} />
            <StatCard label="Slowest" value={ms(d.api.maxMs)} />
          </div>
          <BigChart title="Requests per hour" data={d.api.requestsByHour} color="var(--cyan)" kind="bars" />
          <BigChart title="Average time per hour" data={d.api.latencyByHour} color="var(--purple)" format={ms} />
          <BigChart title="Server errors per hour" data={d.api.errorsByHour} color="var(--danger)" kind="bars" />
          <Link to="/superadmin/audit/api" className="inline-block text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text)' }}>Every endpoint and the slow requests →</Link>
        </>
      )}
      {(open === 'db' || open === 'sql') && (
        <>
          <div className="ayn-grid">
            <StatCard label="Total size" value={bytes(d.database.totalBytes)} />
            <StatCard label="Control database" value={bytes(d.database.controlBytes)} sub={`answered in ${d.database.controlMs} ms`} />
            <StatCard label="Queries · 24 h" value={num(d.database.queries24h)} />
            <StatCard label="Slow queries" value={num(d.database.slowQueries24h)} tone={d.database.slowQueries24h ? 'warn' : 'ok'} sub={`over ${ms(d.database.slowThresholdMs)}`} />
          </div>
          <BigChart title="Queries per hour" data={d.database.queriesByHour} color="var(--success)" kind="bars" />
          <Panel title="Client databases" pad={false}>
            <Table rows={d.database.clients} columns={[
              ['Client', (c) => <Link to={`/superadmin/clients/${c.id}`} className="hover:underline"><ClientBadge id={c.id} name={c.name} size={28} /></Link>],
              ['Size', (c) => bytes(c.bytes), { align: 'right' }],
              ['Answered in', (c) => `${c.ms} ms`, { align: 'right' }],
            ]} />
          </Panel>
          <Link to="/superadmin/audit/sql" className="inline-block text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text)' }}>Which queries are slow →</Link>
        </>
      )}
      {open === 'rw' && (
        <>
          <Panel title="Last read">
            {d.lastRead ? <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}><b style={{ color: 'var(--text)' }}>{d.lastRead.user ?? 'Anonymous'}</b> at {d.lastRead.client} read <code className="font-mono">{d.lastRead.path}</code> {ago(d.lastRead.at)} ({when(d.lastRead.at)}).</p> : <p style={{ color: 'var(--text3)' }}>Nothing read yet.</p>}
          </Panel>
          <Panel title="Last write">
            {d.lastWrite ? <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}><b style={{ color: 'var(--text)' }}>{d.lastWrite.user ?? '—'}</b> at {d.lastWrite.client}: {d.lastWrite.what}, {ago(d.lastWrite.at)} ({when(d.lastWrite.at)}).</p> : <p style={{ color: 'var(--text3)' }}>Nothing changed yet.</p>}
          </Panel>
          <Link to="/superadmin/audit/activity" className="inline-block text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text)' }}>Everything clients did →</Link>
        </>
      )}
      {open === 'logins' && (
        <>
          <BigChart title="Sign-ins per hour" data={d.logins.byHour} color="var(--primary)" kind="bars" />
          <LoginsTable />
        </>
      )}
    </Drawer>
  )
}

function LoginsTable({ clientId }) {
  const [days, setDays] = useState(7)
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const { data, error, busy, reload } = useData(() => observability.logins(days, clientId), [days, clientId])
  const all = (data?.items ?? []).filter((r) => !q || `${r.user} ${r.login} ${r.client} ${r.ip} ${r.device}`.toLowerCase().includes(q.toLowerCase()))
  const group = (key) => Object.values(all.reduce((acc, r) => {
    const k = key(r)
    acc[k] = acc[k] ?? { id: k, key: k, user: r.user, login: r.login, client: r.client, device: r.device, ok: 0, failed: 0, last: null, ips: new Set() }
    if (r.ok) acc[k].ok += 1; else acc[k].failed += 1
    if (!acc[k].last || new Date(r.at) > new Date(acc[k].last)) acc[k].last = r.at
    if (r.ip) acc[k].ips.add(r.ip)
    return acc
  }, {})).sort((x, y) => (y.ok + y.failed) - (x.ok + x.failed))
  const who = (r) => (
    <span className="inline-flex flex-col">
      <span className="font-medium" style={{ color: r.known === false && r.user === 'Name not recorded' ? 'var(--text3)' : 'var(--text)' }}>{r.user}</span>
      {r.login && r.login !== r.user && <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{r.login}</span>}
    </span>
  )
  const okCount = all.filter((r) => r.ok).length
  const TABS = [['all', `All (${all.length})`], ['ok', `Signed in (${okCount})`], ['failed', `Failed (${all.length - okCount})`], ['people', 'By person'], ['devices', 'By device']]
  return (
    <Panel title="Sign-ins" pad={false} right={<><Segmented value={days} onChange={setDays} options={[[1, '24 h'], [7, '7 d'], [30, '30 d']]} /><Refresh busy={busy} onClick={reload} /></>}>
      <div className="px-4 pt-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 border-b border-dotted w-full" style={{ borderColor: 'var(--border2)' }}>
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className="px-3 py-2 text-[length:calc(12.5px*var(--fz))] -mb-px border-b-2"
                    style={{ borderColor: tab === k ? 'var(--primary)' : 'transparent', color: tab === k ? 'var(--text)' : 'var(--text3)', fontWeight: tab === k ? 600 : 400 }}>{label}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg border w-full sm:w-72 my-1" style={{ borderColor: 'var(--border)' }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person, login, address or device" className="w-full bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]" />
        </label>
      </div>
      <Failed error={error} unreachable={data?.unreachable} />
      {(tab === 'all' || tab === 'ok' || tab === 'failed') && (
        <Table rows={all.filter((r) => tab === 'all' || (tab === 'ok' ? r.ok : !r.ok)).slice(0, 300).map((r, i) => ({ ...r, id: i }))} empty="No sign-ins in this period." columns={[
          ['When', (r) => <Stamp at={r.at} />],
          ['Who', who],
          ...(clientId ? [] : [['Client', (r) => r.client]]),
          ['Device', (r) => r.device ?? '—'],
          ['From', (r) => r.ip ?? '—', { mono: true }],
          ['Result', (r) => r.ok ? <Pill tone="ok">Signed in</Pill> : <Pill tone="bad" title={r.reason ?? 'Wrong code or password'}>Failed</Pill>],
        ]} />
      )}
      {tab === 'people' && (
        <Table rows={group((r) => `${r.client}|${r.login ?? r.user}`)} empty="Nobody signed in." columns={[
          ['Who', who], ...(clientId ? [] : [['Client', (r) => r.client]]),
          ['Signed in', (r) => num(r.ok), { align: 'right' }], ['Failed', (r) => (r.failed ? <Pill tone={r.failed > 5 ? 'bad' : 'warn'}>{r.failed}</Pill> : '0'), { align: 'right' }],
          ['Addresses', (r) => r.ips.size, { align: 'right' }], ['Last time', (r) => <Stamp at={r.last} />],
        ]} />
      )}
      {tab === 'devices' && (
        <Table rows={group((r) => r.device ?? 'Unknown')} empty="No sign-ins." columns={[
          ['Device', (r) => <span className="font-medium" style={{ color: 'var(--text)' }}>{r.device ?? 'Unknown'}</span>],
          ['Signed in', (r) => num(r.ok), { align: 'right' }], ['Failed', (r) => num(r.failed), { align: 'right' }], ['Last time', (r) => <Stamp at={r.last} />],
        ]} />
      )}
    </Panel>
  )
}

/*══════════════════════════════════════════ API performance ══*/

export function ApiPerformance() {
  const [hours, setHours] = useState(24)
  const [q, setQ] = useState('')
  const [onlySlow, setOnlySlow] = useState(false)
  const { data: d, error, busy, reload } = useData(() => observability.apiPerf(hours), [hours])
  const routes = useMemo(() => (d?.routes ?? []).filter((r) => (!q || r.route.toLowerCase().includes(q.toLowerCase())) && (!onlySlow || r.slow > 0)), [d, q, onlySlow])
  const slowTone = (v) => (v >= (d?.thresholdMs ?? 1000) ? 'var(--danger)' : v >= (d?.thresholdMs ?? 1000) / 2 ? 'var(--warning)' : undefined)
  return (
    <div className="space-y-4">
      <PageHeader icon={Timer} title="API performance" description={`How every endpoint performs across all clients. Slow = over ${ms(d?.thresholdMs ?? 1000)}.`} />
      <Toolbar filters={<Segmented value={hours} onChange={setHours} options={[[1, '1 h'], [24, '24 h'], [168, '7 d'], [720, '30 d']]} />}
               search={q} onSearch={setQ} active={onlySlow} onClear={() => { setQ(''); setOnlySlow(false) }} placeholder="Find an endpoint (e.g. /api/sales)"
               right={<><label className="flex items-center gap-1.5 text-[length:calc(12px*var(--fz))] whitespace-nowrap" style={{ color: 'var(--text2)' }}><input type="checkbox" checked={onlySlow} onChange={(e) => setOnlySlow(e.target.checked)} /> Slow only</label><Refresh busy={busy} onClick={reload} /></>} />
      <Failed error={error} unreachable={d?.unreachable} />
      {d?.slow?.length > 0 && (
        <Note tone="bad" title={`${d.slow.length} slow request${d.slow.length === 1 ? '' : 's'} in this period`}>
          The slowest took {ms(d.slow[0].ms)}: {d.slow[0].route} at {d.slow[0].client}.
        </Note>
      )}
      <Panel title="Endpoints" subtitle="Sorted by p95 (95% of calls were faster)" pad={false}>
        <Table rows={routes} empty="No requests in this period." rowTone={(r) => r.p95Ms >= d.thresholdMs ? 'var(--danger)' : null} columns={[
          ['Endpoint', (r) => <span className="font-mono text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text)' }}>{r.route}</span>, { max: 420 }],
          ['Calls', (r) => num(r.calls), { align: 'right' }],
          ['Avg', (r) => <span style={{ color: slowTone(r.avgMs) }}>{ms(r.avgMs)}</span>, { align: 'right' }],
          ['p95', (r) => <span className="font-semibold" style={{ color: slowTone(r.p95Ms) }}>{ms(r.p95Ms)}</span>, { align: 'right' }],
          ['Max', (r) => <span style={{ color: slowTone(r.maxMs) }}>{ms(r.maxMs)}</span>, { align: 'right' }],
          ['DB time', (r) => ms(r.dbMs), { align: 'right' }],
          ['Queries', (r) => r.queries, { align: 'right' }],
          ['Errors', (r) => r.errors ? <Pill tone="bad">{r.errors}</Pill> : '0', { align: 'right' }],
          ['Slow', (r) => r.slow ? <Pill tone="warn">{r.slow}</Pill> : '0', { align: 'right' }],
        ]} />
      </Panel>
      <Panel title="Slow requests" subtitle={`Each request over ${ms(d?.thresholdMs ?? 1000)}, slowest first`} pad={false}>
        <Table rows={d?.slow} empty="No slow requests. 👌" columns={[
          ['When', (r) => <span title={when(r.at)}>{ago(r.at)}</span>],
          ['Client', (r) => r.client],
          ['User', (r) => r.user ?? '—'],
          ['From', (r) => <span title={r.appVersion ? `Nazad app ${r.appVersion}` : undefined}><Pill tone={r.source === 'app' ? 'info' : 'neutral'}>{SOURCE_LABEL[r.source] ?? '—'}</Pill> <span style={{ color: 'var(--text3)' }}>{r.device ?? ''}</span></span>],
          ['Request', (r) => <span className="font-mono text-[length:calc(12px*var(--fz))]" title={r.error ?? undefined}>{r.route}</span>, { max: 380 }],
          ['Time', (r) => <b style={{ color: 'var(--danger)' }}>{ms(r.ms)}</b>, { align: 'right' }],
          ['DB', (r) => ms(r.dbMs), { align: 'right' }],
          ['Status', (r) => <Pill tone={r.status >= 500 ? 'bad' : r.status >= 400 ? 'warn' : 'ok'}>{r.status}</Pill>],
        ]} />
      </Panel>
    </div>
  )
}

/*══════════════════════════════════════════ SQL performance ══*/

export function SqlPerformance() {
  const [hours, setHours] = useState(24)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('all')
  const [open, setOpen] = useState(null)
  const { data: d, error, busy, reload } = useData(() => observability.sqlPerf(hours), [hours])
  const rows = useMemo(() => (d?.statements ?? []).filter((s) => (kind === 'all' || s.kind === kind) && (!q || s.sql.toLowerCase().includes(q.toLowerCase()))), [d, q, kind])
  const slowTone = (v) => (v >= (d?.thresholdMs ?? 200) ? 'var(--danger)' : v >= (d?.thresholdMs ?? 200) / 2 ? 'var(--warning)' : undefined)
  return (
    <div className="space-y-4">
      <PageHeader icon={Database} title="SQL performance" description={`Every query the API ran in client databases. Slow = over ${ms(d?.thresholdMs ?? 200)}.`} />
      <Toolbar filters={<><Segmented value={hours} onChange={setHours} options={[[1, '1 h'], [24, '24 h'], [168, '7 d']]} /><Segmented value={kind} onChange={setKind} options={[['all', 'All'], ['read', 'Reads'], ['write', 'Writes']]} /></>}
               search={q} onSearch={setQ} active={kind !== 'all'} onClear={() => { setQ(''); setKind('all') }} placeholder="Find a table or statement (e.g. sales.sale)" right={<Refresh busy={busy} onClick={reload} />} />
      <Failed error={error} unreachable={d?.unreachable} />
      {d?.slow?.length > 0 && (
        <Note tone="bad" title={`${d.slow.length} slow quer${d.slow.length === 1 ? 'y' : 'ies'}`}>
          Slowest: {ms(d.slow[0].ms)} at {d.slow[0].client}. Click a row below to see the full statement.
        </Note>
      )}
      <Panel title="Statements" subtitle="Grouped by statement, most total time first" pad={false}>
        <Table rows={rows} onRow={setOpen} empty="No queries in this period." rowTone={(r) => r.p95Ms >= d.thresholdMs ? 'var(--danger)' : null} columns={[
          ['Statement', (r) => <span className="font-mono text-[length:calc(11.5px*var(--fz))] line-clamp-2" style={{ color: 'var(--text)' }}>{r.sql}</span>, { max: 520 }],
          ['Type', (r) => <Pill tone={r.kind === 'write' ? 'info' : 'neutral'}>{r.kind}</Pill>],
          ['Calls', (r) => num(r.calls), { align: 'right' }],
          ['Avg', (r) => <span style={{ color: slowTone(r.avgMs) }}>{ms(r.avgMs)}</span>, { align: 'right' }],
          ['p95', (r) => <b style={{ color: slowTone(r.p95Ms) }}>{ms(r.p95Ms)}</b>, { align: 'right' }],
          ['Max', (r) => <span style={{ color: slowTone(r.maxMs) }}>{ms(r.maxMs)}</span>, { align: 'right' }],
          ['Total', (r) => ms(r.totalMs), { align: 'right' }],
          ['Slow', (r) => r.slow ? <Pill tone="warn">{r.slow}</Pill> : '0', { align: 'right' }],
        ]} />
      </Panel>
      <Panel title="Slow queries" subtitle="Each query over the limit, slowest first" pad={false}>
        <Table rows={d?.slow} onRow={setOpen} empty="No slow queries. 👌" columns={[
          ['When', (r) => <span title={when(r.at)}>{ago(r.at)}</span>],
          ['Client', (r) => r.client],
          ['Statement', (r) => <span className="font-mono text-[length:calc(11.5px*var(--fz))] line-clamp-2">{r.sql}</span>, { max: 520 }],
          ['Rows', (r) => num(r.rows), { align: 'right' }],
          ['Time', (r) => <b style={{ color: 'var(--danger)' }}>{ms(r.ms)}</b>, { align: 'right' }],
        ]} />
      </Panel>
      <Drawer open={!!open} onClose={() => setOpen(null)} title="SQL statement" subtitle={open?.client ?? `${num(open?.calls)} calls`}>
        {open && (
          <>
            <div className="ayn-grid">
              {open.calls != null && <StatCard label="Calls" value={num(open.calls)} />}
              <StatCard label={open.calls != null ? 'p95' : 'Time'} value={ms(open.p95Ms ?? open.ms)} tone={(open.p95Ms ?? open.ms) >= d.thresholdMs ? 'bad' : 'ok'} />
              {open.maxMs != null && <StatCard label="Slowest" value={ms(open.maxMs)} />}
              <StatCard label="Rows" value={num(open.rows)} />
            </div>
            <Panel title="Statement"><pre className="font-mono text-[length:calc(12px*var(--fz))] whitespace-pre-wrap break-words" style={{ color: 'var(--text)' }}>{open.sql}</pre></Panel>
            {(open.p95Ms ?? open.ms) >= d.thresholdMs && (
              <Note tone="info" title="Making it faster">Look for a missing index on the columns in WHERE / JOIN, a query inside a loop (many calls with the same statement), or reading more rows than the screen shows.</Note>
            )}
          </>
        )}
      </Drawer>
    </div>
  )
}

/*══════════════════════════════════════════ Front-end audit ══*/

export function FrontendAudit() {
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const { data, error, busy, reload } = useData(() => observability.uiEvents({ kind, take: 500 }), [kind])
  const rows = (data ?? []).filter((e) => !q || `${e.page} ${e.label} ${e.actor} ${e.client}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-4">
      <PageHeader icon={MonitorSmartphone} title="Front-end audit" description="Screens opened and actions taken in Ayn and the POS, and screens that loaded slowly." />
      <Toolbar filters={<Segmented value={kind} onChange={setKind} options={[['', 'All'], ['view', 'Screens'], ['action', 'Actions'], ['slow', 'Slow']]} />}
               search={q} onSearch={setQ} active={!!kind} onClear={() => { setQ(''); setKind('') }} placeholder="Find a screen, person or client" right={<Refresh busy={busy} onClick={reload} />} />
      <Failed error={error} />
      <Panel pad={false}>
        <Table rows={rows} empty="Nothing recorded yet. Screens are recorded as people use Ayn." columns={[
          ['When', (r) => <span title={when(r.at)}>{ago(r.at)}</span>],
          ['App', (r) => <Pill tone={r.app === 'ayn' ? 'info' : 'neutral'}>{r.app === 'ayn' ? 'Ayn' : 'POS'}</Pill>],
          ['Client', (r) => r.client],
          ['Who', (r) => r.actor ?? '—'],
          ['What', (r) => <Pill tone={r.kind === 'slow' ? 'warn' : r.kind === 'action' ? 'ok' : 'neutral'}>{r.kind === 'view' ? 'Opened' : r.kind === 'slow' ? 'Slow' : 'Action'}</Pill>],
          ['Screen / action', (r) => <span style={{ color: 'var(--text)' }}>{r.label ?? r.page}</span>, { max: 420 }],
          ['Time', (r) => (r.durationMs ? ms(r.durationMs) : '—'), { align: 'right' }],
        ]} />
      </Panel>
    </div>
  )
}

/*══════════════════════════════════════════ Errors: one page for all ══*/

const SOURCES = [['', 'All'], ['frontend', 'Front end'], ['backend', 'Backend'], ['sql', 'SQL'], ['network', 'Network']]
const SOURCE_TONE = { frontend: 'info', backend: 'bad', sql: 'warn', network: 'neutral' }
const SOURCE_ICON = { frontend: MonitorSmartphone, backend: Server, sql: Database, network: Wifi }

export function Errors() {
  const toast = useToast()
  const [source, setSource] = useState('')
  const [show, setShow] = useState('open')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const { data, error, busy, reload } = useData(() => observability.errors({ source, resolved: show === 'open' ? false : show === 'resolved' ? true : null }), [source, show], 60000)
  const rows = (data?.items ?? []).filter((e) => !q || `${e.message} ${e.client} ${e.url} ${e.user}`.toLowerCase().includes(q.toLowerCase()))
  const resolve = async (e) => {
    try { await observability.resolveError(e.id); toast.success('Marked as resolved', 'If it happens again it comes back as a new error.'); setOpen(null); reload() }
    catch (x) { toast.error('Could not update', x.message) }
  }
  const total = Object.values(data?.open ?? {}).reduce((a, b) => a + b, 0)
  return (
    <div className="space-y-4">
      <PageHeader icon={Bug} title="Errors" description="Every error in one place: front end (Ayn and POS), backend, SQL and network. Repeats are grouped with a count." />
      <div className="ayn-grid">
        <StatCard icon={Bug} label="Open errors" value={num(total)} tone={total ? 'bad' : 'ok'} sub={total ? 'Need a look' : 'All clear'} onClick={() => { setSource(''); setShow('open') }} />
        {SOURCES.slice(1).map(([k, label]) => (
          <StatCard key={k} icon={SOURCE_ICON[k]} label={label} value={num(data?.open?.[k] ?? 0)} tone={(data?.open?.[k] ?? 0) ? SOURCE_TONE[k] : 'ok'}
                    sub="open" onClick={() => { setSource(k); setShow('open') }} />
        ))}
      </div>
      <Toolbar filters={<><Segmented value={source} onChange={setSource} options={SOURCES} /><Segmented value={show} onChange={setShow} options={[['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All']]} /></>}
               search={q} onSearch={setQ} active={!!source || show !== 'open'} onClear={() => { setQ(''); setSource(''); setShow('open') }} placeholder="Find by message, client, page or user" right={<Refresh busy={busy} onClick={reload} />} />
      <Failed error={error} />
      <Panel pad={false}>
        <Table rows={rows} onRow={setOpen} empty={show === 'open' ? 'No open errors. 🎉' : 'Nothing here.'} columns={[
          ['Last seen', (r) => <span title={`First ${when(r.firstAt)}\nLast ${when(r.lastAt)}`}>{ago(r.lastAt)}</span>],
          ['Source', (r) => <Pill tone={SOURCE_TONE[r.source]}>{SOURCES.find(([k]) => k === r.source)?.[1] ?? r.source}</Pill>],
          ['App', (r) => (r.app === 'ayn' ? 'Ayn' : r.app === 'pos' ? 'POS' : 'API')],
          ['Client', (r) => r.client],
          ['Message', (r) => <span className="line-clamp-2" style={{ color: 'var(--text)' }}>{r.message}</span>, { max: 460 }],
          ['Where', (r) => <span className="font-mono text-[length:calc(11.5px*var(--fz))] line-clamp-1">{r.method ? `${r.method} ` : ''}{r.url ?? '—'}</span>, { max: 240 }],
          ['Times', (r) => <Pill tone={r.occurrences > 10 ? 'bad' : 'neutral'}>{num(r.occurrences)}</Pill>, { align: 'right' }],
        ]} />
      </Panel>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.message} subtitle={open && `${SOURCES.find(([k]) => k === open.source)?.[1]} · ${open.client} · seen ${num(open.occurrences)} time${open.occurrences === 1 ? '' : 's'}`}>
        {open && (
          <>
            <Panel title="Details">
              <dl className="grid gap-y-2 text-[length:calc(12.5px*var(--fz))]">
                {[['First seen', when(open.firstAt)], ['Last seen', when(open.lastAt)], ['Where', `${open.method ?? ''} ${open.url ?? '—'}`], ['Status', open.status ?? '—'],
                  ['User', open.user ?? '—'], ['Address', open.ip ?? '—'], ['Browser', open.userAgent ?? '—']].map(([k, v]) => (
                  <div key={k} className="flex items-baseline gap-2"><dt className="shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt><span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border2)' }} /><dd className="text-end break-all" style={{ color: 'var(--text)' }}>{v}</dd></div>
                ))}
              </dl>
            </Panel>
            {open.detail && <Panel title="Technical detail"><pre className="font-mono text-[length:calc(11.5px*var(--fz))] whitespace-pre-wrap break-words max-h-[360px] overflow-auto" style={{ color: 'var(--text2)' }}>{open.detail}</pre></Panel>}
            {!open.resolved && (
              <button onClick={() => resolve(open)} className="h-9 px-4 rounded-lg font-medium inline-flex items-center gap-2" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                <CheckCircle2 className="w-4 h-4" /> Mark as resolved
              </button>
            )}
          </>
        )}
      </Drawer>
    </div>
  )
}

/*══════════════════════════════════════════ Recent activity: what clients did ══*/

const ACTION_TONE = (a) => (/FAIL|DENIED|ERROR/i.test(a) ? 'bad' : /DELETE|VOID|CANCEL/i.test(a) ? 'warn' : /LOGIN/i.test(a) ? 'info' : 'ok')

const SOURCE_LABEL = { app: 'App', 'web-phone': 'Web · phone', 'web-tablet': 'Web · tablet', 'web-computer': 'Web · computer', unknown: '—' }

export function RecentActivity({ clientId, embedded = false }) {
  const [q, setQ] = useState('')
  const [only, setOnly] = useState('')
  const [source, setSource] = useState('')
  const [user, setUser] = useState('')
  const [area, setArea] = useState('')
  const [shown, setShown] = useState(10)
  const { data, error, busy, reload } = useData(() => observability.clientActivity(clientId), [clientId], 30000)
  const all = data?.items ?? []
  const users = [...new Set(all.map((r) => r.user).filter(Boolean))].sort()
  const areas = [...new Set(all.map((r) => r.module).filter(Boolean))].sort()
  const rows = all.filter((r) => (!only || (only === 'fail' ? r.result !== 'success' : ACTION_TONE(r.action) === only))
    && (!source || (source === 'web' ? r.source?.startsWith('web') : r.source === source))
    && (!user || r.user === user) && (!area || r.module === area)
    && (!q || `${r.client} ${r.user} ${r.action} ${r.module} ${r.entity} ${r.entityId} ${r.device ?? ''}`.toLowerCase().includes(q.toLowerCase())))
  const counts = { app: all.filter((r) => r.source === 'app').length, web: all.filter((r) => r.source?.startsWith('web')).length }
  return (
    <div className="space-y-4">
      {!embedded && <PageHeader icon={Clock} title="Recent activity" description="What each client did, newest first: sign-ins, sales, changes, refusals. Updates every 30 seconds." />}
      <Toolbar filters={<div className="flex flex-wrap items-center gap-2">
                 <Segmented value={source} onChange={setSource} options={[['', 'App + web'], ['app', `App (${counts.app})`], ['web', `Web (${counts.web})`], ['web-phone', 'Web · phone'], ['web-tablet', 'Web · tablet'], ['web-computer', 'Web · computer']]} />
                 <Segmented value={only} onChange={setOnly} options={[['', 'All'], ['info', 'Sign-ins'], ['ok', 'Changes'], ['warn', 'Voids & deletes'], ['fail', 'Failed']]} />
                 <select aria-label="User" data-testid="activity-user" value={user} onChange={(e) => setUser(e.target.value)} className="h-8 rounded-lg border px-2 text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text)' }}>
                   <option value="">Everyone</option>{users.map((u) => <option key={u} value={u}>{u}</option>)}
                 </select>
                 <select aria-label="Area" data-testid="activity-area" value={area} onChange={(e) => setArea(e.target.value)} className="h-8 rounded-lg border px-2 text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text)' }}>
                   <option value="">All areas</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}
                 </select>
               </div>}
               search={q} onSearch={setQ} placeholder="Find a client, user, action or device" active={!!(only || source || user || area)}
               onClear={() => { setOnly(''); setQ(''); setSource(''); setUser(''); setArea('') }} right={<Refresh busy={busy} onClick={reload} />} />
      <Failed error={error} unreachable={data?.unreachable} />
      <Panel pad={false}>
        <Table rows={rows.slice(0, shown)} empty="No activity yet." columns={[
          ['When', (r) => <span title={when(r.at)}>{ago(r.at)}</span>],
          ...(clientId ? [] : [['Client', (r) => <Link to={`/superadmin/clients/${r.clientId}`} className="hover:underline" style={{ color: 'var(--text)' }}>{r.client}</Link>]]),
          ['User', (r) => r.user ?? '—'],
          ['Action', (r) => <Pill tone={r.result !== 'success' ? 'bad' : ACTION_TONE(r.action)}>{r.what ?? r.action.replaceAll('_', ' ').toLowerCase()}</Pill>],
          ['Area', (r) => r.module],
          ['On', (r) => <span title={r.page ?? undefined}>{[r.entity, r.entityId].filter(Boolean).join(' #') || '—'}</span>],
          ['Result', (r) => (r.result === 'success' ? <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} /> : <span title={r.error ?? undefined} style={{ color: 'var(--danger)' }}>{r.result}</span>)],
        ]} />
        <div className="px-4 py-2.5 flex items-center justify-between border-t border-dotted text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border2)', color: 'var(--text3)' }}>
          <span>Showing {Math.min(shown, rows.length)} of {rows.length}</span>
          {shown < rows.length && <button onClick={() => setShown(shown + 10)} className="h-7 px-2.5 rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Show 10 more</button>}
        </div>
      </Panel>
    </div>
  )
}

/*══════════════════════════════════════════ Analytics: client activity ══*/

export function ClientActivityAnalytics() {
  const [days, setDays] = useState(30)
  const [open, setOpen] = useState(null)
  const [win, setWin] = useState(null)
  const { data: d, error, busy, reload } = useData(() => observability.activityAnalytics(days), [days])
  const t = d?.totals
  return (
    <div className="space-y-4">
      <PageHeader icon={Users2} title="Client activity" description="How clients use the product: sign-ins, people active, sales, busiest hours. Not API figures."
                  actions={<><Segmented value={days} onChange={setDays} options={[[7, '7 d'], [30, '30 d'], [90, '90 d']]} /><Refresh busy={busy} onClick={reload} /></>} />
      <Failed error={error} unreachable={d?.unreachable} />
      {d && (
        <>
          <div className="ayn-grid">
            <StatCard icon={LogIn} label="Sign-ins" value={num(t.logins)} chart={<Spark data={d.daily.map((x) => x.logins)} />} sub={`${t.failedLogins} failed`} onClick={() => setWin('signins')} />
            <StatCard icon={Users2} label="People active" value={num(t.activeUsers)} chart={<Spark data={d.daily.map((x) => x.activeUsers)} color="var(--purple)" />} sub="signed in at least once" onClick={() => setWin('people')} />
            <StatCard icon={Globe} label="Clients active" value={`${t.activeClients} / ${t.clients}`} tone={t.activeClients < t.clients ? 'warn' : 'ok'} sub={t.clients - t.activeClients ? `${t.clients - t.activeClients} quiet` : 'all active'} onClick={() => setWin('clients')} />
            <StatCard icon={Activity} label="Sales" value={num(t.sales)} chart={<Bars data={d.daily.map((x) => ({ label: x.label, value: x.sales }))} color="var(--success)" />} sub="completed" onClick={() => setWin('clients')} />
            <StatCard icon={Zap} label="Takings" value={sar(t.salesH)} chart={<Spark data={d.daily.map((x) => x.salesH)} color="var(--cyan)" />} sub="all clients" onClick={() => setWin('days')} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Sign-ins per day" subtitle="Successful (dark) and failed (red)">
              <Bars data={d.daily.map((x) => ({ label: x.label, value: x.logins }))} height={70} label={(x) => `${x.label}: ${x.value} sign-ins`} />
              <div className="mt-1"><Bars data={d.daily.map((x) => ({ label: x.label, value: x.failedLogins }))} color="var(--danger)" height={22} label={(x) => `${x.label}: ${x.value} failed`} /></div>
              <div className="flex justify-between text-[length:calc(11px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}><span>{d.daily[0]?.label}</span><span>{d.daily.at(-1)?.label}</span></div>
            </Panel>
            <Panel title="Busiest hours (Saudi time)" subtitle="Sales by hour of day">
              <Bars data={d.hoursOfDay.map((x) => ({ label: x.hour, value: x.sales }))} color="var(--success)" height={70} label={(x) => `${x.label}: ${x.value} sales`} />
              <div className="flex justify-between text-[length:calc(11px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}><span>00:00</span><span>12:00</span><span>23:00</span></div>
            </Panel>
          </div>
          <Panel title="By client" subtitle="Click a client for its sign-ins" pad={false}>
            <Table rows={d.perClient} onRow={setOpen} empty="No clients yet." columns={[
              ['Client', (r) => <span className="font-medium" style={{ color: 'var(--text)' }}>{r.name}</span>],
              ['Sign-ins', (r) => num(r.logins), { align: 'right' }],
              ['Failed', (r) => (r.failedLogins ? <Pill tone={r.failedLogins > 5 ? 'bad' : 'warn'}>{r.failedLogins}</Pill> : '0'), { align: 'right' }],
              ['People', (r) => num(r.users), { align: 'right' }],
              ['Sales', (r) => num(r.sales), { align: 'right' }],
              ['Takings', (r) => sar(r.salesH), { align: 'right' }],
              ['Voids', (r) => (r.voids ? <Pill tone="warn">{r.voids}</Pill> : '0'), { align: 'right' }],
              ['Changes', (r) => num(r.actions), { align: 'right' }],
              ['Last sale', (r) => ago(r.lastSaleAt)],
            ]} />
          </Panel>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Most active people" pad={false}>
              <Table rows={d.topUsers} empty="No activity yet." columns={[
                ['User', (r) => <span style={{ color: 'var(--text)' }}>{r.user}</span>], ['Client', (r) => r.client],
                ['Mostly', (r) => r.topModule ?? '—'], ['Actions', (r) => num(r.actions), { align: 'right' }],
              ]} />
            </Panel>
            <Panel title="What they use most">
              <div className="space-y-2">
                {d.modules.length === 0 && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>No activity yet.</p>}
                {d.modules.map((m) => (
                  <div key={m.module}>
                    <div className="flex justify-between text-[length:calc(12px*var(--fz))] mb-1"><span style={{ color: 'var(--text)' }}>{m.module}</span><span style={{ color: 'var(--text3)' }}>{num(m.actions)}</span></div>
                    <Meter value={m.actions} max={d.modules[0].actions} height={5} color="var(--purple)" />
                  </div>
                ))}
              </div>
            </Panel>
          </div>
          {win && <ActivityWindow d={d} days={days} start={win} onClose={() => setWin(null)} onClient={(c) => { setWin(null); setOpen(c) }} />}
          <Drawer open={!!open} onClose={() => setOpen(null)} size={65} title={open?.name} subtitle="Sign-ins and activity">
            {open && <><LoginsTable clientId={open.id} /><RecentActivity clientId={open.id} embedded /></>}
          </Drawer>
        </>
      )}
    </div>
  )
}

export { LoginsTable }


/** The detail behind the activity cards: a 65% window with tabs and its own filters. */
function ActivityWindow({ d, days, start, onClose, onClient }) {
  const [tab, setTab] = useState(start)
  const [q, setQ] = useState('')
  const [only, setOnly] = useState('')
  const match = (text) => !q || text.toLowerCase().includes(q.toLowerCase())
  const TABS = [['signins', 'Sign-ins'], ['people', 'People'], ['clients', 'Clients'], ['days', 'Day by day'], ['hours', 'Busiest hours'], ['activity', 'What they did']]
  return (
    <Drawer open onClose={onClose} size={65} title="Client activity" subtitle={`Last ${days} days`}>
      <div className="flex flex-wrap gap-1 border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => { setTab(k); setQ(''); setOnly('') }} className="px-3 py-2 text-[length:calc(12.5px*var(--fz))] -mb-px border-b-2"
                  style={{ borderColor: tab === k ? 'var(--primary)' : 'transparent', color: tab === k ? 'var(--text)' : 'var(--text3)', fontWeight: tab === k ? 600 : 400 }}>{label}</button>
        ))}
      </div>
      {tab === 'signins' && <LoginsTable />}
      {tab === 'activity' && <RecentActivity embedded />}
      {(tab === 'people' || tab === 'clients') && (
        <Toolbar search={q} onSearch={setQ} placeholder={tab === 'people' ? 'Find a person or client' : 'Find a client'}
                 filters={tab === 'clients' ? <Segmented value={only} onChange={setOnly} options={[['', 'All'], ['active', 'Active'], ['quiet', 'Quiet'], ['failing', 'Failed sign-ins']]} /> : null}
                 active={!!only} onClear={() => { setQ(''); setOnly('') }} />
      )}
      {tab === 'people' && (
        <Panel title="Most active people" pad={false}>
          <Table rows={d.topUsers.filter((u) => match(`${u.user} ${u.client}`)).map((u, i) => ({ ...u, id: i }))} empty="No activity." columns={[
            ['Person', (u) => <span className="font-medium" style={{ color: 'var(--text)' }}>{u.user}</span>], ['Client', (u) => u.client],
            ['Mostly', (u) => u.topModule ?? '—'], ['Actions', (u) => num(u.actions), { align: 'right' }],
          ]} />
        </Panel>
      )}
      {tab === 'clients' && (
        <Panel title="Clients" subtitle="Click a client for its sign-ins and activity" pad={false}>
          <Table rows={d.perClient.filter((c) => match(c.name) && (!only || (only === 'active' ? c.logins || c.sales : only === 'quiet' ? !c.logins && !c.sales : c.failedLogins > 0)))}
                 onRow={onClient} empty="No clients match." columns={[
            ['Client', (r) => <span className="font-medium" style={{ color: 'var(--text)' }}>{r.name}</span>],
            ['Sign-ins', (r) => num(r.logins), { align: 'right' }], ['Failed', (r) => (r.failedLogins ? <Pill tone="warn">{r.failedLogins}</Pill> : '0'), { align: 'right' }],
            ['People', (r) => num(r.users), { align: 'right' }], ['Sales', (r) => num(r.sales), { align: 'right' }], ['Takings', (r) => sar(r.salesH), { align: 'right' }],
            ['Voids', (r) => num(r.voids), { align: 'right' }], ['Last sale', (r) => <Stamp at={r.lastSaleAt} />],
          ]} />
        </Panel>
      )}
      {tab === 'days' && (
        <Panel title="Day by day" pad={false}>
          <Table rows={[...d.daily].reverse().map((x) => ({ ...x, id: x.date }))} columns={[
            ['Day', (x) => x.date.split('-').reverse().join('.')], ['Sign-ins', (x) => num(x.logins), { align: 'right' }], ['Failed', (x) => num(x.failedLogins), { align: 'right' }],
            ['People', (x) => num(x.activeUsers), { align: 'right' }], ['Sales', (x) => num(x.sales), { align: 'right' }], ['Takings', (x) => sar(x.salesH), { align: 'right' }],
          ]} />
        </Panel>
      )}
      {tab === 'hours' && (
        <Panel title="Busiest hours (Saudi time)" subtitle="Sales (green) and sign-ins (dark) by hour of day">
          <Bars data={d.hoursOfDay.map((x) => ({ label: x.hour, value: x.sales }))} color="var(--success)" height={110} label={(x) => `${x.label}: ${x.value} sales`} />
          <div className="mt-2"><Bars data={d.hoursOfDay.map((x) => ({ label: x.hour, value: x.logins }))} height={60} label={(x) => `${x.label}: ${x.value} sign-ins`} /></div>
          <div className="flex justify-between text-[length:calc(11px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
        </Panel>
      )}
    </Drawer>
  )
}
