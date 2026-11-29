import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'

/**
 * A dropdown you can type into.
 *
 * A plain select over 248 clients is unusable — you scroll looking for a name
 * you already know. This filters as you type and keeps the keyboard working:
 * arrows move, Enter picks, Escape closes.
 */
export default function SearchSelect({
  value, onChange, options, placeholder = 'Select', label, clearable = true,
  emptyLabel = 'No matches', icon: Icon,
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const box = useRef(null)
  const input = useRef(null)

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return options
    return options.filter((o) =>
      o.label.toLowerCase().includes(n) || String(o.sub ?? '').toLowerCase().includes(n))
  }, [options, q])

  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  useEffect(() => { if (open) input.current?.focus(); setCursor(0) }, [open])

  const pick = (o) => { onChange(o.value); setOpen(false); setQ('') }

  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(shown.length - 1, c + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)) }
    if (e.key === 'Enter' && shown[cursor]) { e.preventDefault(); pick(shown[cursor]) }
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="relative" ref={box}>
      {label && (
        <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest block mb-1"
              style={{ color: 'var(--text3)' }}>{label}</span>
      )}

      <button type="button" onClick={() => setOpen(!open)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
              style={{ background: 'var(--bg2)', borderColor: open ? 'var(--primary)' : 'var(--border)',
                       color: selected ? 'var(--text)' : 'var(--text3)' }}>
        {Icon && <Icon className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />}
        <span className="flex-1 text-start truncate">{selected?.label ?? placeholder}</span>

        {clearable && selected && (
          <span role="button" tabIndex={0}
                onClick={(e) => { e.stopPropagation(); onChange(null) }}
                onKeyDown={(e) => e.key === 'Enter' && (e.stopPropagation(), onChange(null))}
                className="shrink-0" style={{ color: 'var(--text3)' }} aria-label="Clear">
            <X className="w-3.5 h-3.5" />
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 inset-x-0 rounded-lg border overflow-hidden"
             style={{ background: 'var(--card)', borderColor: 'var(--border)',
                      boxShadow: 'var(--shadow-md)' }}>
          <div className="flex items-center gap-2 px-3 py-2"
               style={{ borderBottom: '1px solid var(--border)' }}>
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key}
                   placeholder="Type to filter"
                   className="w-full bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]"
                   style={{ color: 'var(--text)' }} />
          </div>

          <div className="max-h-[260px] overflow-y-auto">
            {shown.map((o, i) => (
              <button key={o.value} type="button" onClick={() => pick(o)}
                      onMouseEnter={() => setCursor(i)}
                      className="w-full px-3 py-2 text-start flex items-center gap-2"
                      style={{ background: i === cursor ? 'var(--bg2)' : 'transparent' }}>
                <span className="w-3.5 shrink-0">
                  {o.value === value && <Check className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>{o.label}</span>
                  {o.sub && (
                    <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{o.sub}</span>
                  )}
                </span>
              </button>
            ))}

            {shown.length === 0 && (
              <p className="px-3 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{emptyLabel}</p>
            )}
          </div>

          {options.length > 12 && (
            <p className="px-3 py-1.5 text-[length:calc(12.5px*var(--fz))]"
               style={{ borderTop: '1px solid var(--border)', color: 'var(--text3)' }}>
              {shown.length} of {options.length}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
