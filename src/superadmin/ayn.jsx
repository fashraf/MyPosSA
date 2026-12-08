import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Check, ChevronRight, Info, Search, X } from 'lucide-react'
import { USE_MOCKS } from '../lib/env'

/*
 * Ayn — the shared look: the mark, the typewriter, the block screen, big tooltips, small charts and cards,
 * and error/screen reporting to the server. Every page builds from these so they stay alike.
 */

export const AYN_WORDS = ['Ayn']

/** The Ayn mark: a quiet, sitting eagle on a branch. */
export function EagleGlyph({ size = 20, color = 'currentColor', eye = 'var(--primary)' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* an upright eagle perched on a branch: flat brow, hooked beak, folded wing, tail past the branch */}
      <path fill={color} d="M31.5 9.5H43c4 0 7.2 1.6 8.6 4.6 1 2.2.6 4.5-1.2 5.8.1-1.5-.7-2.6-2.4-2.8l-3 .6c1 4.6 2.4 9.5 1.9 14.3-.6 6.5-4 12-9 15l1.6 4H36l-1-3.2c-1.5.4-3 .5-4.3.4L27 60h-6.6l3.6-14c-2-6-2.5-14 0-20 1.6-4 4.5-7 6.8-8.5-1.2-2.7-.8-5.9.7-8z" />
      <circle cx="42" cy="13.8" r="1.6" fill={eye} />
      <path d="M36.5 11.6c2.4-.4 4.8-.3 7 .4" stroke={eye} strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M30 23c-3 7-3.4 15-1.6 22M35 25c-1.8 5.6-2 11.4-.6 17" stroke={eye} strokeOpacity=".35" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M13 51.5h12M37 51.5h14" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function AynMark({ size = 32, rounded = 'rounded-xl', inverse = false }) {
  const bg = inverse ? '#FAFAFA' : 'var(--primary)'
  const fg = inverse ? '#111113' : 'var(--primary-fg)'
  return (
    <span className={`${rounded} grid place-items-center shrink-0 select-none`} style={{ width: size, height: size, background: bg }} aria-hidden="true">
      <EagleGlyph size={size * 0.72} color={fg} eye={bg} />
    </span>
  )
}

/** Types a phrase letter by letter, holds it, and types the next one every `every` ms. */
export function Typewriter({ phrases = AYN_WORDS, every = 10000, speed = 85, className = '', style }) {
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState('')
  useEffect(() => {
    const word = phrases[index % phrases.length]
    let i = 0
    setShown('')
    const typing = setInterval(() => {
      i += 1
      setShown(word.slice(0, i))
      if (i >= word.length) clearInterval(typing)
    }, speed)
    const next = setTimeout(() => setIndex((n) => n + 1), every)
    return () => { clearInterval(typing); clearTimeout(next) }
  }, [index, phrases, every, speed])
  return (
    <span className={`inline-flex items-center whitespace-nowrap ${className}`} style={style} aria-label={phrases[index % phrases.length]}>
      <span dir="auto">{shown}</span>
      <span className="ayn-caret ms-0.5" aria-hidden="true" />
    </span>
  )
}

/*──────────────────────────────── busy: block screen for changes, thin bar for reading ──*/

let busy = { reads: 0, writes: 0 }
const listeners = new Set()
const emit = () => listeners.forEach((l) => l({ ...busy }))
/* The eagle screen is only for a change the person just asked for (a click or key in the last 2 seconds).
   Background calls — staying signed in, quiet re-reads, reports — never show it. */
let lastAction = 0
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { lastAction = Date.now() }, true)
}
const BACKGROUND = /\/auth\/renew|\/telemetry|\/me$|\/emails\/check/
export function trackRequest(method, path = '') {
  const write = method !== 'GET' && !BACKGROUND.test(path) && Date.now() - lastAction < 2000
  busy = write ? { ...busy, writes: busy.writes + 1 } : { ...busy, reads: busy.reads + 1 }
  emit()
  return () => {
    busy = write ? { ...busy, writes: Math.max(0, busy.writes - 1) } : { ...busy, reads: Math.max(0, busy.reads - 1) }
    emit()
  }
}

