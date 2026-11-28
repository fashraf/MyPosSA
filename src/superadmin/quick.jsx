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
const CATS = [['All', null], ['Clients', ['Clients']], ['Orders', ['Orders']], ['Users', ['Users']], ['Errors', ['Errors']], ['Database', ['Versions']], ['Health', ['Health check']], ['Screens', ['Screens']]]
const EXAMPLES = [['a client name', 'najd'], ['an invoice number', '90003'], ['a person', 'khalid'], ['database versions', 'version'], ['health', 'health'], ['errors', 'error']]

/** Search: opens on click or Ctrl+F. Suggestions appear as you type, grouped by category; arrows and Enter to open. */
export function SearchWindow({ open, onClose }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [groups, setGroups] = useState([])
  const [busy, setBusy] = useState(false)
  const [cat, setCat] = useState('All')
  const [sel, setSel] = useState(0)
  const box = useRef(null)
  useEffect(() => { if (open) { setTimeout(() => box.current?.focus(), 30) } else { setQ(''); setGroups([]); setCat('All') } }, [open])
  useEffect(() => {
    if (q.trim().length < 2) { setGroups([]); return }
    setBusy(true)
    const t = setTimeout(() => observability.find(q.trim()).then((d) => { setGroups(d.groups ?? []); setSel(0) }).catch(() => setGroups([])).finally(() => setBusy(false)), 200)
    return () => clearTimeout(t)
  }, [q])
  const want = CATS.find(([c]) => c === cat)?.[1]
  const items = groups.filter((g) => !want || want.includes(g.group)).flatMap((g) => g.items.map((r) => ({ ...r, group: g.group })))
  const count = (c) => { const w = CATS.find(([x]) => x === c)?.[1]; return groups.filter((g) => !w || w.includes(g.group)).reduce((n, g) => n + g.items.length, 0) }
  const go = (to) => { onClose(); navigate(to) }
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(items.length - 1, i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(0, i - 1)) }
    if (e.key === 'Enter' && items[sel]) go(items[sel].to)
  }
  /* Highlight the typed letters inside a suggestion. */
  const mark = (text) => {
    const n = q.trim(); const i = n ? text.toLowerCase().indexOf(n.toLowerCase()) : -1
    if (i < 0) return text
    return <>{text.slice(0, i)}<b style={{ color: 'var(--text)' }}>{text.slice(i, i + n.length)}</b>{text.slice(i + n.length)}</>
  }
  let lastGroup = null
  return (
    <Drawer open={open} onClose={onClose} size={65} title="Search" subtitle="Clients, orders, users, errors, databases, health and screens">
      <div className="max-w-3xl mx-auto w-full space-y-3">
        <label className="ayn-card flex items-center gap-2.5 px-4 h-12" style={{ borderRadius: 14 }}>
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
          <input ref={box} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Start typing…"
                 className="w-full bg-transparent outline-none text-[14px]" style={{ color: 'var(--text)' }} />
          {busy && <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--text3)' }} />}
          {q && <button onClick={() => setQ('')} aria-label="Clear"><X className="w-4 h-4" style={{ color: 'var(--text3)' }} /></button>}
        </label>

        <div className="flex flex-wrap gap-1.5">
          {CATS.map(([c]) => {
            const n = q.trim().length >= 2 ? count(c) : null
            return (
              <button key={c} onClick={() => { setCat(c); setSel(0); box.current?.focus() }} className="h-7 px-3 rounded-full border text-[12px] inline-flex items-center gap-1.5"
                      style={cat === c ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' } : { borderColor: 'var(--border2)', borderStyle: 'dashed', color: 'var(--text2)', background: 'var(--card)' }}>
                {c}{n ? <span className="tabular-nums opacity-70">{n}</span> : null}
              </button>
            )
          })}
        </div>

        {q.trim().length < 2 ? (
          <div className="ayn-card p-4 border-dashed" style={{ borderRadius: 14 }}>
            <p className="text-[12px] mb-2" style={{ color: 'var(--text3)' }}>Try</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map(([label, word]) => (
                <button key={word} onClick={() => setQ(word)} className="h-8 px-3 rounded-lg border text-[12.5px]" style={{ borderColor: 'var(--border)', color: 'var(--text2)' }}>
                  {label} <span className="font-mono ms-1" style={{ color: 'var(--text3)' }}>{word}</span>
                </button>
              ))}
            </div>
          </div>
        ) : items.length === 0 ? (
          !busy && <p className="text-[12.5px] px-1" style={{ color: 'var(--text3)' }}>No suggestions{cat === 'All' ? '' : ` in ${cat}`} for “{q}”.</p>
        ) : (
          <div className="ayn-card overflow-hidden" style={{ borderRadius: 14 }} role="listbox">
            {items.map((r, i) => {
              const Icon = GROUP_ICON[r.group] ?? Search
              const header = r.group !== lastGroup
              lastGroup = r.group
              return (
                <div key={`${r.group}-${i}`}>
                  {header && <p className="px-4 pt-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-widest border-t border-dotted first:border-0" style={{ color: 'var(--text3)', borderColor: 'var(--border2)' }}>{r.group === 'Versions' ? 'Database' : r.group === 'Health check' ? 'Health' : r.group}</p>}
                  <button onMouseEnter={() => setSel(i)} onClick={() => go(r.to)} role="option" aria-selected={sel === i}
                          className="w-full text-start px-4 py-2 flex items-center gap-3" style={{ background: sel === i ? 'var(--bg2)' : 'transparent' }}>
                    <span className="w-7 h-7 rounded-lg grid place-items-center shrink-0" style={{ background: 'var(--bg3)', color: 'var(--text2)' }}><Icon className="w-3.5 h-3.5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] truncate" style={{ color: 'var(--text2)' }}>{mark(r.title)}</span>
                      <span className="block text-[11.5px] truncate" style={{ color: 'var(--text3)' }}>{r.subtitle}</span>
                    </span>
                    {sel === i && <span className="text-[11px] shrink-0" style={{ color: 'var(--text3)' }}>Enter ↵</span>}
                  </button>
                </div>
              )
            })}
          </div>
        )}
        <p className="text-[11px] text-center" style={{ color: 'var(--text3)' }}>↑ ↓ to move · Enter to open · Esc to close · Ctrl+F from anywhere</p>
      </div>
    </Drawer>
  )
}
