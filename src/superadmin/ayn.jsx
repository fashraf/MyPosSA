import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ChevronRight, Info, Search, X } from 'lucide-react'
import { USE_MOCKS } from '../lib/env'

/*
 * Ayn — the shared look: the mark, the typewriter, the block screen, big tooltips, small charts and cards,
 * and error/screen reporting to the server. Every page builds from these so they stay alike.
 */

export const AYN_WORDS = ['Ayn', 'عين', 'Ayn · every client, one view', 'عين على كل عميل']

export function AynMark({ size = 32, rounded = 'rounded-xl', inverse = false }) {
  return (
    <span className={`${rounded} grid place-items-center shrink-0 font-semibold select-none`}
          style={{ width: size, height: size, background: inverse ? '#FAFAFA' : 'var(--primary)', color: inverse ? '#111113' : 'var(--primary-fg)', fontSize: size * 0.5, lineHeight: 1 }}
          aria-hidden="true">ع</span>
  )
}

/** Types a phrase letter by letter, holds it, and types the next one every `every` ms. */
export function Typewriter({ phrases = AYN_WORDS, every = 10000, className = '', style }) {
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
    }, 85)
    const next = setTimeout(() => setIndex((n) => n + 1), every)
    return () => { clearInterval(typing); clearTimeout(next) }
  }, [index, phrases, every])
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
export function trackRequest(method) {
  const write = method !== 'GET'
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
  /* Shown only when a change takes longer than a blink, so quick saves do not flash. */
  useEffect(() => {
    if (!state.writes) { setVisible(false); return }
    const t = setTimeout(() => setVisible(true), 350)
    return () => clearTimeout(t)
  }, [state.writes])
  return (
    <>
      {state.reads > 0 && <div className="ayn-progress" aria-hidden="true" />}
      {visible && createPortal(
        <div className="fixed inset-0 z-[200] grid place-items-center" role="status" aria-live="polite"
             style={{ background: 'color-mix(in srgb, var(--bg) 72%, transparent)', backdropFilter: 'blur(3px)' }}>
          <div className="rounded-2xl border px-8 py-6 text-center" style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
            <div className="flex items-center justify-center gap-3">
              <AynMark size={40} />
              <span className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Ayn</span>
            </div>
            <p className="mt-3 text-[13px] h-5" style={{ color: 'var(--text2)' }}>
              <Typewriter phrases={['Working on it…', 'جارٍ التنفيذ…', 'Ayn · عين']} every={1800} />
            </p>
            <div className="ayn-dots mt-3" aria-hidden="true"><i /><i /><i /></div>
          </div>
        </div>, document.body)}
    </>
  )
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
export function StatCard({ icon: Icon, label, value, sub, tone = 'neutral', chart, onClick, alert, title }) {
  const [colour, soft] = TONES[tone] ?? TONES.neutral
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} title={title}
         className={`ayn-card text-start w-full p-3 flex flex-col gap-1.5 min-w-0 ${onClick ? 'ayn-card-click' : ''}`}>
      <div className="flex items-center gap-2 min-w-0">
        {Icon && <span className="w-6 h-6 rounded-lg grid place-items-center shrink-0" style={{ background: soft, color: colour }}><Icon className="w-3.5 h-3.5" /></span>}
        <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--text3)' }}>{label}</span>
        {alert && <span className="ms-auto w-2 h-2 rounded-full shrink-0 ayn-pulse" style={{ background: colour }} title={alert} />}
        {onClick && !alert && <ChevronRight className="ms-auto w-3.5 h-3.5 shrink-0 opacity-40" />}
      </div>
      <div className="text-[18px] font-semibold tracking-tight tabular-nums truncate" style={{ color: 'var(--text)' }}>{value}</div>
      {sub && <div className="text-[11.5px] truncate" style={{ color: tone === 'neutral' ? 'var(--text3)' : colour }}>{sub}</div>}
      {chart && <div className="pt-1 mt-auto border-t border-dotted" style={{ borderColor: 'var(--border)' }}>{chart}</div>}
    </Tag>
  )
}