export function BlockUI() {
  const [state, setState] = useState(busy)
  const [visible, setVisible] = useState(false)
  useEffect(() => { listeners.add(setState); return () => listeners.delete(setState) }, [])
  /* Shown only when a change takes longer than a blink, so quick saves do not flash. No bar for reading. */
  useEffect(() => {
    if (!state.writes) { setVisible(false); return }
    const t = setTimeout(() => setVisible(true), 600)
    return () => clearTimeout(t)
  }, [state.writes])
  if (!visible) return null
  return createPortal(
    <div className="fixed inset-0 z-[200] grid place-items-center" role="status" aria-live="polite"
         style={{ background: 'color-mix(in srgb, var(--bg) 70%, transparent)', backdropFilter: 'blur(3px)' }}>
      <div className="ayn-card px-10 py-7 text-center border-dashed" style={{ boxShadow: 'var(--shadow-md)', borderRadius: 20 }}>
        <div className="ayn-eagle-wrap mx-auto">
          <span className="ayn-eagle-ring" aria-hidden="true" />
          <span className="ayn-eagle"><EagleGlyph size={46} color="var(--text)" eye="var(--card)" /></span>
        </div>
        <p className="mt-4 text-[length:calc(15px*var(--fz))] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Ayn</p>
        <p className="mt-0.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Working on it…</p>
      </div>
    </div>, document.body)
}

/*──────────────────────────────── big, clear tooltips for every title="" in the app ──*/

export function TooltipLayer() {
  const [tip, setTip] = useState(null)
  const box = useRef(null)
  const [pos, setPos] = useState({ left: -9999, top: -9999, below: false })

  useEffect(() => {
    let current = null
    const show = (e) => {
      const el = e.target.closest?.('[title], [data-tip]')
      if (!el || el === current) return
      const text = el.getAttribute('title') || el.getAttribute('data-tip')
      if (!text) return
      /* Native tooltips are tiny and sit on top of the pointer; move the text so only ours shows. */
      if (el.hasAttribute('title')) { el.setAttribute('data-tip', text); el.removeAttribute('title') }
      current = el
      setTip({ text, rect: el.getBoundingClientRect() })
    }
    const hide = (e) => {
      if (!current) return
      if (e.type === 'mouseout' && current.contains(e.relatedTarget)) return
      current = null
      setTip(null)
    }
    document.addEventListener('mouseover', show)
    document.addEventListener('mouseout', hide)
    window.addEventListener('scroll', hide, true)
    document.addEventListener('mousedown', hide)
    return () => {
      document.removeEventListener('mouseover', show)
      document.removeEventListener('mouseout', hide)
      window.removeEventListener('scroll', hide, true)
      document.removeEventListener('mousedown', hide)
    }
  }, [])

  /* Above the element when there is room, otherwise below; always inside the window. */
  useLayoutEffect(() => {
    if (!tip || !box.current) return
    const b = box.current.getBoundingClientRect()
    const gap = 10
    let top = tip.rect.top - b.height - gap
    let below = false
    if (top < 8) { top = tip.rect.bottom + gap; below = true }
    let left = tip.rect.left + tip.rect.width / 2 - b.width / 2
    left = Math.max(8, Math.min(left, window.innerWidth - b.width - 8))
    setPos({ left, top, below })
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div ref={box} role="tooltip" className="ayn-tooltip" style={{ left: pos.left, top: pos.top }}>{tip.text}</div>,
    document.body)
}

/*──────────────────────────────── reporting errors and screens to the server ──*/

function send(payload) {
  if (USE_MOCKS) return
  try {
    const body = JSON.stringify({ app: 'ayn', ...payload })
    fetch('/api/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': 'ayn' }, body, keepalive: true }).catch(() => {})
  } catch { /* never let reporting break the page */ }
}
export const reportError = (message, extra = {}) => send({ kind: 'error', message: String(message).slice(0, 600), url: location.hash, ...extra })
export const reportView = (page, label) => send({ kind: 'view', page, label })
export const reportAction = (label, page = location.hash) => send({ kind: 'action', page, label })

let installed = false
export function installErrorReporting() {
  if (installed) return
  installed = true
  window.addEventListener('error', (e) => reportError(e.message || 'Script error', { detail: e.error?.stack ?? `${e.filename}:${e.lineno}` }))
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    if (r?.status) return /* API refusals are shown to the user; real faults are recorded by the server */
    reportError(r?.message ?? String(r), { detail: r?.stack })
  })
}

/*──────────────────────────────── small charts ──*/

