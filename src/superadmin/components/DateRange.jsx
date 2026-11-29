import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'

const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

const monthStart = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
}

/* Presets resolve to real dates here, so every screen filters the same way and
   "last 7 days" cannot mean something different on two pages. */
export const PRESETS = [
  { key: 'today', label: 'Today', from: () => day(0), to: () => day(0) },
  { key: 'yesterday', label: 'Yesterday', from: () => day(-1), to: () => day(-1) },
  { key: '7d', label: 'Last 7 days', from: () => day(-6), to: () => day(0) },
  { key: '30d', label: 'Last 30 days', from: () => day(-29), to: () => day(0) },
  { key: 'month', label: 'This month', from: monthStart, to: () => day(0) },
  { key: '90d', label: 'Last 90 days', from: () => day(-89), to: () => day(0) },
  { key: '12m', label: 'Last 12 months', from: () => day(-364), to: () => day(0) },
  { key: 'custom', label: 'Custom range' },
]

export const resolveRange = (key, from, to) => {
  if (key === 'custom') return { from, to }
  const p = PRESETS.find((x) => x.key === key) ?? PRESETS[3]
  return { from: p.from(), to: p.to() }
}

/**
 * One date control for the whole console.
 *
 * Presets first, because nobody picks two dates to mean "last 7 days", and a
 * custom range behind them for the times they do. The resolved dates are shown
 * under the label so a preset is never ambiguous about which days it covers.
 */
export default function DateRange({ value, from, to, onChange, label = 'Period' }) {
  const [open, setOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(from ?? day(-29))
  const [draftTo, setDraftTo] = useState(to ?? day(0))
  const box = useRef(null)

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  const current = PRESETS.find((p) => p.key === value) ?? PRESETS[3]
  const resolved = resolveRange(value, from, to)

  const pick = (key) => {
    if (key === 'custom') { onChange(key, draftFrom, draftTo); return }
    const r = resolveRange(key)
    onChange(key, r.from, r.to)
    setOpen(false)
  }

  /* A range that runs backwards would silently return nothing. */
  const backwards = draftFrom > draftTo

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)}
              title={`${resolved.from} to ${resolved.to}`}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
              style={{ background: 'var(--bg2)', color: 'var(--text)',
                       borderColor: open ? 'var(--primary)' : 'var(--border)' }}>
        <CalendarDays className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
        <span className="text-start">
          <span className="block">{label ? `${label}: ` : ''}{current.label}</span>
          {value !== 'today' && value !== 'yesterday' && (
            <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
              {resolved.from} → {resolved.to}
            </span>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 end-0 rounded-xl border overflow-hidden"
             style={{ background: 'var(--card)', borderColor: 'var(--border)',
                      boxShadow: 'var(--shadow-md)', width: 250 }}>
          {PRESETS.filter((p) => p.key !== 'custom').map((p) => (
            <button key={p.key} onClick={() => pick(p.key)}
                    className="w-full px-3.5 py-2 text-start flex items-center justify-between gap-2 text-[length:calc(12.5px*var(--fz))]"
                    style={{ background: p.key === value ? 'var(--primary-light)' : 'transparent',
                             color: p.key === value ? 'var(--primary)' : 'var(--text)' }}>
              {p.label}
              <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                {p.from() === p.to() ? p.from().slice(5) : `${p.from().slice(5)}→${p.to().slice(5)}`}
              </span>
            </button>
          ))}

          <div className="px-3.5 py-3 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
               style={{ color: 'var(--text3)' }}>Custom range</p>

            <div className="flex items-center gap-2">
              <input type="date" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)}
                     className="flex-1 px-2 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                     style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>to</span>
              <input type="date" value={draftTo} onChange={(e) => setDraftTo(e.target.value)}
                     className="flex-1 px-2 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                     style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            </div>

            {backwards && (
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>
                The first date is after the second.
              </p>
            )}

            <button onClick={() => { onChange('custom', draftFrom, draftTo); setOpen(false) }}
                    disabled={backwards}
                    className="w-full py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
