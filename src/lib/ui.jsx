import { X } from 'lucide-react'

/** The card shorthand, used on every panel. */
export const C = {
  background: 'var(--card)',
  borderColor: 'var(--border)',
  boxShadow: 'var(--shadow)',
}

export function Card({ children, className = '', style }) {
  return (
    <div className={`rounded-2xl border ${className}`} style={{ ...C, ...style }}>
      {children}
    </div>
  )
}

export function CardHead({ icon: Icon, title, right }) {
  return (
    <div
      className="px-4 py-3 flex items-center justify-between"
      style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}
    >
      <div className="flex items-center gap-1.5">
        {Icon && <Icon className="w-4 h-4" style={{ color: 'var(--primary)' }} />}
        <h3
          className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
          style={{ color: 'var(--text)' }}
        >
          {title}
        </h3>
      </div>
      {right && (
        <span className="text-[length:calc(12.5px*var(--fz))] font-mono" style={{ color: 'var(--text3)' }}>{right}</span>
      )}
    </div>
  )
}

/** A figure that leads somewhere. Colour is carried by the left rule. */
export function Kpi({ label, value, sub, accent = 'var(--primary)', onClick, active }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border p-4 transition-all ${onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''}`}
      style={{
        ...C,
        borderLeft: `3px solid ${accent}`,
        ...(active ? { background: 'var(--bg2)' } : null),
      }}
    >
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>
        {label}
      </p>
      <p className="font-mono font-bold text-2xl mt-1" style={{ color: 'var(--text)' }}>{value}</p>
      {sub && <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{sub}</p>}
    </div>
  )
}

const TONES = {
  active:   ['var(--success-light)', 'var(--success)'],
  expiring: ['var(--warning-light)', 'var(--warning)'],
  expired:  ['var(--danger-light)',  'var(--danger)'],
  blocked:  ['var(--danger-light)',  'var(--danger)'],
  pending:  ['var(--bg3)',           'var(--text2)'],
  info:     ['var(--cyan-light)',    'var(--cyan)'],
}

export function Badge({ children, tone = 'pending' }) {
  const [bg, fg] = TONES[tone] ?? TONES.pending
  return (
    <span
      className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest px-2.5 py-1 rounded-lg whitespace-nowrap"
      style={{ background: bg, color: fg }}
    >
      {children}
    </span>
  )
}

/**
 * Days left on the licence.
 *
 * A blocked or expired client says so in words rather than showing a negative
 * count — "-11 days" is arithmetic, not an answer.
 */
export function Licence({ client }) {
  if (client.isBlocked) return <Badge tone="blocked">Blocked</Badge>
  if (client.status === 'expired') return <Badge tone="expired">Expired</Badge>
  if (client.status === 'pending' || client.daysRemaining == null) {
    return <Badge tone="pending">Not activated</Badge>
  }
  const d = client.daysRemaining
  return <Badge tone={d < 30 ? 'expiring' : 'active'}>{d} day{d === 1 ? '' : 's'}</Badge>
}

/** Quick view. Four fifths of the screen, as asked. */
export function Modal({ title, subtitle, onClose, children, footer }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center p-4"
      style={{ background: 'rgba(4,9,18,.66)' }}
      onClick={onClose}
    >
      <div
        className="rounded-2xl border flex flex-col overflow-hidden animate-fade-in"
        style={{ ...C, width: '80vw', height: '80vh', boxShadow: 'var(--shadow-md)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3 flex items-center justify-between shrink-0"
          style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}
        >
          <div>
            <h2 className="text-sm font-bold" style={{ color: 'var(--text)' }}>{title}</h2>
            {subtitle && (
              <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg grid place-items-center"
            style={{ color: 'var(--text2)' }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div
            className="px-5 py-3 flex justify-end gap-2 shrink-0"
            style={{ background: 'var(--bg2)', borderTop: '1px solid var(--border)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export function Button({ children, variant = 'default', className = '', ...rest }) {
  const styles = {
    default: { background: 'var(--card2)', color: 'var(--text)', borderColor: 'var(--border)' },
    primary: { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' },
    danger:  { background: 'var(--danger-light)', color: 'var(--danger)', borderColor: 'var(--danger)' },
    success: { background: 'var(--success-light)', color: 'var(--success)', borderColor: 'var(--success)' },
  }[variant]

  return (
    <button
      className={`px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5 transition-all disabled:opacity-50 ${className}`}
      style={styles}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Field({ label, hint, children, required }) {
  return (
    <label className="block">
      <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>
        {label}{required && <span style={{ color: 'var(--danger)' }}> *</span>}
      </span>
      <div className="mt-1">{children}</div>
      {hint && <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>{hint}</p>}
    </label>
  )
}

export function Input(props) {
  return (
    <input
      {...props}
      className={`w-full px-3.5 py-2.5 rounded-xl border text-[length:calc(12.5px*var(--fz))] outline-none ${props.className ?? ''}`}
      style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }}
    />
  )
}

/*───────────────────────────────────────────────────────── smart cards ──*/

/**
 * A figure with its comparison, and a dotted rule between the two.
 *
 * `alertWhenZero` marks a card whose zero means something is wrong — no logins
 * today is a problem, no expired clients is not. Without that distinction every
 * empty card would look alarming and none would be noticed.
 */
export function SmartCard({
  icon: Icon, label, value, rows = [], accent = 'var(--primary)',
  alertWhenZero = false, onClick, footer,
}) {
  const empty = alertWhenZero && (value === 0 || value === '0')

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border p-5 flex flex-col gap-3 transition-all ${onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''}`}
      style={{
        ...C,
        borderColor: empty ? 'var(--warning)' : 'var(--border)',
        background: empty ? 'var(--warning-light)' : 'var(--card)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
             style={{ color: 'var(--text3)' }}>{label}</p>
          <p className="font-mono font-bold text-3xl mt-2"
             style={{ color: empty ? 'var(--warning)' : 'var(--text)' }}>{value}</p>
        </div>

        {Icon && (
          <div className="w-11 h-11 rounded-xl grid place-items-center shrink-0"
               style={{ background: empty ? 'transparent' : `color-mix(in srgb, ${accent} 14%, transparent)` }}>
            <Icon className="w-5 h-5" style={{ color: empty ? 'var(--warning)' : accent }} />
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {rows.map((r, i) => (
            <div key={i} className="flex items-baseline gap-2">
              <span className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{r.label}</span>
              {/* A dotted leader, so the eye reaches the number on the right. */}
              <span className="flex-1 border-b border-dotted"
                    style={{ borderColor: 'var(--border)' }} />
              <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0"
                    style={{ color: 'var(--text2)' }}>{r.value}</span>
              {r.change !== undefined && <Change value={r.change} invert={r.invert} />}
            </div>
          ))}
        </div>
      )}

      {footer && (
        <p className="text-[length:calc(12.5px*var(--fz))] pt-1" style={{ color: 'var(--text3)' }}>{footer}</p>
      )}
    </div>
  )
}

