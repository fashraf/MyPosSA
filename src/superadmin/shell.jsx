import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Type } from 'lucide-react'
import { lastFetched, onFetched, refreshAll } from './fresh'

const pad = (n) => String(n).padStart(2, '0')
const stampOf = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
const agoOf = (d) => {
  const s = Math.max(0, Math.round((Date.now() - d) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  return `${Math.floor(s / 3600)} h ago`
}

/** "Last fetched 29.11.26 10:41:07 · 2 min ago" and a Refresh button. Refresh re-reads every panel silently. */
export function FreshBar() {
  const [at, setAt] = useState(lastFetched())
  const [, tick] = useState(0)
  const [spin, setSpin] = useState(false)
  useEffect(() => onFetched((d) => { setAt(d); setSpin(false) }), [])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t) }, [])
  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="hidden md:inline text-[length:calc(11.5px*var(--fz))] tabular-nums whitespace-nowrap" style={{ color: 'var(--text3)' }}
            title="Figures update by themselves every minute without reloading the page">
        {at ? <>Last fetched {stampOf(at)} · {agoOf(at)}</> : 'Fetching…'}
      </span>
      <button onClick={() => { setSpin(true); refreshAll(); setTimeout(() => setSpin(false), 4000) }}
              className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12px*var(--fz))]"
              style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }} title="Fetch the latest figures now">
        <RefreshCw className={`w-3.5 h-3.5 ${spin ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">Refresh</span>
      </button>
    </div>
  )
}

const SIZES = [12.5, 13.5, 14.5, 15.5, 16.5, 18]
/** A− / A+ text size, remembered on this device. Default 14.5px. */
export function FontSize() {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState(() => { try { return Number(localStorage.getItem('ayn.fs')) || 14.5 } catch { return 14.5 } })
  const box = useRef(null)
  useEffect(() => {
    document.documentElement.style.setProperty('--fz', String(size / 12.5))
    try { localStorage.setItem('ayn.fs', String(size)); localStorage.setItem('ayn.fz', String(size / 12.5)) } catch { /* private mode */ }
  }, [size])
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [])
  const step = (d) => setSize((s) => SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(s) + d))] ?? 14.5)
  const btn = 'h-8 min-w-8 px-2 rounded-lg border grid place-items-center font-semibold'
  const st = { borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text)' }
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} className="w-9 h-9 rounded-lg grid place-items-center" style={{ color: 'var(--text2)' }} title="Text size" aria-label="Text size">
        <Type className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute end-0 top-11 z-50 rounded-xl border p-3 w-56" style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
          <p className="text-[length:calc(11px*var(--fz))] uppercase tracking-wider font-medium mb-2" style={{ color: 'var(--text3)' }}>Text size</p>
          <div className="flex items-center gap-2">
            <button className={btn} style={st} onClick={() => step(-1)} aria-label="Smaller">A−</button>
            <span className="flex-1 text-center tabular-nums" style={{ color: 'var(--text)' }}>{size}px</span>
            <button className={btn} style={st} onClick={() => step(1)} aria-label="Larger">A+</button>
          </div>
          <div className="mt-2 flex gap-1">
            {SIZES.map((s) => (
              <button key={s} onClick={() => setSize(s)} className="flex-1 h-6 rounded-md text-[length:calc(10.5px*var(--fz))] tabular-nums"
                      style={{ background: s === size ? 'var(--primary)' : 'var(--bg3)', color: s === size ? 'var(--primary-fg)' : 'var(--text2)' }}>{s}</button>
            ))}
          </div>
          <button onClick={() => setSize(14.5)} className="mt-2 w-full text-[length:calc(11.5px*var(--fz))] underline" style={{ color: 'var(--text3)' }}>Reset to 14.5px</button>
        </div>
      )}
    </div>
  )
}

export function MadeIn() {
  return (
    <footer className="flex justify-end px-5 pb-3 pt-1">
      <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>Proudly made in KSA · Riyadh</span>
    </footer>
  )
}
