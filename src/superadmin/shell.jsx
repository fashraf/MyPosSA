import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Type } from 'lucide-react'
import { lastFetched, onFetched, refreshAll } from './fresh'
import { APP_VERSION } from '../lib/env'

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
            title="Figures are read when a page opens. Press Refresh to read them again.">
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

const SIZES = [12, 12.5, 13, 13.5, 14, 14.5, 15, 16, 17, 18]
/** A− / A+ text size, remembered on this device. Default 13.5px. */
export function FontSize() {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState(() => { try { return Number(localStorage.getItem('ayn.fs2')) || 13.5 } catch { return 13.5 } })
  const box = useRef(null)
  useEffect(() => {
    document.documentElement.style.setProperty('--fz', String(size / 12.5))
    try { localStorage.setItem('ayn.fs2', String(size)); localStorage.setItem('ayn.fz2', String(size / 12.5)) } catch { /* private mode */ }
  }, [size])
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [])
  const step = (d) => setSize((s) => SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(s) + d))] ?? 13.5)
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
          <button onClick={() => setSize(13.5)} className="mt-2 w-full text-[length:calc(11.5px*var(--fz))] underline" style={{ color: 'var(--text3)' }}>Reset to 13.5px</button>
        </div>
      )}
    </div>
  )
}

/**
 * Page footer: Nazad's small mark, "Powered by Nazad" and the Ayn / API versions on one line (left), made in KSA (right).
 * Also watches for a newer Ayn upload and offers a reload, so an open tab never keeps running old code.
 */
export function MadeIn() {
  const [api, setApi] = useState(null)
  const fresh = useNewVersion()
  useEffect(() => { fetch('/health', { cache: 'no-store' }).then((r) => r.json()).then((d) => setApi(d.version)).catch(() => {}) }, [])
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 pt-1">
      <a href="https://nazadapp.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 whitespace-nowrap"
         title="Powered by Nazad · Proudly made in KSA · Riyadh">
        <img src="/nazad-mark.svg" alt="Nazad" className="rounded-md" style={{ width: 22, height: 22, maxWidth: 60 }} />
        <span className="text-[length:calc(11.5px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>Powered by Nazad</span>
        <span className="text-[length:calc(11px*var(--fz))] tabular-nums" style={{ color: 'var(--text3)' }}>· Ayn v{APP_VERSION}{api ? ` · API v${api}` : ''}</span>
      </a>
      {fresh && (
        <button onClick={() => window.location.reload()} className="h-7 px-3 rounded-lg text-[length:calc(12px*var(--fz))] font-semibold"
                style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }} data-testid="ayn-new-version">
          A new version of Ayn is live — reload
        </button>
      )}
      <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>Proudly made in KSA · Riyadh</span>
    </footer>
  )
}

/** True when the server has a newer build than the one running in this tab (checked every minute and on focus). */
function useNewVersion() {
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    const mine = [...document.scripts].map((x) => x.src.match(/assets\/index-[\w-]+\.js/)?.[0]).find(Boolean)
    if (!mine) return undefined
    let stop = false
    const check = async () => {
      if (stop || document.visibilityState === 'hidden') return
      try {
        const html = await (await fetch(`./index.html?t=${Date.now()}`, { cache: 'no-store' })).text()
        const live = html.match(/assets\/index-[\w-]+\.js/)?.[0]
        if (live && live !== mine) setFresh(true)
      } catch { /* offline: try again later */ }
    }
    const timer = setInterval(check, 60000)
    window.addEventListener('focus', check)
    void check()
    return () => { stop = true; clearInterval(timer); window.removeEventListener('focus', check) }
  }, [])
  return fresh
}
