import { useCallback, useEffect, useRef, useState } from 'react'
import { ClientBadge } from './components/ClientLogo'
import { useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import {
  Wallet, History as HistoryIcon, AlertTriangle, Bug, Building2, CalendarDays, CheckCircle2, Clock, CornerDownLeft, CreditCard, Database, FileText, HeartPulse, Info, LayoutGrid, LifeBuoy, Loader2, LogIn, Plus, Search, ShoppingBag, Stethoscope, UserPlus, Users2, X, Zap,
} from 'lucide-react'
import { observability } from './services'
import { api, hasToken, setToken } from '../lib/api'
import { USE_MOCKS } from '../lib/env'
import { sar } from './lib'
import { crumbFor, findPages, menuLeaves, rank } from './menu'
import { Drawer, Gauge, Note, Panel, Pill, Section, StatCard, Table, ago, num, stamp, Stamp } from './ayn'

/*────────────────────────── stay signed in: renew the token every 10 minutes ──*/

export function useStaySignedIn() {
  useEffect(() => {
    if (USE_MOCKS) return
    const renew = () => { if (hasToken()) api.renew().then((r) => r?.accessToken && setToken(r.accessToken)).catch(() => {}) }
    const t = setInterval(renew, 10 * 60 * 1000)
    /* Coming back to the tab after a while: renew straight away. */
    const back = () => { if (document.visibilityState === 'visible') renew() }
    document.addEventListener('visibilitychange', back)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back) }
  }, [])
}

/*────────────────────────── the quick-look circle (bottom right, drag up/down) ──*/

