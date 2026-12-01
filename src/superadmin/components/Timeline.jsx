import { Check } from 'lucide-react'

/**
 * The client's journey, left to right.
 *
 * Registration, activation, first login, last renewal, expiry — with the gap
 * between each. Dates alone do not answer "how long did they take to start
 * using it", and that gap is the interesting part.
 */
export default function HorizontalTimeline({ points, compact = false }) {
  const fs = compact ? 'text-[length:calc(11.5px*var(--fz))]' : 'text-[length:calc(12.5px*var(--fz))]'
  return (
    <div className="flex items-start overflow-x-auto pb-1">
      {points.map((p, i) => (
        <div key={p.label} className="flex items-start shrink-0" style={{ minWidth: 0 }}>
          <div className={`flex flex-col items-center ${compact ? 'px-2' : 'px-3'}`} style={{ minWidth: compact ? 92 : 118 }}>
            <span className={`${compact ? 'w-4 h-4' : 'w-6 h-6'} rounded-full grid place-items-center shrink-0 border-2`}
                  style={{
                    background: p.done ? (p.tone ?? 'var(--primary)') : 'var(--card)',
                    borderColor: p.done ? (p.tone ?? 'var(--primary)') : 'var(--border)',
                  }}>
              {p.done && <Check className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} style={{ color: '#fff' }} />}
            </span>

            <p className={`${fs} font-medium ${compact ? 'mt-1' : 'mt-2'} text-center`}
               style={{ color: p.done ? 'var(--text)' : 'var(--text3)' }}>{p.label}</p>
            <p className={`${fs} text-center`} style={{ color: 'var(--text2)' }}>{p.value}</p>
            {p.note && (
              <p className={`${fs} text-center`} style={{ color: 'var(--text3)' }}>{p.note}</p>
            )}
          </div>

          {/* The gap between two points, written on the line that joins them. */}
          {i < points.length - 1 && (
            <div className={`flex flex-col items-center ${compact ? 'pt-2' : 'pt-3'}`} style={{ width: compact ? 48 : 72 }}>
              <span className="w-full border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
              {points[i + 1].gap && (
                <span className={`${fs} mt-1`} style={{ color: 'var(--text3)' }}>
                  {points[i + 1].gap}
                </span>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
