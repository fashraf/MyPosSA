import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { sar, usePanel } from '../lib'
import { Drawer, Note, Segmented } from '../ayn'

const tip = (date, d, mode) => [
  new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }),
  ...(mode === 'sales'
    ? [`Sales: ${sar(d.salesH)}`, `Orders: ${d.orders}`, `Average order: ${d.orders ? sar(Math.round(d.salesH / d.orders)) : '—'}`, `Voids: ${d.voids}`, `Sign-ins: ${d.logins}`]
    : [`Errors: ${d.errors}`, `Failed sign-ins: ${d.failedLogins}`, `Failed API calls: ${d.apiFailures}`, `Orders: ${d.orders} · ${sar(d.salesH)}`]),
  'Click to open this day',
].join('\n')
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const todayKey = () => { const d = new Date(Date.now() + (3 * 60 + new Date().getTimezoneOffset()) * 60000); return d.toISOString().slice(0, 10) }
const dmy = (iso) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}` }

/**
 * A month of days. mode "sales": orders and takings per day (one client or all). mode "issues": errors, failed sign-ins
 * and failed API calls per day. Each day is clickable.
 */
export function MonthCalendar({ clientId, mode = 'sales', onDay }) {
  const [cursor, setCursor] = useState(() => new Date())
  const month = monthKey(cursor)
  const r = usePanel(() => observability.calendar(month, clientId), [month, clientId])
  const days = r.data?.days ?? []
  const byDate = useMemo(() => Object.fromEntries(days.map((d) => [d.date, d])), [days])
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  const val = (d) => (mode === 'sales' ? d?.salesH ?? 0 : (d?.errors ?? 0) + (d?.failedLogins ?? 0) + (d?.apiFailures ?? 0))
  const max = Math.max(1, ...days.map(val))
  const tone = mode === 'sales' ? 'var(--success)' : 'var(--danger)'
  const total = days.reduce((n, d) => n + val(d), 0)
  const shift = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1))
  const today = todayKey()
  return (
    <div className="ayn-card p-3 sm:p-4">
      <div className="flex items-center gap-2 mb-3">
        <button onClick={() => shift(-1)} className="w-8 h-8 rounded-lg border grid place-items-center" style={{ borderColor: 'var(--border)' }} aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
        <p className="font-semibold min-w-[130px] text-center" style={{ color: 'var(--text)' }}>{cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
        <button onClick={() => shift(1)} className="w-8 h-8 rounded-lg border grid place-items-center" style={{ borderColor: 'var(--border)' }} aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
        <button onClick={() => setCursor(new Date())} className="h-8 px-2.5 rounded-lg border text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text2)' }}>This month</button>
        <span className="flex-1" />
        <span className="text-[length:calc(12px*var(--fz))] tabular-nums" style={{ color: 'var(--text3)' }}>
          {mode === 'sales' ? `${sar(total)} · ${days.reduce((n, d) => n + d.orders, 0).toLocaleString('en')} orders` : `${total.toLocaleString('en')} issues this month`}
        </span>
      </div>
      {r.error && <Note tone="bad" title="Could not read the calendar">{r.error.message}</Note>}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {DOW.map((d) => <p key={d} className="text-center text-[length:calc(10.5px*var(--fz))] uppercase tracking-wider py-1" style={{ color: 'var(--text3)' }}>{d}</p>)}
        {cells.map((date, i) => {
          if (!date) return <span key={`e${i}`} />
          const d = byDate[date]
          const v = val(d)
          const future = date > today
          const issues = d ? [['E', d.errors], ['S', d.failedLogins], ['A', d.apiFailures]].filter(([, n]) => n) : []
          return (
            <button key={date} disabled={future || !d} onClick={() => onDay?.(date, d)} title={d && !future ? tip(date, d, mode) : undefined}
                    className="relative rounded-lg border p-1.5 sm:p-2 text-start min-h-[58px] sm:min-h-[76px] disabled:opacity-40 hover:shadow-sm transition-shadow"
                    style={{ borderColor: date === today ? 'var(--primary)' : 'var(--border)', background: v ? `color-mix(in srgb, ${tone} ${Math.round(6 + 26 * v / max)}%, var(--card))` : 'var(--card)' }}>
              <span className="block text-[length:calc(11px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{Number(date.slice(8))}</span>
              {d && mode === 'sales' && d.orders > 0 && (
                <>
                  <span className="block text-[length:calc(10.5px*var(--fz))] font-semibold tabular-nums truncate" style={{ color: 'var(--text)' }}>{sar(d.salesH)}</span>
                  <span className="hidden sm:block text-[length:calc(10px*var(--fz))] tabular-nums" style={{ color: 'var(--text3)' }}>{d.orders} orders{d.voids ? ` · ${d.voids} void` : ''}</span>
                </>
              )}
              {d && mode === 'issues' && issues.length > 0 && (
                <span className="flex flex-wrap gap-0.5 mt-0.5">
                  {issues.map(([k, n]) => <span key={k} title={{ E: 'Errors', S: 'Failed sign-ins', A: 'Failed API calls' }[k]} className="rounded px-1 text-[length:calc(9.5px*var(--fz))] font-semibold tabular-nums" style={{ background: 'var(--card)', color: 'var(--danger)' }}>{k}{n}</span>)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {mode === 'issues' && <p className="mt-2 text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>E errors · S failed sign-ins · A failed API calls. Darker = more.</p>}
    </div>
  )
}

/** Ayn → Calendar: issues per day across all clients, or sales per day. */
export default function CalendarPage() {
  const [mode, setMode] = useState('issues')
  const [day, setDay] = useState(null)
  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarDays} title="Calendar" description="Every day of the month at a glance. Press a day to see what happened."
                  actions={<Segmented value={mode} onChange={setMode} options={[['issues', 'Issues'], ['sales', 'Sales']]} />} />
      <MonthCalendar mode={mode} onDay={(date, d) => setDay({ date, d })} />
      {day && (
        <Drawer open size={65} onClose={() => setDay(null)} title={dmy(day.date)} subtitle="All clients">
          <div className="grid gap-2 sm:grid-cols-2 max-w-3xl">
            {[['Orders', day.d.orders, `/superadmin/orders/speed`], ['Sales', sar(day.d.salesH), '/superadmin/revenue'], ['Voids', day.d.voids, '/superadmin/audit/failures'],
              ['Sign-ins', day.d.logins, '/superadmin/audit/logins'], ['Failed sign-ins', day.d.failedLogins, '/superadmin/audit/logins'],
              ['Failed API calls', day.d.apiFailures, '/superadmin/audit/failures'], ['Errors', day.d.errors, `/superadmin/errors?day=${day.date}`]].map(([label, v, to]) => (
              <Link key={label} to={to} className="ayn-card ayn-card-click p-3 flex items-center justify-between">
                <span style={{ color: 'var(--text2)' }}>{label}</span>
                <span className="text-[length:calc(18px*var(--fz))] font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{v}</span>
              </Link>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  )
}