/** A white panel with a title row and a dotted rule under it. */
export function Panel({ title, subtitle, right, children, className = '', pad = true }) {
  return (
    <section className={`ayn-card overflow-hidden ${className}`}>
      {(title || right) && (
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
          <div className="min-w-0">
            {title && <h3 className="text-[13px] font-semibold truncate" style={{ color: 'var(--text)' }}>{title}</h3>}
            {subtitle && <p className="text-[11.5px] truncate" style={{ color: 'var(--text3)' }}>{subtitle}</p>}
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
    <div className="rounded-xl border px-3.5 py-2.5 flex gap-2.5 text-[12.5px]" style={{ background: soft, borderColor: `color-mix(in srgb, ${colour} 25%, transparent)` }}>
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

export function Toolbar({ filters, search, onSearch, placeholder = 'Search', right, children }) {
  return (
    <div className="ayn-card px-3 py-2 flex items-center gap-2 overflow-x-auto">
      {filters}
      {onSearch && (
        <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg border min-w-[180px] flex-1" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder}
                 className="w-full bg-transparent outline-none text-[12.5px]" style={{ color: 'var(--text)' }} />
        </label>
      )}
      {children}
      {right && <div className="ms-auto flex items-center gap-2 shrink-0">{right}</div>}
    </div>
  )
}

/** Small segmented control (e.g. 24h / 7d / 30d). */
export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-lg border p-0.5 shrink-0" style={{ borderColor: 'var(--border)', background: 'var(--bg2)' }}>
      {options.map(([v, label]) => (
        <button key={v} onClick={() => onChange(v)} className="px-2.5 h-7 rounded-md text-[12px] font-medium"
                style={value === v ? { background: 'var(--card)', color: 'var(--text)', boxShadow: 'var(--shadow)' } : { color: 'var(--text3)' }}>{label}</button>
      ))}
    </div>
  )
}

/*──────────────────────────────── detail drawer ──*/

export function Drawer({ open, onClose, title, subtitle, children, width = 640 }) {
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[150] flex justify-end" onMouseDown={(e) => e.target === e.currentTarget && onClose()}
         style={{ background: 'rgba(16,16,18,.28)' }}>
      <aside className="h-full w-full overflow-y-auto ayn-slide" style={{ maxWidth: width, background: 'var(--bg)', boxShadow: 'var(--shadow-md)' }}>
        <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-3 border-b border-dotted" style={{ background: 'var(--card)', borderColor: 'var(--border2)' }}>
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold truncate" style={{ color: 'var(--text)' }}>{title}</h2>
            {subtitle && <p className="text-[12px] truncate" style={{ color: 'var(--text3)' }}>{subtitle}</p>}
          </div>
          <button onClick={onClose} className="ms-auto w-8 h-8 rounded-lg grid place-items-center hover:bg-black/5" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4">{children}</div>
      </aside>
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
export const when = (at) => (at ? new Date(at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
export const num = (v) => (v == null ? '—' : Number(v).toLocaleString('en-US'))

/** A simple white table with a dotted header rule; columns: [label, render, {align, width}]. */
export function Table({ columns, rows, empty = 'Nothing yet.', onRow, rowTone }) {
  if (!rows?.length) return <p className="px-4 py-8 text-center text-[12.5px]" style={{ color: 'var(--text3)' }}>{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
            {columns.map(([label, , o = {}]) => (
              <th key={label} className={`px-4 py-2 font-medium text-[11px] uppercase tracking-wider whitespace-nowrap ${o.align === 'right' ? 'text-end' : 'text-start'}`}
                  style={{ color: 'var(--text3)', width: o.width }}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const tone = rowTone?.(r)
            return (
              <tr key={r.id ?? i} onClick={onRow ? () => onRow(r) : undefined}
                  className={`border-b border-dotted last:border-0 ${onRow ? 'cursor-pointer hover:bg-black/[.02]' : ''}`}
                  style={{ borderColor: 'var(--border)', background: tone ? `color-mix(in srgb, ${tone} 6%, transparent)` : undefined }}>
                {columns.map(([label, render, o = {}]) => (
                  <td key={label} className={`px-4 py-2 align-top ${o.align === 'right' ? 'text-end tabular-nums' : ''} ${o.mono ? 'font-mono text-[12px]' : ''}`}
                      style={{ color: 'var(--text2)', maxWidth: o.max }}>{render(r)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** A pill: soft background, coloured text. */
export function Pill({ tone = 'neutral', children, title }) {
  const [colour, soft] = TONES[tone] ?? TONES.neutral
  return <span title={title} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap" style={{ background: soft, color: colour }}>{children}</span>
}