/** A tiny line with a soft fill. `data` is numbers or {value}. */
export function Spark({ data = [], color = 'var(--primary)', height = 30, width = 120, fill = true }) {
  const values = data.map((d) => (typeof d === 'number' ? d : d?.value ?? 0))
  if (values.length < 2) return <div style={{ height }} />
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = max - min || 1
  const step = width / (values.length - 1)
  const pts = values.map((v, i) => [i * step, height - 2 - ((v - min) / span) * (height - 4)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="w-full block" style={{ height }} aria-hidden="true">
      {fill && <path d={`${line} L${width},${height} L0,${height} Z`} fill={color} opacity="0.08" />}
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

/** Tiny bars; each bar carries its own tooltip. */
export function Bars({ data = [], color = 'var(--primary)', height = 30, label = (d) => `${d.label ?? d.hour ?? ''}: ${d.value}` }) {
  const values = data.map((d) => d?.value ?? 0)
  const max = Math.max(...values, 1)
  return (
    <div className="flex items-end gap-[2px] w-full" style={{ height }} aria-hidden="true">
      {data.map((d, i) => (
        <span key={i} title={label(d)} className="flex-1 rounded-[2px] min-h-[2px]"
              style={{ height: `${Math.max(4, (values[i] / max) * 100)}%`, background: color, opacity: values[i] ? 0.8 : 0.18 }} />
      ))}
    </div>
  )
}

/** A meter: used of total, coloured by how full. */
export function Meter({ value = 0, max = 100, height = 6, color }) {
  const pct = Math.min(100, max ? (value / max) * 100 : 0)
  /* Without a colour it is a limit: green, amber past 70%, red past 90%. With one, it is just a comparison. */
  const tone = color ?? (pct > 90 ? 'var(--danger)' : pct > 70 ? 'var(--warning)' : 'var(--success)')
  return (
    <div className="w-full rounded-full overflow-hidden" style={{ height, background: 'var(--bg3)' }}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: tone }} />
    </div>
  )
}

/*──────────────────────────────── cards ──*/

const TONES = {
  ok: ['var(--success)', 'var(--success-light)'],
  warn: ['var(--warning)', 'var(--warning-light)'],
  bad: ['var(--danger)', 'var(--danger-light)'],
  info: ['var(--cyan)', 'var(--cyan-light)'],
  neutral: ['var(--text3)', 'var(--bg3)'],
}

/** A small card: label, figure, one line under it, an optional small chart. Clickable when onClick is set. */
/* Where a card goes when it has no click of its own: matched on its label, so every card leads to the page behind it. */
const CARD_ROUTES = [
  [/sql|quer/i, '/superadmin/audit/sql'], [/api|request|calls|p95|slowest/i, '/superadmin/audit/api'],
  [/fail|error|critical/i, '/superadmin/errors'], [/sign-?in|login/i, '/superadmin/platform/users'],
  [/session/i, '/superadmin/sessions'], [/print|order|busiest|average day|void/i, '/superadmin/orders/speed'],
  [/invoice|zatca|vat/i, '/superadmin/zatca'], [/mrr|arr|revenue|paid|outstanding|taken|takings|sales/i, '/superadmin/revenue'],
  [/trial|suspend|paused|client/i, '/superadmin/clients'], [/device|online/i, '/superadmin/platform/devices'],
  [/database|rows|size|control|cpu|memory|disk|load/i, '/superadmin/platform/usage'],
  [/today|yesterday|last week|last 7|vs |month/i, '/superadmin/trends'],
]
export function StatCard({ icon: Icon, label, value, sub, tone = 'neutral', chart, onClick: own, alert, title, to }) {
  const [colour, soft] = TONES[tone] ?? TONES.neutral
  const go = useNavigate()
  const here = useLocation().pathname
  const dest = to ?? (typeof label === 'string' ? CARD_ROUTES.find(([re]) => re.test(label))?.[1] : null)
  const onClick = own ?? (dest && dest !== here ? () => go(dest) : undefined)
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} title={title ?? (onClick && !own ? 'Open the page behind this figure' : undefined)}
         className={`ayn-card text-start w-full p-3 flex flex-col gap-1.5 min-w-0 ${onClick ? 'ayn-card-click' : ''}`}>
      <div className="flex items-center gap-2 min-w-0">
        {Icon && <span className="w-6 h-6 rounded-lg grid place-items-center shrink-0" style={{ background: soft, color: colour }}><Icon className="w-3.5 h-3.5" /></span>}
        <span className="text-[length:calc(11.5px*var(--fz))] font-semibold truncate" style={{ color: 'var(--text2)' }}>{label}</span>
        {alert && <span className="ms-auto w-2 h-2 rounded-full shrink-0 ayn-pulse" style={{ background: colour }} title={alert} />}
        {onClick && !alert && <ChevronRight className="ms-auto w-3.5 h-3.5 shrink-0 opacity-40" />}
      </div>
      <div className="text-[length:calc(20px*var(--fz))] font-bold tracking-tight tabular-nums truncate" style={{ color: 'var(--text)' }}>{value}</div>
      {sub && <div className="text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: tone === 'neutral' ? 'var(--text3)' : colour }}>{sub}</div>}
      {chart && <div className="pt-1 mt-auto border-t border-dotted" style={{ borderColor: 'var(--border)' }}>{chart}</div>}
    </Tag>
  )
}

