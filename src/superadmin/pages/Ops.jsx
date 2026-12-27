import { useCallback, useEffect, useMemo, useState } from 'react'
import SearchSelect from '../components/SearchSelect'
import { ClientBadge } from '../components/ClientLogo'
import { markFetched, onRefresh } from '../fresh'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, Ban, CalendarClock, CheckCircle2, Clock, Cpu, CreditCard, Database, FileCheck2, Gauge as GaugeIcon, HardDrive, KeyRound,
  LogIn, MemoryStick, Network, Plus, Printer, Receipt, RefreshCw, ShoppingBag, Timer, TrendingUp, Users2, Utensils, Vault, Wallet, XCircle, Zap,
} from 'lucide-react'
import { PageHeader } from '../components'
import { ZatcaClientPanel } from './ZatcaClient'
import { clientService, observability } from '../services'
import { useToast } from '../toast'
import { useApp } from '../../store/app'
import { sar } from '../lib'
import {
  Bars, Change, Drawer, Gauge, LineChart, Meter, Note, Panel, Pill, Section, Segmented, Stamp, StatCard, Table, Toolbar, ago, bytes, dur, ms, num, stamp, time, when,
} from '../ayn'

/*────────────────────────── shared ──*/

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

export function Refresh({ busy, onClick }) {
  return (
    <button onClick={onClick} title="Read the figures again now" className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12px*var(--fz))] shrink-0"
            style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }}>
      <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh
    </button>
  )
}

function Problems({ error, unreachable }) {
  return (
    <>
      {error && <Note tone="bad" title="Could not load">{error}</Note>}
      {unreachable?.length > 0 && <Note tone="warn" title={`${unreachable.length} client database(s) could not be read`}>{unreachable.map((u) => `${u.client}: ${u.error}`).join(' · ')}</Note>}
    </>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)
const COMPARE = (today, yesterday, lastWeek, name = '') => [
  { name: `Today${name}`, values: today ?? [], color: 'var(--primary)', width: 2.4 },
  { name: 'Yesterday', values: yesterday ?? [], color: 'var(--cyan)', dashed: true },
  { name: 'Same day last week', values: lastWeek ?? [], color: 'var(--text3)', opacity: 0.6 },
]

/*══════════════════════════ Usage: server load ══*/

export function ServerLoad() {
  const { data: d, error, busy, reload } = useData(() => observability.server(), [], 30000)
  const [metric, setMetric] = useState('cpu')
  const n = d?.now ?? {}
  const series = (day) => (d?.hourly?.[day] ?? []).map((h) => h[metric])
  const s = d?.summary ?? {}
  return (
    <div className="space-y-4">
      <PageHeader icon={GaugeIcon} title="Usage and server load" description="Live load on the server, and today against yesterday and the same day last week. Updates every 30 seconds."
                  actions={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} />
      {d && (
        <>
          <p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>{n.machine ?? ''} · {n.os ?? ''} · {n.cores ?? '—'} cores · read {ago(n.at)}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <LoadCard title="CPU" note="used by the API, share of all cores" gauge={<Gauge label="" value={n.cpuPct} size={150} />}
              rows={[['Average today', pct(s.today?.cpuAvg)], ['Yesterday', pct(s.yesterday?.cpuAvg)], ['Same day last week', pct(s.lastWeek?.cpuAvg)], ['Peak today', pct(s.today?.cpuMax)], ['Threads / busy workers', `${n.threads ?? '—'} / ${n.threadPoolBusy ?? 0}`]]} />
            <LoadCard title="Memory" note="whole server" gauge={<Gauge label="" value={n.memoryPct} size={150} warn={75} bad={90} />}
              rows={[['In use', `${bytes(n.memoryUsedBytes)} of ${bytes(n.memoryTotalBytes)}`], ['The API itself', `${n.processMb ?? '—'} MB`], ['Average today', pct(s.today?.memoryAvg)], ['Yesterday', pct(s.yesterday?.memoryAvg)], ['Same day last week', pct(s.lastWeek?.memoryAvg)]]} />
            <LoadCard title="Disk" note="the drive the API runs from" gauge={<Gauge label="" value={n.diskFreePct == null ? null : 100 - n.diskFreePct} size={150} warn={80} bad={92} />}
              rows={[['Free', bytes(n.diskFreeBytes)], ['Size', bytes(n.diskTotalBytes)], ['Used', n.diskFreePct == null ? '—' : `${Math.round(100 - n.diskFreePct)}%`]]}
              alert={n.diskFreePct != null && n.diskFreePct < 15 ? 'Less than 15% free — clear old backups or logs, or add space.' : null} />
            <LoadCard title="Database connections" note="open on the database server (usual limit 100)" gauge={<Gauge label="" value={n.dbConnections < 0 ? null : Math.min(100, n.dbConnections)} suffix="" size={150} warn={60} bad={85} />}
              rows={[['Open now', n.dbConnections < 0 ? 'unknown' : num(n.dbConnections)]]} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[['Requests', 'requests', false], ['Server errors', 'errors', true]].map(([label, key, invert]) => (
              <div key={key} className="ayn-card p-4">
                <Section title={`${label} · today`}>
                  <div className="flex items-end gap-6">
                    <p className="text-[length:calc(26px*var(--fz))] font-semibold tabular-nums" style={{ color: key === 'errors' && s.today?.errors ? 'var(--danger)' : 'var(--text)' }}>{num(s.today?.[key] ?? 0)}</p>
                    <div className="text-[length:calc(12px*var(--fz))] space-y-0.5 pb-1.5">
                      <p><Change now={s.today?.[key] ?? 0} before={s.yesterday?.[key]} invert={invert} /> <span style={{ color: 'var(--text3)' }}>({num(s.yesterday?.[key] ?? 0)})</span></p>
                      <p><Change now={s.today?.[key] ?? 0} before={s.lastWeek?.[key]} invert={invert} label="vs last week" /> <span style={{ color: 'var(--text3)' }}>({num(s.lastWeek?.[key] ?? 0)})</span></p>
                    </div>
                    <div className="flex-1 min-w-[120px]"><Bars data={(d?.hourly?.today ?? []).map((h) => ({ label: h.hour, value: h[key] }))} color={key === 'errors' ? 'var(--danger)' : 'var(--cyan)'} height={40} /></div>
                  </div>
                </Section>
              </div>
            ))}
          </div>

          <Panel title="Today vs yesterday vs last week" subtitle={d.sampledSince ? `Sampled every minute since ${when(d.sampledSince)}` : 'Samples start one minute after the API starts.'}
                 right={<Segmented value={metric} onChange={setMetric} options={[['cpu', 'CPU %'], ['memory', 'Memory %'], ['requests', 'Requests'], ['errors', 'Errors'], ['connections', 'Connections']]} />}>
            <LineChart labels={HOURS} series={COMPARE(series('today'), series('yesterday'), series('lastWeek'))} height={200} format={(v) => (metric === 'cpu' || metric === 'memory' ? `${v}%` : num(v))} />
          </Panel>
        </>
      )}
    </div>
  )
}

const pct = (v) => (v == null ? '—' : `${v}%`)

function LoadCard({ title, note, gauge, rows, alert }) {
  return (
    <div className="ayn-card p-4 flex flex-col">
      <Section title={title}><p className="text-[length:calc(11.5px*var(--fz))] -mt-1" style={{ color: 'var(--text3)' }}>{note}</p></Section>
      <div className="flex justify-center py-2">{gauge}</div>
      <dl className="text-[length:calc(12px*var(--fz))] space-y-1 mt-auto">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2"><dt style={{ color: 'var(--text3)' }}>{k}</dt><span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border2)' }} /><dd className="tabular-nums" style={{ color: 'var(--text)' }}>{v}</dd></div>
        ))}
      </dl>
      {alert && <div className="mt-2"><Note tone="warn">{alert}</Note></div>}
    </div>
  )
}

/*══════════════════════════ Trends: logins, errors, orders… with drill-down ══*/

const METRICS = [
  ['orders', 'Orders', ShoppingBag, 'var(--success)', false],
  ['sales', 'Takings', Wallet, 'var(--cyan)', false],
  ['logins', 'Sign-ins', LogIn, 'var(--primary)', false],
  ['failedLogins', 'Failed sign-ins', KeyRound, 'var(--warning)', true],
  ['voids', 'Voids', Ban, 'var(--warning)', true],
  ['apiFailures', 'Failed requests', XCircle, 'var(--danger)', true],
  ['errors', 'Errors', AlertTriangle, 'var(--danger)', true],
]

