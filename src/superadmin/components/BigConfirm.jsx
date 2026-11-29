import { useState } from 'react'
import { AlertTriangle, ArrowRight, Ban, Check, Database, MessageSquare, X } from 'lucide-react'
import SearchSelect from './SearchSelect'
import HorizontalTimeline from './Timeline'

/**
 * A confirmation for something that changes a customer's day.
 *
 * Four fifths of the screen, because the point is not to ask "are you sure" —
 * it is to show what the action will do, to whom, and what survives it. A
 * dialog small enough to skim is a dialog people skim.
 */
export default function BigConfirm({
  title, subtitle, danger, requireReason = true, confirmLabel = 'Confirm',
  facts = [], disables = [], remains = [], timeline, warnings = [],
  reasons, onCancel, onConfirm,
}) {
  const [reasonCode, setReasonCode] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const go = async () => {
    setBusy(true); setError('')
    const chosen = reasons ? reasons.find((r) => r.value === reasonCode)?.label : null
    try { await onConfirm(chosen ? `${chosen}${reason ? ` — ${reason}` : ''}` : reason) }
    catch (e) { setError(e.message); setBusy(false) }
  }

  const accent = danger ? 'var(--danger)' : 'var(--primary)'

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.55)' }} onClick={onCancel}>
      <div className="rounded-2xl border flex flex-col overflow-hidden"
           onClick={(e) => e.stopPropagation()}
           style={{ width: 'min(76vw, 1040px)', maxHeight: '82vh', background: 'var(--card)',
                    borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>

        <header className="px-5 py-3 flex items-start justify-between gap-3 shrink-0"
                style={{ borderBottom: `2px solid ${accent}`, background: 'var(--bg2)' }}>
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-xl grid place-items-center shrink-0"
                  style={{ background: danger ? 'var(--danger-light)' : 'var(--primary-light)' }}>
              {danger ? <Ban className="w-4 h-4" style={{ color: accent }} />
                      : <Check className="w-4 h-4" style={{ color: accent }} />}
            </span>
            <div>
              <h2 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                  style={{ color: accent }}>{title}</h2>
              {subtitle && (
                <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{subtitle}</p>
              )}
            </div>
          </div>

          <button onClick={onCancel} className="w-9 h-9 rounded-lg grid place-items-center shrink-0"
                  style={{ color: 'var(--text3)' }} title="Cancel" aria-label="Cancel">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {warnings.length > 0 && (
            <div className="rounded-xl border px-3.5 py-2.5"
                 style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
              {warnings.map((w) => (
                <p key={w} className="text-[length:calc(12.5px*var(--fz))] flex items-start gap-2"
                   style={{ color: 'var(--warning)' }}>
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {w}
                </p>
              ))}
            </div>
          )}

          {facts.length > 0 && (
            <section>
              <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-3"
                  style={{ color: 'var(--text3)' }}>Where this client stands</h3>
              {/* Four across, one row. Six cards wrapped onto two rows read as
                  a pile; four read as a summary. */}
              <div className="grid gap-2"
                   style={{ gridTemplateColumns: `repeat(${Math.min(4, facts.length)}, minmax(0, 1fr))` }}>
                {facts.map((f) => (
                  <div key={f.label} className="rounded-xl border px-3 py-2"
                       style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                borderInlineStart: `2px solid ${f.tone ?? 'var(--border)'}` }}>
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{f.label}</p>
                    <p className="font-mono text-[length:calc(12.5px*var(--fz))] font-bold mt-1"
                       style={{ color: f.tone ?? 'var(--text)' }}>{f.value}</p>
                    {f.note && <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{f.note}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {timeline && (
            <section>
              <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
                  style={{ color: 'var(--text3)' }}>Their journey so far</h3>
              <div className="rounded-xl border px-3 py-2.5"
                   style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
                <HorizontalTimeline points={timeline} />
              </div>
            </section>
          )}

          {/* What stops and what survives, side by side. Shown together because
              the fear is always "do we lose their data", and the answer is
              visible rather than assumed. */}
          {(disables.length > 0 || remains.length > 0) && (
            <section className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
              {disables.length > 0 && (
                <div className="rounded-xl border px-3.5 py-3"
                     style={{ background: 'var(--danger-light)', borderColor: 'var(--danger)' }}>
                  <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5"
                      style={{ color: 'var(--danger)' }}>
                    <Ban className="w-4 h-4" /> What stops working
                  </h3>
                  <ul className="space-y-1">
                    {disables.map((d) => (
                      <li key={d} className="text-[length:calc(12.5px*var(--fz))] flex items-start gap-2"
                          style={{ color: 'var(--danger)' }}>
                        <ArrowRight className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {d}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {remains.length > 0 && (
                <div className="rounded-xl border px-3.5 py-3"
                     style={{ background: 'var(--success-light)', borderColor: 'var(--success)' }}>
                  <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5"
                      style={{ color: 'var(--success)' }}>
                    <Database className="w-4 h-4" /> What is kept
                  </h3>
                  <ul className="space-y-1">
                    {remains.map((r) => (
                      <li key={r} className="text-[length:calc(12.5px*var(--fz))] flex items-start gap-2"
                          style={{ color: 'var(--success)' }}>
                        <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {requireReason && (
            <section className="grid gap-4"
                     style={{ gridTemplateColumns: reasons ? 'minmax(0,1fr) minmax(0,1fr)' : '1fr' }}>
              {reasons && (
                <div>
                  <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                        style={{ color: 'var(--text3)' }}>
                    Reason <span style={{ color: 'var(--danger)' }}>*</span>
                  </span>
                  <div className="mt-1">
                    {/* Chosen from a list, so "how many did we lose to
                        non-payment" is answerable later. Free text alone
                        cannot be counted. */}
                    <SearchSelect value={reasonCode} onChange={setReasonCode}
                                  options={reasons} placeholder="Choose a reason"
                                  icon={MessageSquare} clearable={false} />
                  </div>
                </div>
              )}

              <label className="block">
                <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                      style={{ color: 'var(--text3)' }}>
                  Comment {!reasons && <span style={{ color: 'var(--danger)' }}>*</span>}
                </span>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
                          placeholder={reasons ? 'Anything worth adding' : 'Why is this being done?'}
                          className="w-full mt-1 px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] outline-none"
                          style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                   color: 'var(--text)' }} />
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Recorded in the audit log against your account, with a timestamp.
                </span>
              </label>
            </section>
          )}

          {error && (
            <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
              <AlertTriangle className="w-4 h-4" /> {error}
            </p>
          )}
        </div>

        <footer className="px-5 py-3 flex items-center justify-between gap-3 shrink-0"
                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
            {requireReason && (reasons ? !reasonCode : !reason.trim())
              ? 'A reason is required before this can be confirmed.'
              : 'This takes effect immediately.'}
          </p>

          <div className="flex gap-2">
            <button onClick={onCancel} disabled={busy}
                    className="px-4 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--text)' }}>
              Cancel
            </button>
            <button onClick={go} disabled={busy || (requireReason && (reasons ? !reasonCode : !reason.trim()))}
                    className="px-4 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                    style={{ background: accent, borderColor: accent, color: '#fff' }}>
              {busy ? 'Working…' : confirmLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