/**
 * A percentage change.
 *
 * `invert` is for figures where a rise is bad — expiring clients, failures.
 * Colouring every increase green would congratulate you on a growing problem.
 */
export function Change({ value, invert = false }) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>—</span>
  }

  const flat = Math.abs(value) < 0.5
  const good = invert ? value < 0 : value > 0
  const colour = flat ? 'var(--text3)' : good ? 'var(--success)' : 'var(--danger)'

  return (
    <span className="font-mono text-[length:calc(12.5px*var(--fz))] font-bold shrink-0" style={{ color: colour }}>
      {flat ? '±0%' : `${value > 0 ? '▲' : '▼'}${Math.abs(Math.round(value))}%`}
    </span>
  )
}

/** Today against yesterday, guarding the empty-yesterday case. */
export const pctChange = (now, before) => {
  if (!before) return now ? 100 : 0
  return ((now - before) / before) * 100
}

/*──────────────────────────────────────────────────────────── timeline ──*/

/**
 * The client's life so far, and how much of the term is left.
 *
 * Dates alone do not answer "how long have they had this" or "how far through
 * are they" — the gaps between them do, so the gaps are what this shows.
 */
export function Timeline({ points, progress }) {
  return (
    <div className="p-5">
      <div className="relative ps-6">
        {/* A dotted spine, so the steps read as one run rather than a list. */}
        <div className="absolute start-[7px] top-2 bottom-2 border-s border-dotted"
             style={{ borderColor: 'var(--border)' }} />

        {points.map((p, i) => (
          <div key={i} className="relative pb-5 last:pb-0">
            <div className="absolute start-[-22px] top-1 w-3.5 h-3.5 rounded-full border-2"
                 style={{
                   background: p.done ? p.colour ?? 'var(--primary)' : 'var(--card)',
                   borderColor: p.done ? p.colour ?? 'var(--primary)' : 'var(--border)',
                 }} />
            <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>{p.label}</p>
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{p.value}</p>
            {p.note && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{p.note}</p>}
          </div>
        ))}
      </div>

      {progress && (
        <div className="mt-4">
          <div className="flex justify-between text-[length:calc(12.5px*var(--fz))] mb-1.5">
            <span style={{ color: 'var(--text3)' }}>{progress.label}</span>
            <span className="font-mono" style={{ color: 'var(--text2)' }}>{progress.right}</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg3)' }}>
            <div className="h-full rounded-full transition-all"
                 style={{
                   width: `${Math.max(0, Math.min(100, progress.percent))}%`,
                   background: progress.percent > 90 ? 'var(--danger)'
                             : progress.percent > 75 ? 'var(--warning)' : 'var(--success)',
                 }} />
          </div>
        </div>
      )}
    </div>
  )
}