/** Small cards with a chart each; click one for the full picture in a window. */
export function TrendCards({ clientId }) {
  const { data: d, error, busy, reload } = useData(() => observability.trends(clientId, 30), [clientId], 120000)
  const [open, setOpen] = useState(null)
  const fmt = (k, v) => (k === 'sales' ? sar(v) : num(v))
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-[length:calc(13px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>Today at a glance</h3>
        <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>compared with the same time yesterday · click a card for detail</span>
        <span className="ms-auto"><Refresh busy={busy} onClick={reload} /></span>
      </div>
      <Problems error={error} unreachable={d?.unreachable} />
      <div className="ayn-grid">
        {METRICS.map(([k, label, Icon, color, invert]) => {
          const m = d?.metrics?.[k]
          return (
            <StatCard key={k} icon={Icon} label={label} value={m ? fmt(k, m.today) : '—'} onClick={() => m && setOpen(k)}
                      tone={invert && m?.today > (m?.yesterdaySoFar ?? 0) * 1.5 && m?.today > 2 ? 'bad' : 'neutral'}
                      sub={m ? <Change now={m.today} before={m.yesterdaySoFar} invert={invert} label="vs yesterday" /> : null}
                      chart={m ? <Bars data={m.hourly.today.map((v, i) => ({ label: HOURS[i], value: v }))} color={color} height={26} label={(x) => `${x.label}: ${fmt(k, x.value)}`} /> : null} />
          )
        })}
      </div>
      {d && open && <TrendWindow k={open} d={d} onClose={() => setOpen(null)} fmt={fmt} />}
    </div>
  )
}

function TrendWindow({ k, d, onClose, fmt }) {
  const m = d.metrics[k]
  const [label, , color, invert] = (() => { const x = METRICS.find((z) => z[0] === k); return [x[1], x[2], x[3], x[4]] })()
  const [day, setDay] = useState(null)
  return (
    <Drawer open onClose={onClose} title={label} subtitle="Today against yesterday and last week, then the last 30 days">
      <div className="ayn-grid">
        <StatCard label="Today" value={fmt(k, m.today)} sub={<Change now={m.today} before={m.yesterdaySoFar} invert={invert} />} />
        <StatCard label="Yesterday (whole day)" value={fmt(k, m.yesterday)} />
        <StatCard label="Same day last week" value={fmt(k, m.lastWeek)} sub={<Change now={m.today} before={m.lastWeekSoFar} invert={invert} label="vs last week so far" />} />
        <StatCard label="Last 7 days" value={fmt(k, m.thisWeek)} sub={<Change now={m.thisWeek} before={m.previousWeek} invert={invert} label="vs the 7 before" />} />
      </div>
      <Panel title="By hour (UTC)" subtitle="Hover for the values">
        <LineChart labels={HOURS} series={COMPARE(m.hourly.today, m.hourly.yesterday, m.hourly.lastWeek)} height={220} format={(v) => fmt(k, v)} />
      </Panel>
      <Panel title="Last 30 days" subtitle="Click a day to see each client on that day">
        <div className="flex items-end gap-[3px] h-[120px]">
          {m.daily.map((x) => {
            const max = Math.max(1, ...m.daily.map((z) => z.value))
            return <button key={x.date} title={`${x.label}: ${fmt(k, x.value)}`} onClick={() => setDay(x)} className="flex-1 rounded-t-[3px] min-h-[2px]"
                           style={{ height: `${Math.max(2, (x.value / max) * 100)}%`, background: color, opacity: day?.date === x.date ? 1 : 0.55 }} />
          })}
        </div>
        <div className="flex justify-between text-[length:calc(11px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}><span>{m.daily[0]?.label}</span><span>{m.daily.at(-1)?.label}</span></div>
      </Panel>
      <Panel title="By client · today" pad={false}>
        <Table rows={d.perClient} empty="No clients." columns={[
          ['Client', (r) => <Link to={`/superadmin/clients/${r.id}`} className="hover:underline"><ClientBadge id={r.id} name={r.name} size={28} /></Link>],
          ['Orders today', (r) => num(r.ordersToday), { align: 'right' }],
          ['Yesterday', (r) => num(r.ordersYesterday), { align: 'right' }],
          ['Change', (r) => <Change now={r.ordersToday} before={r.ordersYesterday} label="" />, { align: 'right' }],
          ['Voids', (r) => (r.voidsToday ? <Pill tone="warn">{r.voidsToday}</Pill> : '0'), { align: 'right' }],
          ['Sign-ins', (r) => num(r.loginsToday), { align: 'right' }],
          ['Failed requests', (r) => (r.failuresToday ? <Pill tone="bad">{r.failuresToday}</Pill> : '0'), { align: 'right' }],
        ]} />
      </Panel>
    </Drawer>
  )
}

/*══════════════════════════ Order and printing speed ══*/

const STAGES = [
  ['betweenOrders', 'Between orders', 'How often a new order is placed', ShoppingBag],
  ['toReceiptPrint', 'Order → receipt printed', 'From payment to the receipt printing', Printer],
  ['toKitchenPrint', 'Order → kitchen ticket printed', 'From payment to the kitchen printer', Printer],
  ['toKitchen', 'Order → kitchen screen', 'From payment to the kitchen display', Utensils],
  ['waitBeforeStart', 'Waiting in the kitchen', 'Kitchen screen until someone starts it', Clock],
  ['prepare', 'Preparing', 'Started until ready', Utensils],
  ['readyToCollected', 'Ready → collected', 'Ready until handed over', CheckCircle2],
  ['total', 'Whole order', 'Placed until collected (or ready)', Timer],
]

export function OrderSpeed({ clientId, embedded }) {
  const [days, setDays] = useState(1)
  const { data: d, error, busy, reload } = useData(() => observability.orderSpeed(clientId, days), [clientId, days], 60000)
  const slow = (k, v) => (v == null ? undefined : (k === 'toReceiptPrint' || k === 'toKitchenPrint' || k === 'toKitchen') ? (v > 20 ? 'var(--danger)' : v > 8 ? 'var(--warning)' : undefined) : undefined)
  return (
    <div className="space-y-4">
      {!embedded && <PageHeader icon={Timer} title="Order and printing speed" description="How fast orders are placed, printed and prepared — each step with its timestamp and the time between." />}
      <Toolbar filters={<Segmented value={days} onChange={setDays} options={[[1, 'Today (24 h)'], [7, '7 days'], [30, '30 days']]} />} right={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} unreachable={d?.unreachable} />
      {d && (
        <>
          <div className="ayn-grid">
            <StatCard icon={ShoppingBag} label="Orders" value={num(d.orders)} sub={`${d.perHour} per hour on average`} chart={<Bars data={d.perHourSeries} color="var(--success)" height={26} label={(x) => `${x.hour} (Saudi): ${x.value} orders`} />} />
            <StatCard icon={TrendingUp} label="Busiest hour" value={d.busiestHour ? `${d.busiestHour.orders} orders` : '—'} sub={d.busiestHour?.hour ?? 'no orders'} />
            <StatCard icon={Printer} label="Not printed" value={num(d.notPrinted)} tone={d.notPrinted ? 'warn' : 'ok'} sub="orders with no print recorded" />
            <StatCard icon={Zap} label="Bill print (on the till)" value={ms(d.print?.medianMs)}
              tone={d.print?.failed ? 'bad' : d.print?.medianMs > 1000 ? 'warn' : d.print?.measured ? 'ok' : 'neutral'}
              sub={d.print?.measured ? `${d.print.underOneSecondPct}% under 1 s · 90%: ${ms(d.print.p90Ms)}${d.print.failed ? ` · ${d.print.failed} failed` : ''}` : 'no timed prints yet'} />
            <StatCard icon={Vault} label="Cash drawer" value={num(d.drawer?.opened ?? 0)}
              tone={d.drawer?.failed ? 'bad' : d.drawer?.cashWithoutDrawer ? 'warn' : 'ok'}
              sub={`opened · ${d.drawer?.failed ?? 0} failed · ${d.drawer?.noSale?.length ?? 0} without a sale${d.drawer?.cashWithoutDrawer ? ` · ${d.drawer.cashWithoutDrawer} cash sales with no opening` : ''}${d.drawer?.avgMs ? ` · avg ${ms(d.drawer.avgMs)}` : ''}`} />
          </div>
          {(d.print?.failures?.length > 0 || d.print?.slowReasons?.length > 0) && (
            <Panel title="Why bills were slow or did not print" subtitle="From each till's own timing: the step that took longest, or the reason it failed">
              <div className="grid gap-2 md:grid-cols-2">
                {d.print.failures.map((f) => (
                  <div key={f.code} className="rounded-xl border p-3" style={{ borderColor: 'var(--danger)' }} data-testid="print-failure">
                    <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--danger)' }}><XCircle className="w-4 h-4" />{FAIL_LABEL[f.code] ?? f.code} · {f.count}×</div>
                    <p className="mt-1 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>{f.example}</p>
                  </div>
                ))}
                {d.print.slowReasons.map((r) => (
                  <div key={r.reason} className="rounded-xl border p-3" style={{ borderColor: 'var(--warning)' }}>
                    <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--warning)' }}><Timer className="w-4 h-4" />{r.reason} · {r.count}×</div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          {d.drawer?.noSale?.length > 0 && (
            <Panel title="Cash drawer opened without a sale" subtitle="Every opening is accounted for: who, when, how and why" pad={false}>
              <Table rows={d.drawer.noSale.map((n, i) => ({ ...n, id: `ns-${i}` }))}
                columns={[
                  ...(clientId ? [] : [['Client', (n) => n.client]]),
                  ['When', (n) => <Stamp at={n.at} />],
                  ['Who', (n) => <span className="font-semibold">{n.by ?? '—'}</span>],
                  ['Reason', (n) => (n.reason === 'no_sale' ? 'No sale (button)' : n.reason ?? '—')],
                  ['Through', (n) => VIA[n.via] ?? n.via ?? '—'],
                  ['Result', (n) => (n.ok ? <Pill tone="ok">opened · {ms(n.ms)}</Pill> : <Pill tone="bad" title={n.error ?? ''}>failed</Pill>)],
                ]} />
            </Panel>
          )}
          <Panel title="Each step" subtitle="Median (half were faster) · 90% were faster than · slowest">
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {STAGES.map(([k, label, hint, Icon]) => {
                const st = d.stages?.[k] ?? {}
                return (
                  <div key={k} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }} title={hint}>
                    <div className="flex items-center gap-1.5 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}><Icon className="w-3.5 h-3.5" />{label}</div>
                    <div className="text-[length:calc(18px*var(--fz))] font-semibold tabular-nums mt-1" style={{ color: slow(k, st.median) ?? 'var(--text)' }}>{dur(st.median)}</div>
                    <div className="text-[length:calc(11.5px*var(--fz))] mt-0.5 flex gap-3" style={{ color: 'var(--text3)' }}>
                      <span>90%: {dur(st.p90)}</span><span>max {dur(st.max)}</span><span>{num(st.count ?? 0)} orders</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>
          <Panel title="Orders, newest first" subtitle="Click an order for its full timeline" pad={false}>
            <Table rows={d.list.map((o) => ({ ...o, id: `${o.clientId}-${o.invoiceNo}` }))} empty="No orders in this period."
              expand={(o) => <OrderTimeline o={o} />}
              columns={[
                ...(clientId ? [] : [['Client', (o) => o.client]]),
                ['Invoice', (o) => <span className="font-mono">{o.invoiceNo}</span>],
                ['Placed', (o) => <Stamp at={o.placedAt} />],
                ['Gap', (o) => dur(o.secondsSincePrevious), { align: 'right' }],
                ['Receipt', (o) => <ReceiptCell o={o} slow={slow} />, { align: 'right' }],
                ['Drawer', (o) => <DrawerCell o={o} />, { align: 'right' }],
                ['Kitchen print', (o) => <span style={{ color: slow('toKitchenPrint', o.toKitchenPrint) }}>{o.kitchenPrintedAt ? `+${dur(o.toKitchenPrint)}` : '—'}</span>, { align: 'right' }],
                ['Prepared in', (o) => dur(o.prepare), { align: 'right' }],
                ['Total', (o) => dur(o.total), { align: 'right' }],
                ['Who', (o) => <span className="font-semibold" style={{ color: 'var(--text)' }}>{o.cashier ?? '—'}</span>],
                ['Device', (o) => <span title={o.deviceId ?? ''}>{o.channel === 'app' ? 'App' : 'Web'}{o.device ? ` · ${o.device}` : ''}</span>],
                ['Printed', (o) => (o.printed ? <Pill tone="ok">Yes{o.prints > 1 ? ` ×${o.prints}` : ''}</Pill> : <Pill tone="warn">No</Pill>)],
                ['Items', (o) => o.items, { align: 'right' }],
                ['Amount', (o) => sar(o.totalH), { align: 'right' }],
              ]} />
          </Panel>
        </>
      )}
    </div>
  )
}

const VIA = { usb: 'USB printer', bluetooth: 'Bluetooth printer', network: 'Wi-Fi printer', cloud: 'Cloud printer', system: 'Print dialog', app: 'App (SUNMI / system)', 'app-sunmi': 'SUNMI app', preview: 'Screen preview' }
const FAIL_LABEL = { NO_PRINTER: 'No printer set', NEED_PAIRING: 'Printer not connected', TIMEOUT: 'Printer did not answer', NETWORK_UNREACHABLE: 'Printer unreachable', MIXED_CONTENT: 'Insecure printer address',
  BLUETOOTH_UNSUPPORTED: 'No Bluetooth on this device', USB_UNSUPPORTED: 'No USB on this browser', CANCELLED: 'Cancelled at the print dialog', NO_DRAWER: 'No drawer set', FAILED: 'Printer error' }
const STEP_LABEL = { save: 'Save sale (server)', lookup: 'Business details', render: 'Draw receipt', send: 'Send to printer', queue: 'Cloud queue', app: 'App printing', dialog: 'Print dialog',
  'app.check': 'App: check printer', 'app.draw': 'App: draw', 'app.send': 'Printer printing', 'app.measure': 'App: measure', 'app.drawer': 'App: open drawer' }
const tillTone = (v) => (v == null ? undefined : v > 3000 ? 'var(--danger)' : v > 1000 ? 'var(--warning)' : 'var(--success)')

/** Receipt column: the till's own time (tap → paper), red with the reason when it failed. */
function ReceiptCell({ o, slow }) {
  const r = o.receipt
  if (r && !r.ok) return <Pill tone="bad" title={r.error ?? ''} data-testid="receipt-failed">failed{r.tries > 1 ? ` ×${r.tries}` : ''}</Pill>
  if (!o.receiptPrintedAt) return <Pill tone="warn">not printed</Pill>
  return (
    <span title={r?.why ?? ''}>
      {r?.ms != null && <b style={{ color: tillTone(r.ms) }}>{ms(r.ms)}</b>}
      {r?.ms != null && ' · '}<span style={{ color: slow('toReceiptPrint', o.toReceiptPrint) }}>+{dur(o.toReceiptPrint)}</span>
      {r?.failedTries ? <Pill tone="warn"> {r.failedTries} failed first</Pill> : null}
    </span>
  )
}

function DrawerCell({ o }) {
  const d = o.drawer
  if (!d) return o.paidCash ? <span title="Paid in cash but no drawer opening was recorded" style={{ color: 'var(--warning)' }}>none</span> : <span style={{ color: 'var(--text3)' }}>—</span>
  if (!d.ok) return <Pill tone="bad" title={d.error ?? ''} data-testid="drawer-failed">failed</Pill>
  return <b style={{ color: tillTone(d.ms) }} title={VIA[d.via] ?? d.via ?? ''}>{ms(d.ms)}</b>
}

/** One print or drawer opening, step by step: a bar per step, the longest one named. */
function StepBars({ e }) {
  const steps = Object.entries(e.steps ?? {}).filter(([k]) => k !== 'app.slowPath')
  const total = Math.max(1, ...steps.map(([, v]) => v), e.ms ?? 0)
  const worst = steps.reduce((a, b) => (b[1] > (a?.[1] ?? -1) ? b : a), null)
  return (
    <div className="space-y-1">
      {steps.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[150px_minmax(0,1fr)_70px] items-center gap-2 text-[length:calc(11.5px*var(--fz))]">
          <span style={{ color: k === worst?.[0] && v > 500 ? 'var(--warning)' : 'var(--text2)' }}>{STEP_LABEL[k] ?? k}</span>
          <div className="h-2 rounded" style={{ background: 'var(--border)' }}><div className="h-2 rounded" style={{ width: `${Math.max(2, (v / total) * 100)}%`, background: k === worst?.[0] && v > 500 ? 'var(--warning)' : 'var(--primary)' }} /></div>
          <span className="text-end tabular-nums">{ms(v)}</span>
        </div>
      ))}
    </div>
  )
}

/** Prints and drawer openings for one order, each green or red, with its steps and reason. */
function DeviceLog({ o }) {
  const log = o.printLog ?? []
  if (log.length === 0) return <p style={{ color: 'var(--text3)' }}>Nothing printed and no drawer opening recorded for this order.</p>
  return (
    <div className="space-y-2.5">
      {o.receipt?.why && <Note tone={o.receipt.ok ? 'warn' : 'bad'}>{o.receipt.why}</Note>}
      {log.map((e, i) => (
        <div key={i} className="rounded-lg border p-2.5" style={{ borderColor: e.ok ? 'var(--border)' : 'var(--danger)' }} data-testid="device-event">
          <div className="flex flex-wrap items-center gap-2 text-[length:calc(12.5px*var(--fz))]">
            {e.ok ? <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} /> : <XCircle className="w-4 h-4" style={{ color: 'var(--danger)' }} />}
            <b>{e.kind === 'Drawer' ? 'Cash drawer' : `${e.kind} print`}</b>
            <span style={{ color: 'var(--text3)' }}>{stamp(e.at)}{e.by ? ` · ${e.by}` : ''}{e.printer ? ` · ${e.printer}` : ''}{e.via ? ` · ${VIA[e.via] ?? e.via}` : ''}{e.source ? ` · ${e.source === 'app' ? 'app' : 'web'}` : ''}</span>
            {e.ms != null && <b className="ms-auto" style={{ color: e.ok ? tillTone(e.ms) : 'var(--danger)' }}>{ms(e.ms)}</b>}
          </div>
          {!e.ok && <p className="mt-1 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--danger)' }}>{FAIL_LABEL[e.errorCode] ? `${FAIL_LABEL[e.errorCode]}: ` : ''}{e.error ?? 'no reason given'}</p>}
          {e.steps && <div className="mt-2"><StepBars e={e} /></div>}
        </div>
      ))}
    </div>
  )
}

/** The API calls the till made for this order (save the sale, print log, drawer…), each with its time and SQL. */
function ApiCalls({ o }) {
  const [d, setD] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const load = async () => {
    setBusy(true); setErr(null)
    try { setD(await observability.orderCalls(o.clientId, o.invoiceNo)) } catch (e) { setErr(e?.message ?? String(e)) } finally { setBusy(false) }
  }
  if (!d) return (
    <div className="flex items-center gap-2">
      <button type="button" className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }} onClick={load} disabled={busy} data-testid="load-calls"><Network className="w-4 h-4" />{busy ? 'Loading…' : 'Show API calls and queries'}</button>
      {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
    </div>
  )
  if (d.calls.length === 0) return <p style={{ color: 'var(--text3)' }}>No API calls recorded around this order.</p>
  return (
    <div className="space-y-1.5" data-testid="order-calls">
      {d.calls.map((c, i) => (
        <details key={i} className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: c.ok ? 'var(--border)' : 'var(--danger)' }}>
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-[length:calc(12px*var(--fz))]">
            <span className="font-mono font-semibold">{c.method}</span>
            <span className="font-mono min-w-0 flex-1 truncate">{c.path}</span>
            <span style={{ color: 'var(--text3)' }}>{stamp(c.at)}</span>
            <Pill tone={c.ok ? 'ok' : 'bad'}>{c.status}</Pill>
            <b style={{ color: c.ms > 1000 ? 'var(--danger)' : c.ms > 300 ? 'var(--warning)' : 'var(--text)' }}>{ms(c.ms)}</b>
            <span style={{ color: 'var(--text3)' }}>db {ms(c.databaseMs)} · {c.queryCount} queries</span>
          </summary>
          {c.error && <p className="mt-1 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--danger)' }}>{c.error}</p>}
          <div className="mt-1.5 space-y-1">
            {c.queries.map((q, j) => (
              <div key={j} className="grid grid-cols-[minmax(0,1fr)_70px_60px] gap-2 text-[length:calc(11px*var(--fz))]">
                <code className="truncate" title={q.sql}>{q.sql}</code>
                <span className="text-end tabular-nums" style={{ color: q.ms > 200 ? 'var(--warning)' : 'var(--text2)' }}>{ms(q.ms)}</span>
                <span className="text-end tabular-nums" style={{ color: 'var(--text3)' }}>{q.rows == null || q.rows < 0 ? '—' : `${q.rows} rows`}</span>
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  )
}

function OrderTimeline({ o }) {
  const steps = [['Placed', o.placedAt], ['Drawer opened', o.drawer?.ok ? o.drawer.at : null], ['Receipt printed', o.receiptPrintedAt], ['Kitchen ticket printed', o.kitchenPrintedAt], ['On kitchen screen', o.kitchenSentAt],
    ['Started', o.startedAt], ['Ready', o.readyAt], ['Collected', o.collectedAt]].filter(([, at]) => at)
    .sort((a, b) => new Date(a[1]) - new Date(b[1]))
  return (
    <div className="space-y-3">
    <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {/* What was ordered */}
      <div className="ayn-card overflow-hidden">
        <div className="ayn-heading px-3 pt-3 mb-0">Items ordered</div>
        {(o.lines ?? []).length === 0 ? <p className="p-3" style={{ color: 'var(--text3)' }}>No item lines recorded.</p> : (
          <table className="w-full text-[length:calc(12.5px*var(--fz))]">
            <thead><tr className="border-b border-dotted" style={{ borderColor: 'var(--border2)', color: 'var(--text2)' }}>
              <th className="px-3 py-2 text-start font-semibold">Item</th><th className="px-3 py-2 text-end font-semibold">Qty</th><th className="px-3 py-2 text-end font-semibold">Amount</th></tr></thead>
            <tbody>{o.lines.map((l, i) => (
              <tr key={i} className="border-b border-dotted last:border-0" style={{ borderColor: 'var(--border)' }}>
                <td className="px-3 py-1.5" style={{ color: 'var(--text)' }}><span className="font-semibold">{l.name}</span>{l.options && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{l.options}</span>}</td>
                <td className="px-3 py-1.5 text-end tabular-nums">{l.qty}</td>
                <td className="px-3 py-1.5 text-end tabular-nums">{sar(l.totalH)}</td>
              </tr>))}</tbody>
          </table>)}
      </div>
      {/* Who, where, printed */}
      <div className="ayn-card p-3">
        <div className="ayn-heading">Who and where</div>
        <dl className="ayn-dl">
          <div><dt>Taken by</dt><dd>{o.cashier ?? '—'}</dd></div>
          <div><dt>From</dt><dd>{o.channel === 'app' ? 'Mobile app' : 'Web POS'}{o.device ? ` · ${o.device}` : ''}{o.appVersion ? ` · v${o.appVersion}` : ''}</dd></div>
          <div><dt>Order type</dt><dd>{o.type ?? '—'}{o.orderNo ? ` · order #${o.orderNo}` : ''}</dd></div>
          <div><dt>Printed</dt><dd>{o.receipt ? (o.receipt.ok ? `Yes · ${ms(o.receipt.ms)} on the till` : `No — ${o.receipt.error ?? 'failed'}`) : o.printed ? 'Yes' : 'Not printed'}</dd></div>
          <div><dt>Cash drawer</dt><dd>{o.drawer ? (o.drawer.ok ? `Opened in ${ms(o.drawer.ms)} (${VIA[o.drawer.via] ?? o.drawer.via ?? '—'})` : `Did not open — ${o.drawer.error ?? 'failed'}`) : o.paidCash ? 'Cash sale, no opening recorded' : '—'}</dd></div>
        </dl>
      </div>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="ayn-card p-3"><div className="ayn-heading">Bill print and cash drawer</div><DeviceLog o={o} /></div>
      <div className="ayn-card p-3"><div className="ayn-heading">API calls and database queries</div><ApiCalls o={o} /></div>
    </div>
    <div className="ayn-card p-3">
      <ol className="flex flex-wrap items-start gap-y-3">
        {steps.map(([label, at], i) => (
          <li key={label} className="flex items-start">
            <div className="text-center min-w-[110px]">
              <div className="mx-auto w-2.5 h-2.5 rounded-full" style={{ background: i === steps.length - 1 ? 'var(--success)' : 'var(--primary)' }} />
              <p className="text-[length:calc(12px*var(--fz))] font-medium mt-1" style={{ color: 'var(--text)' }}>{label}</p>
              <p className="text-[length:calc(11.5px*var(--fz))] font-mono" style={{ color: 'var(--text3)' }}>{stamp(at)}</p>
            </div>
            {i < steps.length - 1 && (
              <div className="pt-0.5 px-1 text-center">
                <div className="w-16 border-t border-dotted mt-[5px]" style={{ borderColor: 'var(--border2)' }} />
                <p className="text-[length:calc(11px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>+{dur((new Date(steps[i + 1][1]) - new Date(at)) / 1000)}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="text-[length:calc(11.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>{o.items} items · {o.type ?? '—'} · {o.prints} print{o.prints === 1 ? '' : 's'} · by {o.cashier ?? '—'}</p>
    </div>
    </div>
  )
}

/*══════════════════════════ Sessions: open and close ══*/

export function Sessions({ clientId, embedded }) {
  const [days, setDays] = useState(14)
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const { data: d, error, busy, reload } = useData(() => observability.sessions(clientId, days), [clientId, days], 60000)
  const rows = (d?.items ?? []).filter((s) => (!status || (status === 'open' ? !s.closedAt : status === 'diff' ? s.discrepancyH : !!s.closedAt))
    && (!q || `${s.client} ${s.openedBy} ${s.closedBy} ${s.branch} ${s.sessionNo}`.toLowerCase().includes(q.toLowerCase())))
  return (
    <div className="space-y-4">
      {!embedded && <PageHeader icon={CalendarClock} title="Sessions" description="When each client opened and closed its day: who, how long, how many orders, and whether the cash matched." />}
      <div className="ayn-grid">
        <StatCard icon={Clock} label="Open now" value={num(d?.openNow ?? 0)} tone={d?.openNow ? 'info' : 'neutral'} onClick={() => setStatus('open')} />
        <StatCard icon={Timer} label="Average day" value={dur((d?.avgMinutesOpen ?? 0) * 60)} sub="from open to close" />
        <StatCard icon={AlertTriangle} label="Cash did not match" value={num(d?.withDiscrepancy ?? 0)} tone={d?.withDiscrepancy ? 'warn' : 'ok'} onClick={() => setStatus('diff')} />
      </div>
      <Toolbar filters={<><Segmented value={days} onChange={setDays} options={[[1, '24 h'], [14, '14 days'], [60, '60 days']]} /><Segmented value={status} onChange={setStatus} options={[['', 'All'], ['open', 'Open'], ['closed', 'Closed'], ['diff', 'Cash mismatch']]} /></>}
               search={q} onSearch={setQ} placeholder="Find a client, person or session no." active={!!status} onClear={() => { setStatus(''); setQ('') }} right={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} unreachable={d?.unreachable} />
      <Panel pad={false}>
        <Table rows={rows.map((s) => ({ ...s, id: `${s.clientId}-${s.sessionNo}` }))} empty="No sessions in this period."
          expand={(s) => (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="ayn-card p-3"><Section title="Opened"><p className="text-[length:calc(12.5px*var(--fz))]">{when(s.openedAt)} by <b>{s.openedBy ?? '—'}</b><br />Float {sar(s.openingH)}</p></Section></div>
              <div className="ayn-card p-3"><Section title="Closed">{s.closedAt ? <p className="text-[length:calc(12.5px*var(--fz))]">{when(s.closedAt)} by <b>{s.closedBy ?? '—'}</b><br />Expected {sar(s.expectedH)} · counted {sar(s.countedH)}</p> : <p className="text-[length:calc(12.5px*var(--fz))]">Still open ({dur(s.minutesOpen * 60)})</p>}</Section></div>
              <div className="ayn-card p-3"><Section title="Trading"><p className="text-[length:calc(12.5px*var(--fz))]">{num(s.orders)} orders · {num(s.voids)} voids · {sar(s.salesH)}{s.reopened ? <><br />Reopened {s.reopened}×</> : null}{s.discrepancyReason ? <><br />Reason: {s.discrepancyReason}</> : null}</p></Section></div>
            </div>
          )}
          columns={[
            ...(clientId ? [] : [['Client', (s) => s.client]]),
            ['Session', (s) => <span className="font-mono">{s.sessionNo}</span>],
            ['Branch', (s) => s.branch ?? '—'],
            ['Opened', (s) => <span title={when(s.openedAt)}>{when(s.openedAt)}</span>],
            ['By', (s) => s.openedBy ?? '—'],
            ['Closed', (s) => (s.closedAt ? when(s.closedAt) : <Pill tone="info">open</Pill>)],
            ['Open for', (s) => dur((s.minutesOpen ?? 0) * 60), { align: 'right' }],
            ['Orders', (s) => num(s.orders), { align: 'right' }],
            ['Sales', (s) => sar(s.salesH), { align: 'right' }],
            ['Cash', (s) => (s.discrepancyH ? <Pill tone={Math.abs(s.discrepancyH) > 5000 ? 'bad' : 'warn'}>{s.discrepancyH > 0 ? '+' : ''}{sar(s.discrepancyH)}</Pill> : s.closedAt ? <Pill tone="ok">matched</Pill> : '—')],
          ]} />
      </Panel>
    </div>
  )
}

/*══════════════════════════ Failures for one client, in depth ══*/

const KIND_TONE = { server: 'bad', refused: 'warn', not_found: 'neutral', conflict: 'warn', invalid: 'info' }

export function ClientFailures({ clientId }) {
  const [days, setDays] = useState(7)
  const [q, setQ] = useState('')
  const { data: d, error, busy, reload } = useData(() => observability.failures(clientId, days), [clientId, days])
  const groups = (d?.groups ?? []).filter((g) => !q || `${g.api} ${g.why} ${g.pages.map((p) => p.page).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-4">
      <div className="ayn-grid">
        <StatCard icon={XCircle} label="Failed requests" value={num(d?.totals?.failures ?? 0)} tone={d?.totals?.failures ? 'bad' : 'ok'} sub={`${num(d?.totals?.distinct ?? 0)} different problems`} />
        <StatCard icon={Ban} label="Voids" value={num(d?.totals?.voids ?? 0)} tone={d?.totals?.voids ? 'warn' : 'ok'} sub={sar(d?.totals?.voidsH ?? 0)} />
      </div>
      <Toolbar filters={<Segmented value={days} onChange={setDays} options={[[1, '24 h'], [7, '7 days'], [30, '30 days']]} />} search={q} onSearch={setQ}
               placeholder="Find an API, reason or page" onClear={() => setQ('')} right={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} unreachable={d?.unreachable} />
      <Panel title="What failed" subtitle="Grouped by API, answer and reason · most frequent first · click for the full story" pad={false}>
        <Table rows={groups.map((g) => ({ ...g, id: g.key }))} empty="Nothing failed in this period."
          expand={(g) => <FailureDetail g={g} />}
          columns={[
            ['API', (g) => <span className="font-mono text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text)' }}>{g.method} {g.api}</span>, { max: 320 }],
            ['Answer', (g) => <Pill tone={KIND_TONE[g.kind]}>{g.status}</Pill>],
            ['Why', (g) => <span className="line-clamp-2">{g.why}</span>, { max: 360 }],
            ['Times', (g) => <b>{num(g.occurrences)}</b>, { align: 'right' }],
            ['Per day', (g) => g.perDay, { align: 'right' }],
            ['Pages', (g) => g.pagesAffected, { align: 'right' }],
            ['Users', (g) => g.users, { align: 'right' }],
            ['Took', (g) => ms(g.avgMs), { align: 'right' }],
            ['Last', (g) => ago(g.lastAt)],
          ]} />
      </Panel>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Voided orders" subtitle="Who voided what, when, and how long after the sale" pad={false}>
          <Table rows={d?.voids?.map((v) => ({ ...v, id: v.invoiceNo }))} empty="No voids." columns={[
            ['Invoice', (v) => <span className="font-mono">{v.invoiceNo}</span>],
            ['Sold', (v) => when(v.soldAt)], ['Voided', (v) => when(v.voidedAt)],
            ['After', (v) => (v.minutesAfterSale == null ? '—' : dur(v.minutesAfterSale * 60)), { align: 'right' }],
            ['By', (v) => v.by ?? v.cashier ?? '—'], ['Reason', (v) => v.reason], ['Amount', (v) => sar(v.totalH), { align: 'right' }],
          ]} />
        </Panel>
        <Panel title="Why orders are voided">
          <div className="space-y-2.5">
            {(d?.voidReasons ?? []).length === 0 && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>No voids.</p>}
            {(d?.voidReasons ?? []).map((r) => (
              <div key={r.reason} title={`${r.times} voids · ${sar(r.totalH)}`}>
                <div className="flex justify-between text-[length:calc(12px*var(--fz))] mb-1"><span style={{ color: 'var(--text)' }}>{r.reason}</span><span style={{ color: 'var(--text3)' }}>{r.times} · {sar(r.totalH)}</span></div>
                <Meter value={r.times} max={d.voidReasons[0].times} height={5} color="var(--warning)" />
              </div>
            ))}
            {(d?.voidsBy ?? []).length > 0 && (
              <Section title="Voided by">{d.voidsBy.map((v) => <p key={v.who} className="text-[length:calc(12.5px*var(--fz))] flex justify-between"><span>{v.who}</span><span style={{ color: 'var(--text3)' }}>{v.times} · {sar(v.totalH)}</span></p>)}</Section>
            )}
          </div>
        </Panel>
      </div>
    </div>
  )
}

function FailureDetail({ g }) {
  const s = g.scenario
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="ayn-card p-3 space-y-3">
        <Section title="The scenario (latest time it failed)">
          <dl className="text-[length:calc(12.5px*var(--fz))] grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {[['When', when(s.at)], ['Who', s.user ?? 'not signed in'], ['On page', s.page ?? '—'], ['Came from', s.previousPage ?? '—'],
              ['Doing', [s.action, s.module].filter(Boolean).join(' · ') || '—'], ['Record', s.on || '—'], ['Request', `${g.method} ${s.path}`], ['Request id', s.requestId]].map(([k, v]) => (
              <><dt key={k} style={{ color: 'var(--text3)' }}>{k}</dt><dd className="break-all" style={{ color: 'var(--text)' }}>{v}</dd></>
            ))}
          </dl>
          {s.detail && <pre className="mt-2 text-[length:calc(11.5px*var(--fz))] font-mono whitespace-pre-wrap break-words max-h-40 overflow-auto" style={{ color: 'var(--text2)' }}>{s.detail}</pre>}
        </Section>
        <Section title="How often">
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{num(g.occurrences)} times since {when(g.firstAt)} · about {g.perDay} a day · {g.perHourWhenHappening} an hour while it happens · {g.users} user(s)</p>
          <Bars data={g.byHour.map((v, i) => ({ label: `${HOURS[i]} Saudi time`, value: v }))} color="var(--danger)" height={34} />
          <div className="flex justify-between text-[length:calc(10.5px*var(--fz))]" style={{ color: 'var(--text3)' }}><span>00:00</span><span>12:00</span><span>23:00</span></div>
        </Section>
      </div>
      <div className="ayn-card p-3 space-y-3">
        <Section title={`Pages where it happens (${g.pagesAffected})`}>
          {g.pages.length === 0 ? <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Page not reported.</p>
            : g.pages.map((p) => <p key={p.page} className="text-[length:calc(12.5px*var(--fz))] flex justify-between"><span className="font-mono">{p.page}</span><span style={{ color: 'var(--text3)' }}>{p.times}×</span></p>)}
        </Section>
        <Section title={`Queries it ran (${g.queries.length}) · took ${ms(g.avgMs)}, database ${ms(g.avgDbMs)}`}>
          {g.queries.length === 0 ? <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>It failed before reaching the database.</p>
            : g.queries.map((q) => (
              <div key={q.seq} className="text-[length:calc(11.5px*var(--fz))] border-b border-dotted pb-1.5" style={{ borderColor: 'var(--border)' }}>
                <span className="font-mono" style={{ color: 'var(--text)' }}>{q.sql}</span>
                <span className="ms-2" style={{ color: q.ms >= 200 ? 'var(--danger)' : 'var(--text3)' }}>{ms(q.ms)}{q.rows >= 0 ? ` · ${q.rows} rows` : ''}</span>
              </div>
            ))}
        </Section>
        <Section title="Recent occurrences">
          {g.recent.map((r) => <p key={r.requestId} className="text-[length:calc(12px*var(--fz))] flex justify-between gap-2"><span>{when(r.at)} · {r.user ?? '—'} · {r.page ?? '—'}</span><span style={{ color: 'var(--text3)' }}>{ms(r.ms)}</span></p>)}
        </Section>
      </div>
    </div>
  )
}

/*══════════════════════════ Revenue ══*/

export function Revenue() {
  const toast = useToast()
  const { data: r, error, busy, reload } = useData(() => observability.revenue(), [])
  const pay = useData(() => observability.payments(), [])
  const [by, setBy] = useState('byPlan')
  const [form, setForm] = useState(null)
  const save = async () => {
    try {
      await observability.recordPayment({ ...form, clientId: Number(form.clientId), amountH: Math.round(Number(form.amount) * 100) })
      toast.success('Payment recorded', 'The client balance was reduced by this amount.'); setForm(null); reload(); pay.reload()
    } catch (e) { toast.error('Could not record', e.message) }
  }
  return (
    <div className="space-y-4">
      <PageHeader icon={TrendingUp} title="Revenue" description="Subscription income, payments received and renewals coming up — from the clients' plans and recorded payments."
                  actions={<><button onClick={() => setForm({ clientId: '', amount: '', method: 'Bank transfer', reference: '', period: '', paidOn: new Date().toISOString().slice(0, 10) })}
                                     className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Plus className="w-3.5 h-3.5" /> Record payment</button>
                    <Refresh busy={busy} onClick={() => { reload(); pay.reload() }} /></>} />
      <Problems error={error} />
      {r && (
        <>
          <div className="ayn-grid">
            <StatCard icon={TrendingUp} label="Monthly recurring (MRR)" value={sar(r.mrrH)} sub={`${r.payingClients} paying clients`} chart={<Bars data={r.monthly.map((m) => ({ label: m.label, value: m.mrrH }))} color="var(--success)" height={26} label={(x) => `${x.label}: ${sar(x.value)}`} />} />
            <StatCard icon={CalendarClock} label="Yearly (ARR)" value={sar(r.arrH)} sub={`ARPU ${sar(r.arpuH)} / month`} />
            <StatCard icon={Wallet} label="Paid this month" value={sar(r.paidThisMonthH)} sub={<Change now={r.paidThisMonthH} before={r.paidLastMonthH} label="vs last month" />} />
            <StatCard icon={AlertTriangle} label="Outstanding" value={sar(r.outstandingH)} tone={r.outstandingH ? 'warn' : 'ok'} sub="owed by clients" />
            <StatCard icon={Ban} label="Paused (suspended)" value={sar(r.suspendedMrrH)} tone={r.suspendedMrrH ? 'warn' : 'neutral'} sub="monthly value not billed" />
            <StatCard icon={Users2} label="On trial" value={num(r.trials)} sub="not yet paying" />
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Panel title="Last 12 months" subtitle="Bars: payments received · line: MRR at month end">
              <div className="flex items-end gap-1.5 h-[150px]">
                {r.monthly.map((m) => {
                  const max = Math.max(1, ...r.monthly.map((z) => Math.max(z.paidH, z.mrrH)))
                  return (
                    <div key={m.month} className="flex-1 flex flex-col justify-end items-center gap-1 h-full" title={`${m.label}\nPaid ${sar(m.paidH)}\nMRR ${sar(m.mrrH)}\nNew clients ${m.newClients}`}>
                      <div className="w-full flex items-end gap-[2px] h-full">
                        <div className="flex-1 rounded-t" style={{ height: `${(m.paidH / max) * 100}%`, background: 'var(--cyan)', minHeight: 2 }} />
                        <div className="flex-1 rounded-t" style={{ height: `${(m.mrrH / max) * 100}%`, background: 'var(--success)', opacity: 0.5, minHeight: 2 }} />
                      </div>
                      <span className="text-[length:calc(10px*var(--fz))]" style={{ color: 'var(--text3)' }}>{m.label.split(' ')[0]}</span>
                    </div>
                  )
                })}
              </div>
              <div className="flex gap-3 mt-2 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }}><span><span style={{ color: 'var(--cyan)' }}>■</span> Paid</span><span><span style={{ color: 'var(--success)' }}>■</span> MRR</span></div>
            </Panel>
            <Panel title="Where it comes from" right={<Segmented value={by} onChange={setBy} options={[['byPlan', 'Plan'], ['byCity', 'City'], ['byType', 'Type'], ['byCycle', 'Cycle']]} />}>
              <div className="space-y-2.5">
                {r[by].length === 0 && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>No paying clients yet.</p>}
                {r[by].map((x) => (
                  <div key={x.label}>
                    <div className="flex justify-between text-[length:calc(12px*var(--fz))] mb-1"><span style={{ color: 'var(--text)' }}>{x.label}</span><span style={{ color: 'var(--text3)' }}>{x.clients} · {sar(x.mrrH)}</span></div>
                    <Meter value={x.mrrH} max={Math.max(1, r[by][0].mrrH)} height={5} color="var(--success)" />
                  </div>
                ))}
              </div>
            </Panel>
          </div>
          <Panel title="Renewals due" subtitle={`${r.renewalsDue.in30} within 30 days (${sar(r.renewalsDue.valueIn30H)}) · ${r.renewalsDue.in60} within 60 · ${r.renewalsDue.in90} within 90`} pad={false}>
            <Table rows={r.renewalsDue.list.map((x) => ({ ...x, id: x.clientId }))} empty="Nothing due in 90 days." columns={[
              ['Client', (x) => <Link to={`/superadmin/clients/${x.clientId}`} className="hover:underline"><ClientBadge id={x.clientId} name={x.client} size={28} /></Link>],
              ['Plan', (x) => x.plan ?? '—'], ['Cycle', (x) => x.cycle ?? '—'], ['Ends', (x) => x.endsOn],
              ['Days left', (x) => <Pill tone={x.days <= 7 ? 'bad' : x.days <= 30 ? 'warn' : 'neutral'}>{x.days}</Pill>, { align: 'right' }],
              ['MRR', (x) => sar(x.mrrH), { align: 'right' }],
            ]} />
          </Panel>
        </>
      )}
      <Panel title="Payments received" pad={false}>
        <Table rows={pay.data ?? []} empty="No payments recorded yet. Use Record payment when a client pays." columns={[
          ['Paid on', (p) => p.paidOn], ['Client', (p) => p.client], ['Amount', (p) => <b>{sar(p.amountH)}</b>, { align: 'right' }],
          ['Method', (p) => p.method], ['Reference', (p) => p.reference ?? '—'], ['Period', (p) => p.period ?? '—'], ['Recorded by', (p) => p.recordedBy ?? '—'],
        ]} />
      </Panel>
      {form && <PaymentForm form={form} setForm={setForm} onSave={save} />}
    </div>
  )
}

function F({ label, children }) {
  return <label className="block"><span className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>{label}</span><div className="mt-1">{children}</div></label>
}

function PaymentForm({ form, setForm, onSave }) {
  const [clients, setClients] = useState([])
  useEffect(() => { clientService.list().then((c) => setClients(c ?? [])).catch(() => setClients([])) }, [])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const cls = 'w-full h-9 px-3 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))]'
  return (
    <Drawer open onClose={() => setForm(null)} title="Record a payment" subtitle="The client's outstanding balance goes down by the amount"
            actions={<button onClick={onSave} disabled={!form.clientId || !(Number(form.amount) > 0)} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>Save payment</button>}>
      <div className="ayn-card p-4 grid gap-3 md:grid-cols-2 max-w-3xl">
        <F label="Client"><SearchSelect value={form.clientId || null} onChange={(v) => set('clientId')({ target: { value: v ?? '' } })} placeholder="Choose…"
          options={clients.map((c) => ({ value: String(c.id), label: c.name }))} /></F>
        <F label="Amount (SAR)"><input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} className={cls} style={{ borderColor: 'var(--border)' }} /></F>
        <F label="Method"><SearchSelect value={form.method} onChange={(v) => v && set('method')({ target: { value: v } })} clearable={false}
          options={['Bank transfer', 'Card', 'Cash', 'Cheque', 'SADAD'].map((m) => ({ value: m, label: m }))} /></F>
        <F label="Paid on"><input type="date" value={form.paidOn} onChange={set('paidOn')} className={cls} style={{ borderColor: 'var(--border)' }} /></F>
        <F label="Reference"><input value={form.reference} onChange={set('reference')} placeholder="Bank reference" className={cls} style={{ borderColor: 'var(--border)' }} /></F>
        <F label="For period"><input value={form.period} onChange={set('period')} placeholder="e.g. Dec 2026" className={cls} style={{ borderColor: 'var(--border)' }} /></F>
      </div>
    </Drawer>
  )
}

/*══════════════════════════ ZATCA phase 2 ══*/


export function Zatca() {
  const { data: d, error, busy, reload } = useData(() => observability.zatcaFleet(), [])
  const [open, setOpen] = useState(null)
  /* Opened from a client's page: ?client=<id> opens that client straight away. */
  const [params] = useSearchParams()
  useEffect(() => { const want = params.get('client'); if (want && d?.items) setOpen(d.items.find((x) => x.clientId === want) ?? null) }, [d, params])
  const [q, setQ] = useState('')
  const [only, setOnly] = useState('')
  const rows = (d?.items ?? []).filter((x) => (!only || x.state === only || (only === 'todo' && (x.state === 'not_started' || x.state === 'in_progress')))
    && (!q || `${x.client} ${x.vatNumber ?? ''} ${x.sellerName ?? ''}`.toLowerCase().includes(q.toLowerCase())))
  const t = d?.totals ?? {}
  const tone = { live: 'ok', attention: 'bad', in_progress: 'warn', not_started: 'neutral', opted_out: 'neutral' }
  return (
    <div className="space-y-4">
      <PageHeader icon={FileCheck2} title="ZATCA phase 2" description="Every client's ZATCA connection per branch, the invoices waiting or refused, and why. Click a client to set it up, send what is waiting, or read the log of calls to ZATCA." />
      <div className="ayn-grid">
        <StatCard icon={CheckCircle2} label="Live" value={`${t.live ?? 0} / ${t.clients ?? 0}`} tone={t.live === t.clients && t.clients ? 'ok' : 'warn'} onClick={() => setOnly('live')} />
        <StatCard icon={AlertTriangle} label="Need attention" value={num(t.attention ?? 0)} tone={t.attention ? 'bad' : 'ok'} onClick={() => setOnly('attention')} />
        <StatCard icon={Clock} label="Setting up / not started" value={`${num(t.inProgress ?? 0)} / ${num(t.notStarted ?? 0)}`} onClick={() => setOnly('todo')} />
        <StatCard icon={Receipt} label="Waiting to send" value={num(t.pending ?? 0)} sub={`${num((t.rejected ?? 0) + (t.blocked ?? 0) + (t.unsigned ?? 0))} refused or stuck`} tone={(t.rejected ?? 0) + (t.blocked ?? 0) ? 'bad' : 'neutral'} />
        <StatCard icon={XCircle} label="Not registered" value={num(t.optedOut ?? 0)} onClick={() => setOnly('opted_out')} />
      </div>
      <Toolbar filters={<Segmented value={only} onChange={setOnly} options={[['', 'All'], ['attention', 'Attention'], ['live', 'Live'], ['todo', 'To do'], ['opted_out', 'Not registered']]} />} search={q} onSearch={setQ}
               placeholder="Find a client or VAT number" active={!!only} onClear={() => { setOnly(''); setQ('') }} right={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} unreachable={d?.unreachable} />
      <Panel pad={false}>
        <Table rows={rows.map((x) => ({ ...x, id: x.clientId }))} onRow={setOpen} empty="No clients." columns={[
          ['Client', (x) => <span className="font-medium" style={{ color: 'var(--text)' }}>{x.client}</span>],
          ['State', (x) => <Pill tone={tone[x.state]}>{x.state.replace('_', ' ')}</Pill>],
          ['Branches live', (x) => `${x.summary?.branchesLive ?? 0} / ${x.summary?.branchesTotal ?? 0}`, { align: 'right' }],
          ['Environment', (x) => [...new Set((x.branches ?? []).map((b) => b.environment))].join(', ') || '—'],
          ['VAT number', (x) => <span className="font-mono">{x.vatNumber ?? '—'}</span>],
          ['Waiting', (x) => num(x.summary?.pending ?? 0), { align: 'right' }],
          ['Refused / stuck', (x) => { const n = (x.summary?.rejected ?? 0) + (x.summary?.blocked ?? 0) + (x.summary?.unsigned ?? 0); return n ? <Pill tone="bad">{n}</Pill> : '0' }, { align: 'right' }],
          ['Accepted', (x) => num(x.summary?.reported ?? 0), { align: 'right' }],
          ['Last problem', (x) => (x.lastError ? <span className="line-clamp-1" style={{ color: 'var(--danger)' }} title={x.lastError.message}>{x.lastError.docRef ? `${x.lastError.docRef}: ` : ''}{x.lastError.message}</span> : '—'), { max: 280 }],
        ]} />
      </Panel>
      {open && (
        <Drawer open onClose={() => { setOpen(null); reload() }} title={`ZATCA · ${open.client}`} subtitle={open.vatNumber ? `VAT ${open.vatNumber}` : 'No VAT number yet'}>
          <ZatcaClientPanel clientId={open.clientId} clientName={open.client} />
        </Drawer>
      )}
    </div>
  )
}

/*══════════════════════════ POS devices (registers seen in sessions) ══*/

export function Devices() {
  const { data: d, error, busy, reload } = useData(() => observability.devices(), [])
  const [q, setQ] = useState('')
  const rows = (d?.items ?? []).filter((x) => !q || `${x.clientName} ${x.name} ${x.branchName} ${x.lastUser}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-4">
      <PageHeader icon={Cpu} title="POS devices" description="Registers seen opening sessions at each client — online while a session is open." />
      <div className="ayn-grid">
        <StatCard label="Devices" value={num(d?.items?.length ?? 0)} />
        <StatCard label="Online now" value={num((d?.items ?? []).filter((x) => x.status === 'online').length)} tone="ok" />
      </div>
      <Toolbar search={q} onSearch={setQ} placeholder="Find a client, register or person" onClear={() => setQ('')} right={<Refresh busy={busy} onClick={reload} />} />
      <Problems error={error} unreachable={d?.unreachable} />
      <Panel pad={false}>
        <Table rows={rows} empty="No registers seen yet." columns={[
          ['Client', (x) => x.clientName], ['Register', (x) => <span className="font-mono">{x.name}</span>], ['Branch', (x) => x.branchName ?? '—'],
          ['Status', (x) => <Pill tone={x.status === 'online' ? 'ok' : 'neutral'}>{x.status}</Pill>], ['Last seen', (x) => ago(x.lastSeenAt)],
          ['Last user', (x) => x.lastUser ?? '—'], ['Sessions', (x) => num(x.sessions), { align: 'right' }],
        ]} />
      </Panel>
    </div>
  )
}

export { useData }

/*══════════════════════════ Settings: Ayn administrators ══*/

export function Administrators() {
  const toast = useToast()
  const { data, error, busy, reload } = useData(() => observability.admins(), [])
  const [form, setForm] = useState(null)
  const [made, setMade] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [expiry, setExpiry] = useState(null)
  const [reset, setReset] = useState(null)
  const [edit, setEdit] = useState(null)
  const [ownerTo, setOwnerTo] = useState(null)
  const sessionOwner = useApp((st) => st.isOwner)
  const myEmail = (() => { try { return localStorage.getItem('possa.email') } catch { return null } })()
  /* Owner-only actions are shown to the owner; the API refuses them for anyone else anyway. */
  const iAmOwner = !!sessionOwner || (data ?? []).some((x) => x.isOwner && x.email === myEmail)
  const doOwner = async (a) => {
    try { await observability.makeAdminOwner(a.id); toast.success('Owner changed', `${a.name} is now the owner.`); setOwnerTo(null); reload() }
    catch (e) { toast.error('Could not change the owner', e.message) }
  }
  const doReset = async (a) => {
    try { await observability.resetAdminTwoFactor(a.id); toast.success('Authenticator reset', `${a.name} sets it up again at the next sign-in.`); setReset(null); reload() }
    catch (e) { toast.error('Could not reset', e.message) }
  }
  const create = async () => {
    try { const r = await observability.createAdmin({ ...form, expiresOn: form.expiresOn || null }); setMade(r); setForm(null); reload() } catch (e) { toast.error('Could not create', e.message) }
  }
  const toggle = async (a, reason) => {
    try { await observability.setAdminStatus(a.id, !a.active, reason); toast.success(a.active ? 'Administrator deactivated' : 'Administrator activated'); setConfirm(null); reload() }
    catch (e) { toast.error('Could not update', e.message) }
  }
  const cls = 'w-full h-9 px-3 rounded-lg border bg-transparent text-[length:calc(12.5px*var(--fz))]'
  return (
    <div className="space-y-4">
      <PageHeader icon={Users2} title="Administrators" description="The people who can sign in to Ayn: password, then the code from their authenticator app."
                  actions={<><button onClick={() => setForm({ name: '', username: '', email: '', mobile: '', role: 'Super admin', expiresOn: '' })} className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}><Plus className="w-3.5 h-3.5" /> Add administrator</button><Refresh busy={busy} onClick={reload} /></>} />
      <Problems error={error} />
      {made && <Note tone="ok" title={`Administrator ${made.username} created`}>Temporary password: <code className="font-mono font-semibold">{made.temporaryPassword}</code> — give it to them separately; they must change it at first sign-in, then set up the authenticator. It is not shown again.</Note>}
      <Panel pad={false}>
        <Table rows={data ?? []} empty="No administrators." columns={[
          ['Name', (a) => <span className="font-medium" style={{ color: 'var(--text)' }}>{a.name} {a.isOwner && <Pill tone="info">Owner</Pill>}</span>], ['Username', (a) => a.username ?? '—'], ['Email', (a) => a.email],
          ['Mobile', (a) => a.mobile ?? '—'],
          ['Authenticator', (a) => (a.twoFactor ? <Pill tone="ok">On</Pill> : <Pill tone="warn">At next sign-in</Pill>)],
          ['Role', (a) => a.role], ['Status', (a) => <Pill tone={a.expired ? 'bad' : a.active ? 'ok' : 'neutral'}>{a.expired ? 'Ended' : a.active ? 'Active' : 'Deactivated'}</Pill>],
          ['Ends', (a) => a.isOwner ? <span style={{ color: 'var(--text3)' }}>Never (owner)</span> : <button onClick={() => setExpiry(a)} className="hover:underline tabular-nums" style={{ color: a.expired ? 'var(--danger)' : a.expiresOn ? 'var(--text)' : 'var(--text3)' }} title="Change the end date">{a.expiresOn ? fmtDay(a.expiresOn) : 'No end date'}</button>],
          ['Password', (a) => (a.mustChangePassword ? <Pill tone="warn">must change</Pill> : 'set')], ['Last action', (a) => ago(a.lastActionAt)], ['Added', (a) => when(a.createdAt)],
          ['', (a) => <span className="inline-flex flex-wrap justify-end gap-3">
            <button onClick={() => setEdit({ a, form: { name: a.name, username: a.username ?? '', email: a.email, mobile: a.mobile ?? '', role: a.role ?? 'Super admin', newPassword: '', mustChange: true } })}
                    data-testid={`edit-${a.id}`} className="text-[length:calc(12px*var(--fz))] hover:underline font-medium" style={{ color: 'var(--text)' }}>Edit</button>
            {!a.isOwner && iAmOwner && <button onClick={() => setOwnerTo(a)} className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>Make owner</button>}
            {!a.isOwner && a.twoFactor && <button onClick={() => setReset(a)} className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: 'var(--text2)' }}>Reset authenticator</button>}
            {!a.isOwner && <>
            <button onClick={() => setConfirm(a)} className="text-[length:calc(12px*var(--fz))] hover:underline" style={{ color: a.active ? 'var(--danger)' : 'var(--success)' }}>{a.active ? 'Deactivate' : 'Activate'}</button></>}</span>, { align: 'right' }],
        ]} />
      </Panel>
      {form && <AdminForm form={form} setForm={setForm} onCreate={create} />}
      {edit && <AdminEdit edit={edit} setEdit={setEdit} onSaved={() => { setEdit(null); reload() }} />}
      {ownerTo && (
        <Drawer open onClose={() => setOwnerTo(null)} title={`Make ${ownerTo.name} the owner?`}
                actions={<button onClick={() => doOwner(ownerTo)} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>Make owner</button>}>
          <Note tone="warn" title="What happens">There is one owner. {ownerTo.name} becomes it and you become a normal administrator. Only the owner can edit the owner, hand the role on, and reset other administrators' authenticators. The owner's account cannot be switched off or given an end date.</Note>
        </Drawer>
      )}
      {reset && (
        <Drawer open onClose={() => setReset(null)} title={`Reset ${reset.name}'s authenticator?`}
                actions={<button onClick={() => doReset(reset)} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium" style={{ background: 'var(--danger)', color: '#fff' }}>Reset</button>}>
          <Note tone="warn" title="What happens">Their current authenticator codes and recovery codes stop working. At their next sign-in they scan a new QR code. Use this when they lost or replaced their phone. Only the owner can do this.</Note>
        </Drawer>
      )}
      {expiry && <ExpiryEditor admin={expiry} onClose={() => setExpiry(null)} onSaved={() => { setExpiry(null); reload() }} />}
      {confirm && (
        <Drawer open onClose={() => setConfirm(null)} title={`${confirm.active ? 'Deactivate' : 'Activate'} ${confirm.name}?`}
                actions={<button onClick={() => toggle(confirm, confirm.active ? 'Deactivated from Settings' : null)} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium" style={{ background: confirm.active ? 'var(--danger)' : 'var(--success)', color: '#fff' }}>{confirm.active ? 'Deactivate' : 'Activate'}</button>}>
          <Note tone={confirm.active ? 'warn' : 'ok'} title="What happens">{confirm.active ? 'They can no longer sign in to Ayn. Their past actions stay in the audit log. You can activate them again later. The last active administrator cannot be deactivated.' : 'They can sign in to Ayn again with their password and code.'}</Note>
        </Drawer>
      )}
    </div>
  )
}

const fmtDay = (iso) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}.${y}` }
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ROLES = [['Super admin', 'Everything, including administrators and settings'], ['Operations', 'Clients, sessions, devices, support'], ['Finance', 'Subscriptions, revenue and payments'], ['Support', 'Read-only, plus support tickets'], ['Auditor', 'Read-only, everything']]
const ENDS = [['No end date', ''], ['1 week', 7], ['1 month', 30], ['3 months', 90], ['6 months', 182], ['1 year', 365]]

function EndDatePicker({ value, onChange }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {ENDS.map(([label, n]) => {
          const v = n === '' ? '' : plusDays(n)
          const on = (value || '') === v
          return <button key={label} type="button" onClick={() => onChange(v)} className="h-8 px-3 rounded-lg border text-[length:calc(12px*var(--fz))]"
                         style={on ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' } : { borderColor: 'var(--border)', color: 'var(--text2)' }}>{label}</button>
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input type="date" value={value || ''} min={plusDays(0)} onChange={(e) => onChange(e.target.value)}
               className="h-9 px-3 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }} />
        <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{value ? `Access ends at the end of ${fmtDay(value)}` : 'Access does not end'}</span>
      </div>
    </div>
  )
}

/** Edit an administrator: details and an optional new password, then a confirmation listing exactly what changes. */
function AdminEdit({ edit, setEdit, onSaved }) {
  const toast = useToast()
  const { a, form, confirm } = edit
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setEdit({ ...edit, form: { ...form, [k]: e.target.value } })
  const cls = 'w-full h-10 px-3 rounded-lg border bg-transparent outline-none focus:ring-2'
  const st = (bad) => ({ borderColor: bad ? 'var(--danger)' : 'var(--border)', color: 'var(--text)' })
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)
  const pw = form.newPassword
  const pwOk = !pw || (pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw))
  const changes = [
    ['Name', a.name, form.name.trim()], ['Username', a.username ?? '', form.username.trim()], ['Email', a.email, form.email.trim().toLowerCase()],
    ['Mobile', a.mobile ?? '', form.mobile.trim()], ['Role', a.role ?? 'Super admin', form.role],
  ].filter(([, before, after]) => (before ?? '') !== (after ?? ''))
  if (pw) changes.push(['Password', '••••••', form.mustChange ? 'new (must change at next sign-in)' : 'new'])
  const ready = form.name.trim() && form.username.trim().length >= 3 && emailOk && pwOk && changes.length > 0
  const save = async () => {
    setSaving(true); setError('')
    try {
      await observability.editAdmin(a.id, { name: form.name, username: form.username, email: form.email, mobile: form.mobile, role: form.role,
        newPassword: pw || undefined, mustChangePassword: pw ? form.mustChange : undefined })
      toast.success('Administrator updated', changes.map(([k]) => k).join(', '))
      onSaved()
    } catch (e) { setError(e.message); setEdit({ ...edit, confirm: false }) } finally { setSaving(false) }
  }
  return (
    <Drawer open size={65} onClose={() => setEdit(null)} title={`Edit ${a.name}`} subtitle={a.isOwner ? 'Owner account' : 'Ayn administrator'}
            actions={confirm
              ? <><button onClick={() => setEdit({ ...edit, confirm: false })} className="h-9 px-4 rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Back</button>
                  <button disabled={saving} onClick={save} data-testid="admin-edit-confirm" className="h-9 px-4 rounded-lg font-medium disabled:opacity-40" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>{saving ? 'Saving…' : 'Confirm and update'}</button></>
              : <button disabled={!ready} onClick={() => setEdit({ ...edit, confirm: true })} data-testid="admin-edit-review" className="h-9 px-4 rounded-lg font-medium disabled:opacity-40" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>Review changes</button>}>
      {confirm ? (
        <div className="space-y-3 max-w-2xl" data-testid="admin-edit-summary">
          <Note tone="warn" title={`Update ${a.name}?`}>These {changes.length} change{changes.length === 1 ? '' : 's'} are saved and recorded in the audit log.</Note>
          <table className="w-full text-[length:calc(13px*var(--fz))]">
            <thead><tr style={{ color: 'var(--text3)' }}><th className="text-start py-1">Field</th><th className="text-start">Now</th><th className="text-start">Becomes</th></tr></thead>
            <tbody>{changes.map(([k, before, after]) => (
              <tr key={k} className="border-t" style={{ borderColor: 'var(--border)' }}>
                <td className="py-1.5 font-medium" style={{ color: 'var(--text)' }}>{k}</td>
                <td style={{ color: 'var(--text3)' }}>{before || '—'}</td><td style={{ color: 'var(--text)' }}>{after || '—'}</td>
              </tr>))}</tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4 max-w-3xl">
          {error && <Note tone="bad" title="Not saved">{error}</Note>}
          <Section title="Details">
            <div className="grid gap-3 md:grid-cols-2">
              <F label="Full name *"><input value={form.name} onChange={set('name')} className={cls} style={st(!form.name.trim())} data-testid="edit-name" /></F>
              <F label="Username *"><input value={form.username} onChange={(e) => setEdit({ ...edit, form: { ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') } })} className={cls} style={st(form.username.trim().length < 3)} /></F>
              <F label="Email *"><input type="email" value={form.email} onChange={set('email')} className={cls} style={st(!emailOk)} /></F>
              <F label="Mobile"><input value={form.mobile} onChange={set('mobile')} className={cls} style={st()} inputMode="tel" placeholder="05x xxx xxxx" /></F>
            </div>
          </Section>
          {!a.isOwner && (
            <Section title="Role">
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLES.map(([r, what]) => (
                  <button key={r} type="button" onClick={() => setEdit({ ...edit, form: { ...form, role: r } })} className="text-start rounded-xl border p-3"
                          style={form.role === r ? { borderColor: 'var(--primary)', background: 'var(--bg3)' } : { borderColor: 'var(--border)' }}>
                    <span className="block font-semibold" style={{ color: 'var(--text)' }}>{r}</span>
                    <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{what}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}
          <Section title="New password (optional)">
            <div className="grid gap-3 md:grid-cols-2">
              <F label="New password"><input type="password" autoComplete="new-password" value={pw} onChange={set('newPassword')} className={cls} style={st(!pwOk)} data-testid="edit-password" placeholder="Leave empty to keep the current one" /></F>
              <div className="text-[length:calc(11.5px*var(--fz))] self-end pb-2" style={{ color: pwOk ? 'var(--text3)' : 'var(--danger)' }}>
                At least 10 characters with letters and numbers. Stored only as a one-way hash; nobody can read it back.
              </div>
            </div>
            {pw && (
              <label className="mt-2 flex items-center gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                <input type="checkbox" checked={form.mustChange} onChange={(e) => setEdit({ ...edit, form: { ...form, mustChange: e.target.checked } })} />
                They must change it at their next sign-in (ignored when you change your own)
              </label>
            )}
          </Section>
        </div>
      )}
    </Drawer>
  )
}

function AdminForm({ form, setForm, onCreate }) {
  const [emailState, setEmailState] = useState(null)
  const [saving, setSaving] = useState(false)
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)
  useEffect(() => {
    setEmailState(null)
    if (!emailOk) return
    const t = setTimeout(() => observability.emailInUse(form.email).then(setEmailState).catch(() => {}), 400)
    return () => clearTimeout(t)
  }, [form.email, emailOk])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const ready = form.name.trim() && form.username.trim() && emailOk && !emailState?.inUse
  const cls = 'w-full h-10 px-3 rounded-lg border bg-transparent outline-none focus:ring-2'
  const st = (bad) => ({ borderColor: bad ? 'var(--danger)' : 'var(--border)', color: 'var(--text)' })
  return (
    <Drawer open size={65} onClose={() => setForm(null)} title="Add administrator" subtitle="They get a temporary password (changed at first sign-in), then set up their authenticator app"
            actions={<button disabled={!ready || saving} onClick={async () => { setSaving(true); await onCreate(); setSaving(false) }} className="h-9 px-4 rounded-lg font-medium disabled:opacity-40" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>{saving ? 'Creating…' : 'Create administrator'}</button>}>
      <div className="space-y-4 max-w-3xl">
        <Section title="Who">
          <div className="grid gap-3 md:grid-cols-2">
            <F label="Full name *"><input autoFocus value={form.name} onChange={set('name')} className={cls} style={st()} placeholder="e.g. Sara Al Qahtani" /></F>
            <F label="Username *"><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') })} className={cls} style={st()} placeholder="sara" /></F>
            <F label="Email *">
              <input type="email" value={form.email} onChange={set('email')} className={cls} style={st(emailState?.inUse)} placeholder="sara@company.sa" />
              <p className="mt-1 text-[length:calc(11.5px*var(--fz))]" style={{ color: emailState?.inUse ? 'var(--danger)' : 'var(--text3)' }}>
                {emailState?.inUse ? `Already used by ${emailState.where}. Every email must be unique across Ayn and all clients.` : emailState ? '✓ Free to use' : 'Used once across the whole platform'}
              </p>
            </F>
            <F label="Mobile"><input value={form.mobile} onChange={set('mobile')} className={cls} style={st()} placeholder="05x xxx xxxx" inputMode="tel" /></F>
          </div>
        </Section>
        <Section title="Role">
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map(([r, what]) => (
              <button key={r} type="button" onClick={() => setForm({ ...form, role: r })} className="text-start rounded-xl border p-3"
                      style={form.role === r ? { borderColor: 'var(--primary)', background: 'var(--bg3)' } : { borderColor: 'var(--border)' }}>
                <span className="block font-semibold" style={{ color: 'var(--text)' }}>{r}</span>
                <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{what}</span>
              </button>
            ))}
          </div>
        </Section>
        <Section title="Access ends">
          <EndDatePicker value={form.expiresOn} onChange={(v) => setForm({ ...form, expiresOn: v })} />
        </Section>
      </div>
    </Drawer>
  )
}

function ExpiryEditor({ admin, onClose, onSaved }) {
  const toast = useToast()
  const [v, setV] = useState(admin.expiresOn ?? '')
  const save = async () => {
    try { await observability.setAdminExpiry(admin.id, v || null); toast.success(v ? `Access ends ${fmtDay(v)}` : 'End date removed'); onSaved() }
    catch (e) { toast.error('Could not save', e.message) }
  }
  return (
    <Drawer open size={65} onClose={onClose} title={`End date for ${admin.name}`} subtitle="After this day they can no longer sign in"
            actions={<button onClick={save} className="h-9 px-4 rounded-lg font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>Save</button>}>
      <div className="ayn-card p-4 max-w-2xl"><EndDatePicker value={v} onChange={setV} /></div>
    </Drawer>
  )
}

/** Trends on their own page (Analytics → Trends). */
export function TrendsPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={TrendingUp} title="Trends" description="Orders, takings, sign-ins, voids, failed requests and errors — today against yesterday and last week, then 30 days." />
      <TrendCards />
    </div>
  )
}


/** Client audit → Failures by client: choose a client, see everything that failed there in depth. */
export function FailuresByClient() {
  const trends = useData(() => observability.trends(null, 7), [])
  const [pick, setPick] = useState(null)
  const rows = trends.data?.perClient ?? []
  useEffect(() => { if (!pick && rows.length) setPick([...rows].sort((a, b) => b.failuresToday - a.failuresToday)[0].id) }, [rows, pick])
  return (
    <div className="space-y-4">
      <PageHeader icon={XCircle} title="Failures by client" description="Which API failed, which query ran, how long it took, why, how often, on which pages — per client." />
      <div className="ayn-card p-2 flex flex-wrap gap-1.5">
        {rows.map((c) => (
          <button key={c.id} onClick={() => setPick(c.id)} className="h-8 px-3 rounded-lg text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-2 border"
                  style={pick === c.id ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' } : { borderColor: 'var(--border)', color: 'var(--text2)' }}>
            {c.name}{c.failuresToday ? <Pill tone="bad">{c.failuresToday} today</Pill> : null}{c.voidsToday ? <Pill tone="warn">{c.voidsToday} voids</Pill> : null}
          </button>
        ))}
        {rows.length === 0 && <p className="px-2 py-1.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{trends.busy ? 'Reading clients…' : 'No clients.'}</p>}
      </div>
      {pick && <ClientFailures clientId={pick} />}
    </div>
  )
}

/*══════════════════════════ Client → Transactions ══*/

const saudiDay = (iso) => new Date(new Date(iso).getTime() + 3 * 3600000).toISOString().slice(0, 10)
export function ClientTransactions({ rows: all = [], busy, onRefresh, day, onClearDay }) {
  const rows = day ? all.filter((t) => t.at && saudiDay(t.at) === day) : all
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(25)
  const list = rows.filter((t) => (!status || t.status === status)
    && (!q || `${t.invoiceNo} ${t.cashier} ${t.method} ${t.branchName} ${t.customer}`.toLowerCase().includes(q.toLowerCase())))
  const net = rows.reduce((n, t) => n + (t.signedTotalH ?? 0), 0)
  const vat = rows.filter((t) => t.status === 'completed').reduce((n, t) => n + t.vatH, 0)
  const count = (s) => rows.filter((t) => t.status === s).length
  return (
    <div className="space-y-4">
      {day && <Note tone="info" title={`Showing ${day.split('-').reverse().join('.')} only`}><button onClick={onClearDay} className="underline">Show every day</button></Note>}
      <div className="ayn-grid">
        <StatCard icon={Receipt} label="Transactions" value={num(rows.length)} sub="latest 240" onClick={() => setStatus('')} />
        <StatCard icon={Wallet} label="Taken (net of refunds)" value={sar(net)} sub="the client's money, not Ayn revenue" />
        <StatCard icon={FileCheck2} label="VAT" value={sar(vat)} sub="on completed sales" />
        <StatCard icon={Ban} label="Voids" value={num(count('void'))} tone={count('void') ? 'warn' : 'ok'} onClick={() => setStatus('void')} />
        <StatCard icon={RefreshCw} label="Refunds" value={num(count('refunded'))} tone={count('refunded') ? 'warn' : 'ok'} onClick={() => setStatus('refunded')} />
      </div>
      <Toolbar filters={<Segmented value={status} onChange={setStatus} options={[['', 'All'], ['completed', 'Completed'], ['void', 'Voided'], ['refunded', 'Refunded']]} />}
               search={q} onSearch={setQ} placeholder="Find an invoice, cashier, method or branch" active={!!status} onClear={() => { setStatus(''); setQ('') }}
               right={<Refresh busy={busy} onClick={onRefresh} />} />
      <Panel pad={false} title="Transactions" subtitle="Newest first · click a row for its details">
        <Table rows={list.slice(0, shown)} empty="No transactions match."
          expand={(t) => (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="ayn-card p-3"><Section title="Sale"><p className="text-[length:calc(12.5px*var(--fz))]">Invoice <b>{t.invoiceNo}</b> · {t.items} item(s) · {t.customer}<br /><Stamp at={t.at} /></p></Section></div>
              <div className="ayn-card p-3"><Section title="Money"><p className="text-[length:calc(12.5px*var(--fz))]">Net {sar(t.netH)} · VAT {sar(t.vatH)}<br />Total <b>{sar(t.totalH)}</b> · paid by {t.method}</p></Section></div>
              <div className="ayn-card p-3"><Section title="Where"><p className="text-[length:calc(12.5px*var(--fz))]">{t.branchName ?? '—'} · cashier {t.cashier ?? '—'}{t.source ? ` · ${t.source.deviceName ?? t.source.channel}${t.source.ip ? ` · ${t.source.ip}` : ''}` : ''}</p></Section></div>
            </div>
          )}
          columns={[
            ['Invoice', (t) => <span className="font-mono">{t.invoiceNo}</span>],
            ['When', (t) => <Stamp at={t.at} />],
            ['Cashier', (t) => t.cashier ?? '—'],
            ['Branch', (t) => t.branchName ?? '—'],
            /* Where it was taken: the app (which phone or till, which version) or the web. */
            ['Taken on', (t) => t.source ? <span className="flex flex-col"><span>{t.source.channel === 'app' ? `App · ${t.source.model ?? t.source.deviceName ?? 'device'}` : `Web · ${t.source.browser ?? ''}`}</span><span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{[t.source.appVersion && `app ${t.source.appVersion}`, t.source.webVersion && `web ${t.source.webVersion}`, t.source.offlineAt && 'taken offline'].filter(Boolean).join(' · ')}</span></span> : '—'],
            ['Paid by', (t) => t.method],
            ['Items', (t) => num(t.items), { align: 'right' }],
            ['Total', (t) => <b>{sar(t.totalH)}</b>, { align: 'right' }],
            ['Status', (t) => <Pill tone={t.status === 'completed' ? 'ok' : t.status === 'void' ? 'warn' : 'info'}>{t.status}</Pill>],
          ]} />
        {shown < list.length && (
          <div className="px-4 py-2.5 border-t border-dotted flex justify-between text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border2)', color: 'var(--text3)' }}>
            <span>Showing {shown} of {list.length}</span>
            <button onClick={() => setShown(shown + 25)} className="h-7 px-2.5 rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Show 25 more</button>
          </div>
        )}
      </Panel>
    </div>
  )
}