/** A white panel with a title row and a dotted rule under it. */
export function Panel({ title, subtitle, right, children, className = '', pad = true }) {
  return (
    <section className={`ayn-card overflow-hidden ${className}`}>
      {(title || right) && (
        <div className="flex items-center gap-3 px-4 py-3 border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
          <div className="min-w-0">
            {title && <h3 className="text-[length:calc(14px*var(--fz))] font-semibold tracking-tight truncate" style={{ color: 'var(--text)' }}>{title}</h3>}
            {subtitle && <p className="text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text2)' }}>{subtitle}</p>}
          </div>
          {right && <div className="ms-auto flex items-center gap-2 shrink-0">{right}</div>}
        </div>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  )
}

/** A soft alert strip. tone: info | warn | bad | ok. */
export function Note({ tone = 'info', title, children, icon }) {
  const [colour, soft] = TONES[tone] ?? TONES.info
  const Icon = icon ?? (tone === 'info' ? Info : AlertTriangle)
  return (
    <div className="rounded-xl border px-3.5 py-2.5 flex gap-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ background: soft, borderColor: `color-mix(in srgb, ${colour} 25%, transparent)` }}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" style={{ color: colour }} />
      <div style={{ color: 'var(--text2)' }}>
        {title && <p className="font-semibold mb-0.5" style={{ color: 'var(--text)' }}>{title}</p>}
        {children}
      </div>
    </div>
  )
}

/** What happens when an account is suspended, closed or cancelled — shown wherever that button is. */
export const CONSEQUENCES = {
  suspend: {
    title: 'What happens when you deactivate (suspend) this client',
    points: [
      'Everyone at this client is signed out and cannot sign in until you activate it again.',
      'Their POS stops taking new sales; orders already open stay as they are.',
      'Nothing is deleted: data, users, invoices and ZATCA records are kept.',
      'Billing pauses; you can activate the client again at any time.',
    ],
  },
  close: {
    title: 'What happens when you close this account',
    points: [
      'The client can no longer sign in, and its address (e.g. pos1.wateeq.com) stops answering.',
      'The subscription ends today and no renewal is offered.',
      'The client database is kept, not dropped, so records required by ZATCA (6 years) stay available.',
      'You can restore the account later; it comes back exactly as it was.',
    ],
  },
  cancel: {
    title: 'What happens when you cancel the subscription',
    points: [
      'The subscription ends today; the client keeps signing in until you suspend or close the account.',
      'No further renewals or invoices are raised.',
      'Data and users are untouched.',
    ],
  },
  activate: {
    title: 'What happens when you activate this client',
    points: ['Everyone at this client can sign in again and the POS takes sales as before.', 'Nothing that was saved is changed.'],
  },
}
export function Consequences({ kind }) {
  const c = CONSEQUENCES[kind]
  if (!c) return null
  return (
    <Note tone={kind === 'activate' ? 'ok' : 'warn'} title={c.title}>
      <ul className="list-disc ps-4 space-y-0.5">{c.points.map((p) => <li key={p}>{p}</li>)}</ul>
    </Note>
  )
}

/*──────────────────────────────── one-line toolbar: filters + search ──*/

export function Toolbar({ filters, search, onSearch, placeholder = 'Search', right, children, active, onClear }) {
  return (
    <div className="ayn-card px-3 py-2 flex items-center gap-2 overflow-x-auto">
      {filters}
      {onSearch && (
        <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg border min-w-[180px] flex-1" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder}
                 className="w-full bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }} />
        </label>
      )}
      {children}
      {(active || search) && onClear && (
        <button onClick={onClear} title="Clear every filter and the search" className="h-8 px-2.5 rounded-lg border text-[length:calc(12px*var(--fz))] shrink-0 inline-flex items-center gap-1"
                style={{ borderColor: 'var(--border)', background: 'var(--bg2)', color: 'var(--text2)' }}><X className="w-3.5 h-3.5" /> Clear</button>
      )}
      {right && <div className="ms-auto flex items-center gap-2 shrink-0">{right}</div>}
    </div>
  )
}

/** The tab bar used on every page: rounded tabs, 600 weight, dotted rule under. items: [value, label][] or strings. */
export function Tabs({ value, onChange, items, className = '', bare = false }) {
  return (
    <div className={`ayn-tabs ${bare ? 'bare' : ''} ${className}`}>
      <div role="tablist" className="ayn-tabs-tray">
        {items.map((it) => {
          const [v, label, count, tone] = Array.isArray(it) ? it : [it, it]
          return (
            <button key={v} type="button" role="tab" aria-selected={value === v} onClick={() => onChange(v)} className="ayn-tab" data-tone={tone || undefined} data-tab={v}>
              {tone && <span className="ayn-tab-dot" aria-hidden />}{label}{count != null && <span className="ayn-tab-count">{count}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A clean heading for a block inside a card (uppercase, 600, dotted rule). */
export const Heading = ({ children, right }) => (
  <div className="ayn-heading flex items-center gap-2"><span>{children}</span>{right && <span className="ms-auto normal-case tracking-normal font-medium">{right}</span>}</div>
)

/** Small segmented control (e.g. 24h / 7d / 30d). */
export function Segmented({ value, onChange, options }) {
  return (
    <div className="ayn-seg" role="group">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  )
}

/*──────────────────────────────── detail drawer ──*/

export function Drawer({ open, onClose, title, subtitle, children, actions, size = 80 }) {
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[150] grid place-items-center p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}
         style={{ background: 'rgba(16,16,18,.32)', backdropFilter: 'blur(2px)' }}>
      {/* 80% of the window on desktop, full screen on phones. */}
      <section className={`ayn-modal ${size === 65 ? 'ayn-modal-65' : ''} flex flex-col overflow-hidden rounded-2xl border`} role="dialog" aria-modal="true"
               style={{ background: 'var(--bg)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
        <header className="shrink-0 flex items-center gap-3 px-5 py-3 border-b border-dotted" style={{ background: 'var(--card)', borderColor: 'var(--border2)' }}>
          <div className="min-w-0">
            <h2 className="text-[length:calc(15px*var(--fz))] font-semibold truncate" style={{ color: 'var(--text)' }}>{title}</h2>
            {subtitle && <p className="text-[length:calc(12px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{subtitle}</p>}
          </div>
          <div className="ms-auto flex items-center gap-2">
            {actions}
            <button onClick={onClose} className="w-8 h-8 rounded-lg grid place-items-center hover:bg-black/5" aria-label="Close" title="Close (Esc)"><X className="w-4 h-4" /></button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
      </section>
    </div>, document.body)
}

/*──────────────────────────────── formatting ──*/

export const bytes = (n) => {
  if (n == null) return '—'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0; let v = Number(n)
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i += 1 }
  return `${v.toFixed(v < 10 && i ? 1 : 0)} ${u[i]}`
}
export const ms = (v) => (v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`)
export const ago = (at) => {
  if (!at) return '—'
  const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}
/* Every date in Ayn: 28.11.2026 14:05:33 · 12 min ago. */
export const when = (at) => (at ? `${stamp(at)} · ${ago(at)}` : '—')
export const num = (v) => (v == null ? '—' : Number(v).toLocaleString('en-US'))

/** A simple white table with a dotted header rule; columns: [label, render, {align, width}]. */
/** Paging for any list: 25 rows a page by default. */
export function usePaged(rows, size = 25) {
  const [page, setPage] = useState(0)
  const [per, setPer] = useState(size)
  const total = rows?.length ?? 0
  const pages = Math.max(1, Math.ceil(total / per))
  useEffect(() => { if (page > pages - 1) setPage(0) }, [pages, page])
  return { rows: (rows ?? []).slice(page * per, page * per + per), page, pages, per, total, setPage, setPer }
}

export function Pager({ p }) {
  if (!p || p.total <= 10) return null
  const from = p.page * p.per + 1, to = Math.min(p.total, from + p.per - 1)
  const b = 'h-7 min-w-7 px-2 rounded-md border text-[length:calc(12px*var(--fz))] disabled:opacity-40'
  const st = { borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-t border-dotted text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text3)' }}>
      <span className="tabular-nums">{from}–{to} of {p.total.toLocaleString('en')}</span>
      <select value={p.per} onChange={(e) => { p.setPer(Number(e.target.value)); p.setPage(0) }} className="h-7 rounded-md border px-1 bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text2)' }}>
        {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} a page</option>)}
      </select>
      <span className="flex-1" />
      <button className={b} style={st} disabled={p.page === 0} onClick={() => p.setPage(0)}>«</button>
      <button className={b} style={st} disabled={p.page === 0} onClick={() => p.setPage(p.page - 1)}>‹</button>
      <span className="tabular-nums">Page {p.page + 1} of {p.pages}</span>
      <button className={b} style={st} disabled={p.page >= p.pages - 1} onClick={() => p.setPage(p.page + 1)}>›</button>
      <button className={b} style={st} disabled={p.page >= p.pages - 1} onClick={() => p.setPage(p.pages - 1)}>»</button>
    </div>
  )
}

export function Table({ columns, rows: allRows, empty = 'Nothing yet.', onRow, rowTone, expand, pageSize = 25 }) {
  const [openRow, setOpenRow] = useState(null)
  const paged = usePaged(allRows, pageSize)
  const rows = paged.rows
  if (!allRows?.length) return <p className="px-4 py-8 text-center text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[length:calc(12.5px*var(--fz))]">
        <thead>
          <tr className="border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
            {expand && <th className="w-8" />}
            {columns.map(([label, , o = {}]) => (
              <th key={label} className={`px-4 py-2.5 font-semibold text-[length:calc(11px*var(--fz))] uppercase tracking-wider whitespace-nowrap ${o.align === 'right' ? 'text-end' : 'text-start'}`}
                  style={{ color: 'var(--text2)', width: o.width }}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const tone = rowTone?.(r)
            const key = r.id ?? r.key ?? i
            const isOpen = expand && openRow === key
            const click = expand ? () => setOpenRow(isOpen ? null : key) : onRow ? () => onRow(r) : undefined
            return (
              <Fragment key={key}>
              <tr onClick={click}
                  className={`border-b border-dotted ${click ? 'cursor-pointer hover:bg-black/[.02]' : ''}`}
                  style={{ borderColor: 'var(--border)', background: isOpen ? 'var(--bg2)' : tone ? `color-mix(in srgb, ${tone} 6%, transparent)` : undefined }}>
                {expand && <td className="ps-3 align-top pt-2.5"><ChevronRight className="w-3.5 h-3.5 transition-transform" style={{ transform: isOpen ? 'rotate(90deg)' : 'none', color: 'var(--text3)' }} /></td>}
                {columns.map(([label, render, o = {}]) => (
                  <td key={label} className={`px-4 py-2 align-top ${o.align === 'right' ? 'text-end tabular-nums' : ''} ${o.mono ? 'font-mono text-[length:calc(12px*var(--fz))]' : ''}`}
                      style={{ color: 'var(--text2)', maxWidth: o.max }}>{render(r)}</td>
                ))}
              </tr>
              {isOpen && (
                <tr className="border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
                  <td colSpan={columns.length + 1} className="p-0" style={{ background: 'var(--bg2)' }}>
                    {/* The nested grid: indented, white, with its own sections. */}
                    <div className="ps-10 pe-4 py-3">{expand(r)}</div>
                  </td>
                </tr>
              )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      <Pager p={paged} />
    </div>
  )
}

/** A pill: soft background, coloured text. */
export function Pill({ tone = 'neutral', children, title }) {
  const [colour, soft] = TONES[tone] ?? TONES.neutral
  return <span title={title} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:calc(11px*var(--fz))] font-medium whitespace-nowrap" style={{ background: soft, color: colour }}>{children}</span>
}


/*──────────────────────────────── gauges and comparison charts ──*/

/** A half-circle gauge: 0-100%, green / amber / red by the limits given. */
export function Gauge({ value, label, sub, warn = 70, bad = 90, size = 132, suffix = '%' }) {
  const v = value == null || value < 0 ? null : Math.min(100, value)
  const tone = v == null ? 'var(--text3)' : v >= bad ? 'var(--danger)' : v >= warn ? 'var(--warning)' : 'var(--success)'
  const r = 52; const c = Math.PI * r
  return (
    <div className="flex flex-col items-center" title={`${label}: ${v == null ? 'not known' : `${v}${suffix}`}${sub ? `\n${sub}` : ''}`}>
      <svg width={size} height={size * 0.62} viewBox="0 0 132 82">
        <path d="M14 70 A52 52 0 0 1 118 70" fill="none" stroke="var(--bg3)" strokeWidth="11" strokeLinecap="round" />
        {v != null && <path d="M14 70 A52 52 0 0 1 118 70" fill="none" stroke={tone} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} style={{ transition: 'stroke-dasharray .4s' }} />}
        {[warn, bad].map((t) => { const a = Math.PI * (1 - t / 100); return <line key={t} x1={66 + 44 * Math.cos(a)} y1={70 - 44 * Math.sin(a)} x2={66 + 60 * Math.cos(a)} y2={70 - 60 * Math.sin(a)} stroke="var(--border2)" strokeDasharray="2 2" /> })}
        <text x="66" y="64" textAnchor="middle" fontSize="20" fontWeight="600" fill="var(--text)">{v == null ? '—' : `${Math.round(v)}${suffix}`}</text>
      </svg>
      <p className="text-[length:calc(12px*var(--fz))] font-medium -mt-1" style={{ color: 'var(--text)' }}>{label}</p>
      {sub && <p className="text-[length:calc(11px*var(--fz))] text-center" style={{ color: 'var(--text3)' }}>{sub}</p>}
    </div>
  )
}

/** Several lines over the same x labels (e.g. today / yesterday / last week). Hover a column for every value. */
export function LineChart({ series, labels, height = 160, format = (v) => v }) {
  const [hover, setHover] = useState(null)
  const all = series.flatMap((s) => s.values.filter((v) => v != null))
  const max = Math.max(1, ...all)
  const w = 1000; const h = 100
  const n = Math.max(1, labels.length - 1)
  const x = (i) => (i * w) / n
  const y = (v) => h - (v / max) * (h - 6) - 2
  return (
    <div>
      <div className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        {/* Stretched to the full width; strokes keep their thickness. */}
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1="0" x2={w} y1={y(max * t)} y2={y(max * t)} stroke="var(--border)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />)}
          {series.map((s) => {
            const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)]))
            const d = pts.reduce((acc, p, i) => (p ? `${acc}${acc && pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), '')
            return <path key={s.name} d={d} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dashed ? '6 5' : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" opacity={s.opacity ?? 1} />
          })}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={h} stroke="var(--border2)" vectorEffect="non-scaling-stroke" />}
        </svg>
        {/* Single readings (and every reading under the pointer) as dots. */}
        {series.map((s) => s.values.map((v, i) => (v == null || (hover !== i && s.values.filter((z) => z != null).length > 1) ? null : (
          <span key={`${s.name}-${i}`} className="absolute w-2 h-2 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${(x(i) / w) * 100}%`, top: `${(y(v) / h) * 100}%`, background: s.color, opacity: s.opacity ?? 1 }} />
        ))))}
        <div className="absolute inset-0 flex">
          {labels.map((l, i) => <div key={i} className="flex-1" onMouseEnter={() => setHover(i)} />)}
        </div>
        {hover != null && (
          <div className="ayn-tooltip" style={{ position: 'absolute', top: 4, left: `min(calc(${(x(hover) / w) * 100}% + 12px), calc(100% - 220px))` }}>
            <b>{labels[hover]}</b>
            {series.map((s) => <div key={s.name}><span style={{ color: s.color }}>●</span> {s.name}: {s.values[hover] == null ? '—' : format(s.values[hover])}</div>)}
          </div>
        )}
      </div>
      <div className="flex justify-between text-[length:calc(10.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
        {labels.filter((_, i) => i % Math.ceil(labels.length / 8) === 0).map((l) => <span key={l}>{l}</span>)}
      </div>
      <div className="flex flex-wrap gap-3 mt-1.5">
        {series.map((s) => <span key={s.name} className="inline-flex items-center gap-1.5 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }}><span className="w-3 h-0.5 rounded" style={{ background: s.color, opacity: s.opacity ?? 1 }} />{s.name}</span>)}
      </div>
    </div>
  )
}

/** "+12% vs yesterday" in green / red (or flat). invert = lower is better. */
export function Change({ now, before, label = 'vs yesterday', invert = false }) {
  if (before == null) return null
  if (!before) return <span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{now ? `new ${label}` : `±0 ${label}`}</span>
  const pct = ((now - before) / before) * 100
  const flat = Math.abs(pct) < 0.5
  const good = invert ? pct < 0 : pct > 0
  return <span className="text-[length:calc(11.5px*var(--fz))] tabular-nums" style={{ color: flat ? 'var(--text3)' : good ? 'var(--success)' : 'var(--danger)' }}>{flat ? '±0%' : `${pct > 0 ? '▲ +' : '▼ '}${pct.toFixed(0)}%`} {label}</span>
}

/** A plain confirm window (used for sign-out and other single-step questions). */
/**
 * A confirmation that says what will happen, not only "are you sure": a heading, the impact (who or what it affects),
 * and each change as from → to. `changes` is a list of [label, from, to]; unchanged rows are left out.
 */
export function Confirm({ open, title, body, impact, changes = [], confirmLabel = 'Confirm', danger = false, busy = false, onCancel, onConfirm }) {
  useEffect(() => {
    if (!open) return
    const k = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onCancel])
  if (!open) return null
  const shown = changes.filter(([, from, to]) => String(from ?? '') !== String(to ?? ''))
  const wide = shown.length > 0 || impact
  return createPortal(
    <div className="fixed inset-0 z-[180] grid place-items-center p-4" style={{ background: 'rgba(16,16,18,.32)' }} onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className={`ayn-card w-full ${wide ? 'max-w-lg' : 'max-w-sm'} overflow-hidden`} role="alertdialog" aria-modal="true" aria-labelledby="ayn-confirm-title" style={{ boxShadow: 'var(--shadow-md)' }}>
        <div className="px-5 pt-5 pb-3 flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl grid place-items-center shrink-0" style={{ background: danger ? 'color-mix(in srgb, var(--danger) 12%, transparent)' : 'var(--bg2)', color: danger ? 'var(--danger)' : 'var(--text)' }}>
            {danger ? <AlertTriangle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <h2 id="ayn-confirm-title" className="text-[length:calc(15px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{title}</h2>
            {body && <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text2)' }}>{body}</p>}
          </div>
        </div>
        {(impact || shown.length > 0) && (
          <div className="px-5 pb-4 space-y-3">
            {impact && (
              <div className="rounded-lg px-3 py-2 text-[length:calc(12.5px*var(--fz))]" style={{ background: danger ? 'color-mix(in srgb, var(--danger) 8%, transparent)' : 'var(--bg2)', color: 'var(--text)' }}>
                <span className="block text-[length:calc(10.5px*var(--fz))] font-semibold uppercase tracking-wider mb-0.5" style={{ color: 'var(--text3)' }}>Impact</span>
                {impact}
              </div>
            )}
            {shown.length > 0 && (
              <div className="rounded-lg border divide-y" style={{ borderColor: 'var(--border)' }}>
                {shown.map(([label, from, to]) => (
                  <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 px-3 py-2 text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)' }}>
                    <span style={{ color: 'var(--text3)' }}>{label}</span>
                    <span className="min-w-0 flex flex-wrap items-center gap-1.5">
                      <span className="line-through truncate" style={{ color: 'var(--text3)' }}>{from === '' || from == null ? '—' : String(from)}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" style={{ color: 'var(--text3)' }} />
                      <b className="truncate" style={{ color: 'var(--text)' }}>{to === '' || to == null ? '—' : String(to)}</b>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="px-5 py-3 flex justify-end gap-2 border-t" style={{ borderColor: 'var(--border)', background: 'var(--bg2)' }}>
          <button onClick={onCancel} autoFocus className="h-9 px-3.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--card)' }}>Cancel</button>
          <button onClick={onConfirm} disabled={busy} className="h-9 px-3.5 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50" style={{ background: danger ? 'var(--danger)' : 'var(--primary)', color: '#fff' }}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </div>
    </div>, document.body)
}

/** A titled section inside a card: heading, dotted rule, content. */
export function Section({ title, right, children }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 pb-1 border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
        <h4 className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider" style={{ color: 'var(--text3)' }}>{title}</h4>
        {right && <div className="ms-auto">{right}</div>}
      </div>
      {children}
    </div>
  )
}

/** Seconds as "4 s", "2 min 10 s", "1 h 5 min". */
export const dur = (sec) => {
  if (sec == null) return '—'
  const s = Math.round(sec)
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
}
/** 28.11.2026 14:05:33 — the exact moment, day first. */
export function stamp(at) {
  if (!at) return '—'
  const d = new Date(at); const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
/** The moment plus how long ago, e.g. "28.11.2026 14:05:33 · 12 min ago". */
export function Stamp({ at }) {
  if (!at) return <span>—</span>
  return <span className="whitespace-nowrap"><span className="tabular-nums" style={{ color: 'var(--text)' }}>{stamp(at)}</span> <span style={{ color: 'var(--text3)' }}>· {ago(at)}</span></span>
}
export const time = (at) => (at ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—')


/** "Ayn" typed A, then y, then n — again every 10 seconds, like a typewriter. */
export function AynWord({ className = '', style }) {
  return <Typewriter phrases={['Ayn']} every={10000} speed={380} className={className} style={style} />
}


/*──────────────────────────────── card rows that always fit ──*/

/**
 * Every .ayn-grid gets a balanced number of columns for the width it has right now: as many as fit (170 px each),
 * spread evenly so no card sits alone on a second row (7 cards on a narrow screen → 4 + 3, not 6 + 1).
 * Runs again whenever the width changes (menu opened or closed, window resized) or cards are added.
 */
export function useBalancedGrids(root) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const fit = (g) => {
      const n = [...g.children].filter((c) => c.offsetParent !== null || c.getClientRects().length).length
      if (!n) return
      /* A grid written as repeat(auto-fit, minmax(260px, 1fr)): remember its minimum the first time, then balance it. */
      if (!g.dataset.min && !g.classList.contains('ayn-grid')) {
        const m = /minmax\((\d+)px/.exec(g.style.gridTemplateColumns || '')
        if (!m) return
        g.dataset.min = m[1]
      }
      const gap = parseFloat(getComputedStyle(g).columnGap) || 14
      const min = Number(g.dataset.min) || (g.classList.contains('ayn-grid-wide') ? 300 : 170)
      const max = Math.max(1, Math.floor((g.clientWidth + gap) / (min + gap)))
      const rows = Math.ceil(n / max)
      const cols = Math.ceil(n / rows)
      const want = `repeat(${cols}, minmax(0, 1fr))`
      if (g.style.gridTemplateColumns !== want) g.style.gridTemplateColumns = want
    }
    /* Card grids are balanced so no row ends with one lonely card: 7 cards on a 4-wide row become 4 + 3, not 4 + 3 gaps. */
    const SEL = '.ayn-grid, .ayn-grid-wide, [style*="auto-fit"], [style*="auto-fill"]'
    const all = () => el.querySelectorAll(SEL).forEach(fit)
    const ro = new ResizeObserver(() => all())
    ro.observe(el)
    const mo = new MutationObserver(() => { el.querySelectorAll(SEL).forEach((g) => { if (!g.dataset.watched) { g.dataset.watched = '1'; ro.observe(g) } }); all() })
    mo.observe(el, { childList: true, subtree: true })
    all()
    return () => { ro.disconnect(); mo.disconnect() }
  }, [root])
}
