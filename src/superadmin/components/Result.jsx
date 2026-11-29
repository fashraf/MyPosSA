import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react'
import Copyable from './Copyable'

/**
 * What happened, after the action.
 *
 * Shown in place rather than as a toast that fades: after a destructive change
 * the next question is always "what exactly did that do", and a message that
 * has already disappeared cannot answer it.
 */
export default function Result({ ok, title, detail, facts = [], audit, actions = [], onAgain }) {
  const accent = ok ? 'var(--success)' : 'var(--danger)'
  const Icon = ok ? CheckCircle2 : AlertTriangle

  return (
    <div className="rounded-2xl border overflow-hidden"
         style={{ background: 'var(--card)', borderColor: accent }}>
      <div className="px-5 py-4 flex items-start gap-3"
           style={{ background: ok ? 'var(--success-light)' : 'var(--danger-light)' }}>
        <Icon className="w-5 h-5 mt-0.5 shrink-0" style={{ color: accent }} />
        <div>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest" style={{ color: accent }}>
            {title}
          </p>
          {detail && <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text2)' }}>{detail}</p>}
        </div>
      </div>

      {facts.length > 0 && (
        <dl className="px-5 py-4 space-y-1.5">
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-2">
              <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
              <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
              <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {audit && (
        /* The audit reference, so the record can be found later without
           searching by time and hoping. */
        <p className="px-5 pb-4 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
          Recorded as <Copyable value={audit.id} />
          {audit.reason ? ` — “${audit.reason}”` : ''}
        </p>
      )}

      <div className="px-5 py-3 flex flex-wrap gap-2"
           style={{ borderTop: '1px solid var(--border)', background: 'var(--bg2)' }}>
        {actions.map((a) => (
          <Link key={a.label} to={a.to}
                className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            {a.label} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        ))}

        {onAgain && (
          <button onClick={onAgain}
                  className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
            <RotateCcw className="w-3.5 h-3.5" /> {ok ? 'Do another' : 'Try again'}
          </button>
        )}
      </div>
    </div>
  )
}