export function PulseOrb() {
  const navigate = useNavigate()
  const [y, setY] = useState(() => { try { return Number(localStorage.getItem('ayn.orb.y')) || 96 } catch { return 96 } })
  const [hover, setHover] = useState(false)
  const [open, setOpen] = useState(false)
  const [d, setD] = useState(null)
  const [busy, setBusy] = useState(false)
  const drag = useRef(null)
  const load = useCallback(() => {
    setBusy(true)
    return observability.pulse().then(setD).catch(() => {}).finally(() => setBusy(false))
  }, [])
  useEffect(() => { load() }, [load])

  /* Dragging moves it up and down the right edge; a click without movement opens the details. */
  const down = (e) => { drag.current = { start: e.clientY, y, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (e) => {
    if (!drag.current) return
    const dy = drag.current.start - e.clientY
    if (Math.abs(dy) > 4) drag.current.moved = true
    setY(Math.max(16, Math.min(window.innerHeight - 70, drag.current.y + dy)))
  }
  const up = () => {
    if (!drag.current) return
    const moved = drag.current.moved
    drag.current = null
    try { localStorage.setItem('ayn.orb.y', String(y)) } catch { /* private mode */ }
    if (!moved) { setHover(false); setOpen(true); load() }
  }
  const critical = d?.critical?.length ?? 0

  return (
    <>
      <button className="ayn-orb" style={{ bottom: y }} aria-label="Quick look" title=""
              onPointerDown={down} onPointerMove={move} onPointerUp={up}
              onMouseEnter={() => { setHover(true); load() }} onMouseLeave={() => setHover(false)}>
        {busy && hover ? <Loader2 className="w-5 h-5 animate-spin" /> : <Info className="w-5 h-5" />}
        <span className="ayn-orb-dot" style={{ background: critical ? 'var(--danger)' : 'var(--success)' }} />
      </button>

      {hover && !open && (
        <div className="ayn-orb-card ayn-card p-4 space-y-2.5" style={{ bottom: Math.max(16, y - 40), boxShadow: 'var(--shadow-md)' }}>
          <div className="flex items-center gap-2">
            <p className="text-[length:calc(13px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>Right now</p>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin ms-auto" style={{ color: 'var(--text3)' }} /> : <span className="ms-auto text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{d ? `read ${ago(d.at)}` : ''}</span>}
          </div>
          {!d ? <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Reading…</p> : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {[['Orders today', num(d.ordersToday), sar(d.salesTodayH)], ['People signed in', num(d.usersSignedInToday), `${d.failedSignInsToday} failed`],
                  ['Open sessions', num(d.openSessions), 'days open now'], ['Server', `${Math.round(d.load.cpuPct)}% CPU`, `${Math.round(d.load.memoryPct)}% memory`]].map(([k, v, sub]) => (
                  <div key={k} className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{k}</p>
                    <p className="text-[length:calc(16px*var(--fz))] font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{v}</p>
                    <p className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{sub}</p>
                  </div>
                ))}
              </div>
              {critical ? (
                <div className="rounded-xl p-2.5 text-[length:calc(12px*var(--fz))] space-y-1" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                  {d.critical.slice(0, 3).map((c) => <p key={c.text} className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{c.text}</p>)}
                </div>
              ) : <p className="text-[length:calc(12px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--success)' }}><CheckCircle2 className="w-3.5 h-3.5" /> No database or API failures</p>}
              <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Click for details · drag to move</p>
            </>
          )}
        </div>
      )}

      <Drawer open={open} onClose={() => setOpen(false)} size={65} title="Quick look" subtitle={d ? `Read ${stamp(d.at)}` : 'Reading…'}
              actions={<button onClick={load} className="h-8 px-2.5 rounded-lg border text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)' }}>{busy ? 'Reading…' : 'Refresh'}</button>}>
        {d && (
          <>
            <div className="ayn-grid">
              <StatCard icon={ShoppingBag} label="Orders today" onClick={() => { setOpen(false); navigate('/superadmin/orders/speed') }} value={num(d.ordersToday)} sub={sar(d.salesTodayH)} />
              <StatCard icon={Users2} label="People signed in today" onClick={() => { setOpen(false); navigate('/superadmin/platform/users') }} value={num(d.usersSignedInToday)} sub={`${d.failedSignInsToday} failed sign-ins`} tone={d.failedSignInsToday > 5 ? 'warn' : 'neutral'} />
              <StatCard icon={Clock} label="Open sessions" onClick={() => { setOpen(false); navigate('/superadmin/sessions') }} value={num(d.openSessions)} />
              <StatCard icon={AlertTriangle} label="Critical" onClick={() => { setOpen(false); navigate('/superadmin/checkup') }} value={num(critical)} tone={critical ? 'bad' : 'ok'} sub={critical ? 'needs a look' : 'all clear'} />
            </div>
            {critical > 0 && (
              <Panel title="Critical right now">
                <div className="space-y-2">{d.critical.map((c) => <button key={c.text} className="block w-full text-start" onClick={() => { setOpen(false); navigate('/superadmin/checkup') }}><Note tone="bad" title={c.text}>{c.detail}</Note></button>)}</div>
              </Panel>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <Panel title="Last order" right={<button onClick={() => { setOpen(false); navigate('/superadmin/orders/speed') }} className="text-[length:calc(12px*var(--fz))] hover:underline">Open →</button>}>
                {d.lastOrder ? (
                  <div className="text-[length:calc(12.5px*var(--fz))] space-y-1">
                    <p className="text-[length:calc(20px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{sar(d.lastOrder.totalH)}</p>
                    <p>Invoice {d.lastOrder.invoiceNo} at <b>{d.lastOrder.client}</b> by {d.lastOrder.cashier ?? '—'}</p>
                    <Stamp at={d.lastOrder.at} />
                  </div>
                ) : <p style={{ color: 'var(--text3)' }}>No orders yet.</p>}
              </Panel>
              <Panel title="Last sign-in" right={<button onClick={() => { setOpen(false); navigate('/superadmin/platform/users') }} className="text-[length:calc(12px*var(--fz))] hover:underline">Open →</button>}>
                {d.lastLogin ? (
                  <div className="text-[length:calc(12.5px*var(--fz))] space-y-1">
                    <p className="text-[length:calc(20px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{d.lastLogin.user}</p>
                    <p>at <b>{d.lastLogin.client}</b>{d.lastLogin.ip ? ` from ${d.lastLogin.ip}` : ''}</p>
                    <Stamp at={d.lastLogin.at} />
                  </div>
                ) : <p style={{ color: 'var(--text3)' }}>Nobody has signed in today.</p>}
              </Panel>
            </div>
            <Panel title="Clients today" subtitle="Active = took an order or someone signed in today · click a client to open it" pad={false}>
              <Table rows={d.clients} onRow={(c) => { setOpen(false); navigate(`/superadmin/clients/${c.id}`) }} columns={[
                ['Client', (c) => <ClientBadge id={c.id} name={c.name} size={28} nameClass="font-medium" />],
                ['Status', (c) => <Pill tone={c.active ? 'ok' : 'neutral'}>{c.active ? 'Active' : 'Quiet'}</Pill>],
                ['Orders', (c) => num(c.ordersToday), { align: 'right' }], ['Takings', (c) => sar(c.salesTodayH), { align: 'right' }],
                ['Signed in', (c) => num(c.signedInToday), { align: 'right' }], ['Open sessions', (c) => num(c.openSessions), { align: 'right' }],
                ['Server errors (1 h)', (c) => (c.serverErrorsLastHour ? <Pill tone="bad">{c.serverErrorsLastHour}</Pill> : '0'), { align: 'right' }],
                ['Last order', (c) => ago(c.lastOrderAt)],
              ]} />
            </Panel>
          </>
        )}
      </Drawer>
    </>
  )
}

/*────────────────────────── search window: Ctrl+F, or hover the search box ──*/

const GROUP_ICON = { Clients: Building2, Orders: ShoppingBag, Users: Users2, Errors: Bug, Versions: Database, 'Health check': HeartPulse, Screens: FileText, Pages: LayoutGrid, Help: LifeBuoy, Actions: Zap }
/* Tabs: label, icon, which result groups they show. */
const CATS = [['All', Search, null], ['Clients', Building2, ['Clients']], ['Orders', ShoppingBag, ['Orders']], ['Users', Users2, ['Users']],
  ['Errors', Bug, ['Errors']], ['Database', Database, ['Versions', 'Health check']], ['Pages', LayoutGrid, ['Pages', 'Screens', 'Payments']], ['Help', LifeBuoy, ['Help']]]
const ACTIONS = [
  ['Add a client', '/superadmin/clients/new', Plus], ['Run a check-up', '/superadmin/checkup', Stethoscope], ['Record a payment', '/superadmin/revenue/payments', CreditCard],
  ['Add an administrator', '/superadmin/settings', UserPlus], ['Open today on the calendar', '/superadmin/calendar', CalendarDays], ['See open errors', '/superadmin/errors', Bug],
]
const HELP = [
  ['Why is a client red on the list?', '/superadmin/checkup', 'The check-up names the reason and the fix'], ['A client says the POS is slow', '/superadmin/audit/api', 'Look at API and SQL speed for that client'],
  ['Renew a subscription', '/superadmin/subscriptions/expiry', 'Clients ending soon, renew in one click'], ['ZATCA invoice rejected', '/superadmin/zatca', 'Per-client ZATCA status and errors'],
  ['A payment failed: why, and whose side?', '/superadmin/billing/invoices', 'Payments dashboard: reason, Customer / Bank / Our setup, and the quick fix'],
  ['Real card refused in test mode', '/superadmin/billing/settings', 'Test keys take only Moyasar test cards: use one, or switch to live keys'],
  ['STC Pay says invalid OTP', '/superadmin/billing/invoices', 'The customer typed a wrong or old code: try again with the newest SMS code'],
  ['Client paid but the plan did not start', '/superadmin/billing/log', 'Open the payment, press Check with Moyasar; late payments activate by themselves'],
  ['Someone cannot sign in', '/superadmin/platform/users', 'Failed sign-ins and who is locked'], ['Keyboard shortcuts', null, 'Ctrl+F search · / focus · ? list of shortcuts'],
]
const has = (q, ...t) => rank(q, [t], (x) => ({ title: x[0], d: x.slice(1).join(' ') })).length > 0

/** Search: a command palette. Big box, tabs with icons, quick actions and help; arrows, Enter, Tab between tabs. */
export function SearchWindow({ open, onClose }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [groups, setGroups] = useState([])
  const [busy, setBusy] = useState(false)
  const [cat, setCat] = useState('All')
  const [sel, setSel] = useState(0)
  const box = useRef(null)
  const listRef = useRef(null)
  useEffect(() => { if (open) { setTimeout(() => box.current?.focus(), 30) } else { setQ(''); setGroups([]); setCat('All'); setSel(0) } }, [open])
  useEffect(() => {
    if (q.trim().length < 2) { setGroups([]); return }
    setBusy(true)
    const t = setTimeout(() => observability.find(q.trim()).then((d) => { setGroups(d.groups ?? []); setSel(0) }).catch(() => setGroups([])).finally(() => setBusy(false)), 200)
    return () => clearTimeout(t)
  }, [q])
  const n = q.trim().toLowerCase()
  /* Local groups: pages, quick actions and help match as you type. */
  const local = n.length >= 1 ? [
    { group: 'Pages', items: findPages(n).slice(0, 8).map((l) => ({ title: l.label, to: l.to, subtitle: `${l.path.join(' › ')} · ${l.d}`, icon: l.icon })) },
    /* A number may be a subscription invoice / payment: open it on the payments dashboard. */
    { group: 'Payments', items: /^#?\d{1,9}$/.test(n) ? [{ title: `Subscription invoice ${n.replace('#', '')}`, to: `/superadmin/billing/invoices?open=${n.replace('#', '')}`, subtitle: 'Open its payment steps, reason and fix', icon: Wallet }] : [] },
    { group: 'Actions', items: ACTIONS.filter(([t]) => has(n, t)).map(([title, to]) => ({ title, to, subtitle: 'Quick action' })) },
    { group: 'Help', items: HELP.filter(([t, , d]) => has(n, t, d)).map(([title, to, subtitle]) => ({ title, to, subtitle })) },
  ].filter((g) => g.items.length) : []
  /* A typed number shows the subscription invoice first, then what the server found. */
  const all = [...local.filter((g) => g.group === 'Payments'), ...groups, ...local.filter((g) => g.group !== 'Payments')]
  const want = CATS.find(([c]) => c === cat)?.[2]
  const items = all.filter((g) => !want || want.includes(g.group) || (cat === 'Pages' && g.group === 'Actions')).flatMap((g) => g.items.map((r) => ({ ...r, group: g.group })))
  const count = (c) => { const w = CATS.find(([x]) => x === c)?.[2]; return all.filter((g) => !w || w.includes(g.group)).reduce((k, g) => k + g.items.length, 0) }
  const go = (to) => { if (!to) return; onClose(); navigate(to) }
  /* With nothing typed, the list is quick actions then help. */
  const idle = n.length === 0
  const recent = (() => { try { return JSON.parse(localStorage.getItem('ayn.recent') || '[]') } catch { return [] } })()
    .map((to) => menuLeaves().find((l) => l.to === to)).filter(Boolean).map((l) => ({ title: l.label, to: l.to, subtitle: (crumbFor(l.to) ?? []).slice(0, -1).join(' › '), icon: HistoryIcon, group: 'Recent' }))
  const idleItems = [...recent, ...ACTIONS.map(([title, to, icon]) => ({ title, to, icon, group: 'Quick actions' })), ...HELP.map(([title, to, subtitle]) => ({ title, to, subtitle, group: 'Help' }))]
  const list = idle ? (cat === 'Help' ? idleItems.filter((i) => i.group === 'Help') : cat === 'All' || cat === 'Pages' ? idleItems : []) : items
  useEffect(() => { listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }) }, [sel])
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(list.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' && list[sel]) go(list[sel].to)
    else if (e.key === 'Tab') { e.preventDefault(); const i = CATS.findIndex(([c]) => c === cat); setCat(CATS[(i + (e.shiftKey ? CATS.length - 1 : 1)) % CATS.length][0]); setSel(0) }
    else if (e.key === 'Escape') onClose()
  }
  const mark = (text) => {
    const i = n ? (text ?? '').toLowerCase().indexOf(n) : -1
    if (i < 0) return text
    return <>{text.slice(0, i)}<b style={{ color: 'var(--text)' }}>{text.slice(i, i + n.length)}</b>{text.slice(i + n.length)}</>
  }
  if (!open) return null
  let lastGroup = null
  const label = (g) => (g === 'Versions' ? 'Database' : g === 'Health check' ? 'Health' : g === 'Actions' ? 'Quick actions' : g)
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-start justify-center p-3 sm:pt-[10vh]" onMouseDown={onClose}
         style={{ background: 'color-mix(in srgb, var(--bg) 55%, rgba(0,0,0,.35))', backdropFilter: 'blur(4px)', fontSize: 'calc(12.5px * var(--fz))' }}>
      <div onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-[720px] rounded-2xl border overflow-hidden flex flex-col max-h-[86dvh]"
           style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: '0 30px 80px -20px rgba(0,0,0,.35)' }} role="dialog" aria-label="Search">
        <div className="flex items-center gap-3 px-5 h-16 border-b" style={{ borderColor: 'var(--border)' }}>
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--text3)' }} />
          <input ref={box} value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }} onKeyDown={key}
                 placeholder="Search pages, clients, invoice no., people, errors… (payments, zatca, مدفوعات)"
                 className="w-full bg-transparent outline-none" style={{ color: 'var(--text)', fontSize: 'calc(15px * var(--fz))' }} />
          {busy && <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--text3)' }} />}
          {q ? <button onClick={() => { setQ(''); box.current?.focus() }} aria-label="Clear"><X className="w-4 h-4" style={{ color: 'var(--text3)' }} /></button>
             : <kbd className="px-1.5 py-0.5 rounded-md border font-mono text-[length:calc(11px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text3)' }}>Esc</kbd>}
        </div>
        <div className="flex gap-1 px-3 py-2 border-b overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
          {CATS.map(([c, Icon]) => {
            const k = idle ? null : count(c)
            const on = cat === c
            return (
              <button key={c} onClick={() => { setCat(c); setSel(0); box.current?.focus() }}
                      className="shrink-0 h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-medium"
                      style={on ? { background: 'var(--bg3)', color: 'var(--text)' } : { color: 'var(--text3)' }}>
                <Icon className="w-3.5 h-3.5" />{c}{k ? <span className="tabular-nums text-[length:calc(10.5px*var(--fz))] rounded-full px-1.5" style={{ background: 'var(--card)', color: 'var(--text2)' }}>{k}</span> : null}
              </button>
            )
          })}
        </div>
        <div ref={listRef} className="flex-1 overflow-y-auto py-1" role="listbox">
          {list.length === 0 && !busy && (
            <p className="px-5 py-10 text-center" style={{ color: 'var(--text3)' }}>{idle ? 'Type to search.' : `Nothing${cat === 'All' ? '' : ` in ${cat}`} for “${q}”.`}</p>
          )}
          {list.map((r, i) => {
            const Icon = r.icon ?? GROUP_ICON[r.group] ?? (r.group === 'Quick actions' ? Zap : Search)
            const header = r.group !== lastGroup
            lastGroup = r.group
            return (
              <div key={`${r.group}-${i}`}>
                {header && <p className="px-5 pt-3 pb-1 text-[length:calc(10.5px*var(--fz))] font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>{label(r.group)}</p>}
                <button data-i={i} onMouseEnter={() => setSel(i)} onClick={() => go(r.to)} role="option" aria-selected={sel === i}
                        className="w-full text-start px-3 mx-0 py-2 flex items-center gap-3 rounded-lg" style={{ background: sel === i ? 'var(--bg3)' : 'transparent', width: 'calc(100% - 16px)', marginInline: 8 }}>
                  <span className="w-8 h-8 rounded-lg grid place-items-center shrink-0 border" style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--text2)' }}><Icon className="w-4 h-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate" style={{ color: 'var(--text)' }}>{mark(r.title)}</span>
                    {r.subtitle && <span className="block text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{r.subtitle}</span>}
                  </span>
                  {sel === i && r.to && <CornerDownLeft className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="hidden sm:flex items-center gap-4 px-5 h-10 border-t text-[length:calc(11px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text3)', background: 'var(--bg2)' }}>
          <span><kbd className="font-mono">↑↓</kbd> move</span><span><kbd className="font-mono">Enter</kbd> open</span><span><kbd className="font-mono">Tab</kbd> next category</span>
          <span className="ms-auto"><kbd className="font-mono">Ctrl+F</kbd> from anywhere</span>
        </div>
      </div>
    </div>, document.body)
}
