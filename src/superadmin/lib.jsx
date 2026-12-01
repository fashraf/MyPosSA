import { useCallback, useEffect, useState } from 'react'
import { markFetched, onRefresh } from './fresh'

/** One hook per panel, so each gets its own loading, error and retry. Re-reads silently: old data stays on screen. */
export function usePanel(fn, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null })

  const run = useCallback((silent = false) => {
    let alive = true
    if (!silent) setState((s) => ({ ...s, loading: s.data == null, error: null }))
    fn().then((data) => { if (alive) { setState({ loading: false, error: null, data }); markFetched() } })
        .catch((error) => alive && setState((s) => (silent && s.data != null ? s : { loading: false, error, data: null })))
    return () => { alive = false }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => run(), [run])
  useEffect(() => onRefresh(() => run(true)), [run])
  return { ...state, retry: () => run() }
}

export const sar = (h) => {
  const v = (h ?? 0) / 100
  if (v >= 1e6) return `SAR ${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `SAR ${Math.round(v / 1e3).toLocaleString()}K`
  return `SAR ${v.toLocaleString('en', { maximumFractionDigits: 0 })}`
}

export const sarExact = (h) =>
  `SAR ${((h ?? 0) / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const num = (n) => (n ?? 0).toLocaleString('en')

/** "just now", "12 min ago", "3 h ago", "2 d ago". Never negative: a time slightly ahead of this computer's clock
   (the two clocks differ) reads as "just now", not "-3609 sec ago". */
export const ago = (iso) => {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

export const when = (iso) =>
  iso ? new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export const onDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

/**
 * A usage meter.
 *
 * An unlimited plan shows no bar rather than a full one — a filled bar for
 * Enterprise would suggest a ceiling they have not got.
 */
export function Meter({ label, used, limit, percent, previous, format = num }) {
  const unlimited = limit == null

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text2)' }}>{label}</span>
        <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
        <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>
          {format(used)}{unlimited ? '' : ` / ${format(limit)}`}
        </span>
        {!unlimited && (
          <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0 w-10 text-right"
                style={{ color: percent >= 90 ? 'var(--danger)' : percent >= 75 ? 'var(--warning)' : 'var(--text3)' }}>
            {percent}%
          </span>
        )}
      </div>

      {unlimited ? (
        <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>No limit on this plan</p>
      ) : (
        <>
          <div className="h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ background: 'var(--bg3)' }}>
            <div className="h-full rounded-full"
                 style={{ width: `${Math.min(100, percent)}%`,
                          background: percent >= 90 ? 'var(--danger)'
                                    : percent >= 75 ? 'var(--warning)' : 'var(--primary)' }} />
          </div>
          {previous != null && (
            <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
              {format(previous)} last month
            </p>
          )}
        </>
      )}
    </div>
  )
}

/**
 * A sensitive action, confirmed and stated.
 *
 * The reason is required and travels into the audit row, because "who
 * suspended this client and why" is asked long after anyone remembers.
 */
export function ConfirmDialog({
  title, body, consequences = [], requireReason = false, confirmLabel = 'Confirm',
  danger = false, onCancel, onConfirm,
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const go = async () => {
    setBusy(true); setError('')
    try { await onConfirm(reason) }
    catch (e) { setError(e.message); setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(4,9,18,.66)' }} onClick={onCancel}>
      <div className="rounded-2xl border w-full max-w-md" onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
        <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
              style={{ color: danger ? 'var(--danger)' : 'var(--text)' }}>{title}</h3>
        </div>

        <div className="px-4 py-3.5 space-y-3">
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{body}</p>

          {consequences.length > 0 && (
            <ul className="space-y-0.5">
              {consequences.map((c) => (
                <li key={c} className="text-[length:calc(12.5px*var(--fz))] flex items-start gap-2" style={{ color: 'var(--text2)' }}>
                  <span className="mt-1.5 w-1 h-1 rounded-full shrink-0" style={{ background: 'var(--text3)' }} />
                  {c}
                </li>
              ))}
            </ul>
          )}

          {requireReason && (
            <label className="block">
              <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                    style={{ color: 'var(--text3)' }}>Reason <span style={{ color: 'var(--danger)' }}>*</span></span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
                        className="w-full mt-1 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                        style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                Recorded in the audit log against your account.
              </span>
            </label>
          )}

          {error && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>{error}</p>}
        </div>

        <div className="px-4 py-3 flex justify-end gap-2" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCancel} disabled={busy}
                  className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            Cancel
          </button>
          <button onClick={go} disabled={busy || (requireReason && !reason.trim())}
                  className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                  style={danger
                    ? { background: 'var(--danger)', borderColor: 'var(--danger)', color: '#fff' }
                    : { background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
