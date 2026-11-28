import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, Bug, Building2, CheckCircle2, Clock, Database, FileText, HeartPulse, Info, Loader2, LogIn, Search, ShoppingBag, Users2, X,
} from 'lucide-react'
import { observability } from './services'
import { api, hasToken, setToken } from '../lib/api'
import { USE_MOCKS } from '../lib/env'
import { sar } from './lib'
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
  useEffect(() => { load(); const t = setInterval(load, 120000); return () => clearInterval(t) }, [load])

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
            <p className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>Right now</p>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin ms-auto" style={{ color: 'var(--text3)' }} /> : <span className="ms-auto text-[11px]" style={{ color: 'var(--text3)' }}>{d ? `read ${ago(d.at)}` : ''}</span>}
          </div>
          {!d ? <p className="text-[12.5px]" style={{ color: 'var(--text3)' }}>Reading…</p> : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {[['Orders today', num(d.ordersToday), sar(d.salesTodayH)], ['People signed in', num(d.usersSignedInToday), `${d.failedSignInsToday} failed`],
                  ['Open sessions', num(d.openSessions), 'days open now'], ['Server', `${Math.round(d.load.cpuPct)}% CPU`, `${Math.round(d.load.memoryPct)}% memory`]].map(([k, v, sub]) => (
                  <div key={k} className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-[11px]" style={{ color: 'var(--text3)' }}>{k}</p>
                    <p className="text-[16px] font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{v}</p>
                    <p className="text-[11px]" style={{ color: 'var(--text3)' }}>{sub}</p>
                  </div>
                ))}
              </div>
              {critical ? (
                <div className="rounded-xl p-2.5 text-[12px] space-y-1" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                  {d.critical.slice(0, 3).map((c) => <p key={c.text} className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{c.text}</p>)}
                </div>
              ) : <p className="text-[12px] flex items-center gap-1.5" style={{ color: 'var(--success)' }}><CheckCircle2 className="w-3.5 h-3.5" /> No database or API failures</p>}
              <p className="text-[11.5px]" style={{ color: 'var(--text3)' }}>Click for details · drag to move</p>
            </>
          )}
        </div>
      )}

      <Drawer open={open} onClose={() => setOpen(false)} size={65} title="Quick look" subtitle={d ? `Read ${stamp(d.at)}` : 'Reading…'}
              actions={<button onClick={load} className="h-8 px-2.5 rounded-lg border text-[12px]" style={{ borderColor: 'var(--border)' }}>{busy ? 'Reading…' : 'Refresh'}</button>}>
        {d && (
          <>
            <div className="ayn-grid">
              <StatCard icon={ShoppingBag} label="Orders today" value={num(d.ordersToday)} sub={sar(d.salesTodayH)} />
              <StatCard icon={Users2} label="People signed in today" value={num(d.usersSignedInToday)} sub={`${d.failedSignInsToday} failed sign-ins`} tone={d.failedSignInsToday > 5 ? 'warn' : 'neutral'} />
              <StatCard icon={Clock} label="Open sessions" value={num(d.openSessions)} />
              <StatCard icon={AlertTriangle} label="Critical" value={num(critical)} tone={critical ? 'bad' : 'ok'} sub={critical ? 'needs a look' : 'all clear'} />
            </div>
            {critical > 0 && (
              <Panel title="Critical right now">
                <div className="space-y-2">{d.critical.map((c) => <Note key={c.text} tone="bad" title={c.text}>{c.detail}</Note>)}</div>
              </Panel>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <Panel title="Last order">
                {d.lastOrder ? (
                  <div className="text-[12.5px] space-y-1">
                    <p className="text-[20px] font-semibold" style={{ color: 'var(--text)' }}>{sar(d.lastOrder.totalH)}</p>
                    <p>Invoice {d.lastOrder.invoiceNo} at <b>{d.lastOrder.client}</b> by {d.lastOrder.cashier ?? '—'}</p>
                    <Stamp at={d.lastOrder.at} />
                  </div>
                ) : <p style={{ color: 'var(--text3)' }}>No orders yet.</p>}
              </Panel>
              <Panel title="Last sign-in">
                {d.lastLogin ? (
                  <div className="text-[12.5px] space-y-1">
                    <p className="text-[20px] font-semibold" style={{ color: 'var(--text)' }}>{d.lastLogin.user}</p>
                    <p>at <b>{d.lastLogin.client}</b>{d.lastLogin.ip ? ` from ${d.lastLogin.ip}` : ''}</p>
                    <Stamp at={d.lastLogin.at} />
                  </div>
                ) : <p style={{ color: 'var(--text3)' }}>Nobody has signed in today.</p>}
              </Panel>
            </div>
            <Panel title="Clients today" subtitle="Active = took an order or someone signed in today · click a client to open it" pad={false}>
              <Table rows={d.clients} onRow={(c) => { setOpen(false); navigate(`/superadmin/clients/${c.id}`) }} columns={[
                ['Client', (c) => <span className="font-medium" style={{ color: 'var(--text)' }}>{c.name}</span>],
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

const GROUP_ICON = { Clients: Building2, Orders: ShoppingBag, Users: Users2, Errors: Bug, Versions: Database, 'Health check': HeartPulse, Screens: FileText }

export function SearchWindow({ open, onClose }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [groups, setGroups] = useState([])
  const [busy, setBusy] = useState(false)
  const [start, setStart] = useState(null)
  const box = useRef(null)
  useEffect(() => { if (open) { setTimeout(() => box.current?.focus(), 30); if (!start) loadStart() } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const loadStart = () => Promise.all([observability.pulse().catch(() => null), observability.find('version').catch(() => ({ groups: [] })), observability.errors({ resolved: false }).catch(() => ({ items: [] }))])
    .then(([pulse, versions, errors]) => setStart({ pulse, versions: versions.groups[0]?.items ?? [], errors: errors.items.slice(0, 5) }))
  useEffect(() => {
    if (q.trim().length < 2) { setGroups([]); return }
    setBusy(true)
    const t = setTimeout(() => observability.find(q.trim()).then((d) => setGroups(d.groups)).catch(() => setGroups([])).finally(() => setBusy(false)), 220)
    return () => clearTimeout(t)
  }, [q])
  const [cat, setCat] = useState('All')
  const go = (to) => { onClose(); navigate(to) }
  const CATS = ['All', 'Clients', 'Orders', 'Users', 'Errors', 'Database', 'Health', 'Screens']
  const inCat = (g) => cat === 'All' || g.group === cat || (cat === 'Database' && g.group === 'Versions') || (cat === 'Health' && g.group === 'Health check')
  const shown = groups.filter(inCat)
  const count = (c) => groups.filter((g) => c === 'All' || g.group === c || (c === 'Database' && g.group === 'Versions') || (c === 'Health' && g.group === 'Health check')).reduce((n, g) => n + g.items.length, 0)
  const first = shown[0]?.items?.[0]
  return (
    <Drawer open={open} onClose={onClose} size={65} title="Search Ayn" subtitle="Clients, orders, users, errors, databases, health and screens">
      <label className="ayn-card flex items-center gap-2.5 px-4 h-12">
        <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
        <input ref={box} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && first) go(first.to) }}
               placeholder="Try a client name, an invoice number (e.g. 90003), a person, “error”, “version”, “health”…"
               className="w-full bg-transparent outline-none text-[14px]" style={{ color: 'var(--text)' }} />
        {busy && <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--text3)' }} />}
        {q && <button onClick={() => setQ('')} aria-label="Clear"><X className="w-4 h-4" style={{ color: 'var(--text3)' }} /></button>}
      </label>

      {/* Categories: narrow the results to one kind. */}
      <div className="flex flex-wrap gap-1.5">
        {CATS.map((c) => {
          const n = q.trim().length >= 2 ? count(c) : null
          return (
            <button key={c} onClick={() => setCat(c)} className="h-8 px-3 rounded-full border text-[12px] inline-flex items-center gap-1.5"
                    style={cat === c ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' } : { borderColor: 'var(--border)', borderStyle: 'dashed', color: 'var(--text2)', background: 'var(--card)' }}>
              {c}{n != null && <span className="tabular-nums opacity-70">{n}</span>}
            </button>
          )
        })}
      </div>
      {q.trim().length >= 2 ? (
        shown.length === 0 && !busy ? <p className="text-[12.5px] px-1" style={{ color: 'var(--text3)' }}>Nothing {cat === 'All' ? '' : `in ${cat} `}matches “{q}”. Try fewer letters, an invoice number, or a word like “version” or “health”.</p> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {shown.map((g) => {
              const Icon = GROUP_ICON[g.group] ?? Search
              return (
                <Panel key={g.group} title={<span className="inline-flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" />{g.group}</span>} subtitle={`${g.items.length} found`} pad={false}>
                  {g.items.map((r, i) => (
                    <button key={i} onClick={() => go(r.to)} className="w-full text-start px-4 py-2.5 border-b border-dotted last:border-0 hover:bg-black/[.02]" style={{ borderColor: 'var(--border)' }}>
                      <span className="block text-[12.5px] font-medium" style={{ color: 'var(--text)' }}>{r.title}</span>
                      <span className="block text-[12px]" style={{ color: 'var(--text3)' }}>{r.subtitle}</span>
                    </button>
                  ))}
                </Panel>
              )
            })}
          </div>
        )
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          <Panel title="Health check" subtitle="Right now">
            {start?.pulse ? (
              <div className="space-y-2 text-[12.5px]">
                <div className="grid grid-cols-3 gap-1"><Gauge size={92} label="CPU" value={start.pulse.load.cpuPct} /><Gauge size={92} label="Memory" value={start.pulse.load.memoryPct} /><Gauge size={92} label="Disk" value={start.pulse.load.diskUsedPct} warn={80} bad={92} /></div>
                <p>{num(start.pulse.ordersToday)} orders and {num(start.pulse.usersSignedInToday)} people signed in today.</p>
                {start.pulse.critical.length ? <p style={{ color: 'var(--danger)' }}>{start.pulse.critical.length} critical: {start.pulse.critical[0].text}</p> : <p style={{ color: 'var(--success)' }}>No critical failures.</p>}
                <button onClick={() => go('/superadmin/platform/health')} className="text-[12px] underline">Open system health</button>
              </div>
            ) : <p className="text-[12.5px]" style={{ color: 'var(--text3)' }}>Reading…</p>}
          </Panel>
          <Panel title="Version on each client" pad={false}>
            {(start?.versions ?? []).map((v, i) => (
              <button key={i} onClick={() => go(v.to)} className="w-full text-start px-4 py-2 border-b border-dotted last:border-0" style={{ borderColor: 'var(--border)' }}>
                <span className="block text-[12.5px]" style={{ color: 'var(--text)' }}>{v.title}</span>
                <span className="block text-[11.5px]" style={{ color: v.subtitle.startsWith('Up') ? 'var(--success)' : 'var(--warning)' }}>{v.subtitle}</span>
              </button>
            ))}
          </Panel>
          <Panel title="Open errors" pad={false}>
            {(start?.errors ?? []).length === 0 && <p className="px-4 py-3 text-[12.5px]" style={{ color: 'var(--success)' }}>No open errors.</p>}
            {(start?.errors ?? []).map((e) => (
              <button key={e.id} onClick={() => go('/superadmin/errors')} className="w-full text-start px-4 py-2 border-b border-dotted last:border-0" style={{ borderColor: 'var(--border)' }}>
                <span className="block text-[12.5px] line-clamp-1" style={{ color: 'var(--text)' }}>{e.message}</span>
                <span className="block text-[11.5px]" style={{ color: 'var(--text3)' }}>{e.client} · {e.occurrences}× · {ago(e.lastAt)}</span>
              </button>
            ))}
          </Panel>
          <div className="lg:col-span-3"><Section title="Tips"><p className="text-[12px]" style={{ color: 'var(--text3)' }}>Choose a category to narrow the results. Words that help: an invoice number, “version” (database version on each client), “health”, “error”. Enter opens the first result; Ctrl+F opens this window; Esc closes it.</p></Section></div>
        </div>
      )}
    </Drawer>
  )
}
