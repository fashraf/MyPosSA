import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, X } from 'lucide-react'
import { clientService } from '../services'

const VISIBLE_MS = 15_000

/**
 * What happened while you were away.
 *
 * Appears once after sign-in and leaves on its own after fifteen seconds. It
 * sits at the bottom and covers nothing, because the point is to be noticed —
 * not to be dealt with before the page can be used.
 */
export default function MissedActivity() {
  const navigate = useNavigate()
  const [items, setItems] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const [remaining, setRemaining] = useState(VISIBLE_MS / 1000)

  useEffect(() => {
    let alive = true

    clientService.needingAttention()
      .then((rows) => {
        if (!alive) return

        /* Grouped by what it is, because "4 updates" is only useful if the
           next line says which four. */
        const clients = rows.filter((r) => r.priority !== 'high').length
        const alerts = rows.filter((r) => r.priority === 'high').length
        const expiring = rows.filter((r) => /expir/i.test(r.issue)).length

        const lines = [
          clients && [`${clients} client update${clients === 1 ? '' : 's'}`, '/superadmin/clients'],
          alerts && [`${alerts} new alert${alerts === 1 ? '' : 's'}`, '/superadmin/support'],
          expiring && [`${expiring} subscription${expiring === 1 ? '' : 's'} approaching expiry`,
                       '/superadmin/subscriptions/expiry'],
        ].filter(Boolean)

        if (lines.length) setItems({ total: clients + alerts + expiring, lines })
      })
      .catch(() => {})

    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!items) return
    const tick = setInterval(() => setRemaining((n) => Math.max(0, n - 1)), 1000)
    const go = setTimeout(() => setLeaving(true), VISIBLE_MS - 300)
    const gone = setTimeout(() => setItems(null), VISIBLE_MS)
    return () => { clearInterval(tick); clearTimeout(go); clearTimeout(gone) }
  }, [items])

  if (!items) return null

  return (
    <div className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto rounded-2xl border overflow-hidden transition-all duration-300"
           role="status"
           style={{
             background: 'var(--card)', borderColor: 'var(--border)',
             boxShadow: 'var(--shadow-md)', maxWidth: 560, width: '100%',
             opacity: leaving ? 0 : 1,
             transform: leaving ? 'translateY(8px)' : 'translateY(0)',
           }}>
        <div className="px-4 py-3 flex items-start gap-3">
          <span className="w-8 h-8 rounded-xl grid place-items-center shrink-0"
                style={{ background: 'var(--primary-light)' }}>
            <Bell className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </span>

          <div className="flex-1 min-w-0">
            <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>
              You have {items.total} update{items.total === 1 ? '' : 's'} since your last login
            </p>

            <ul className="mt-1 space-y-0.5">
              {items.lines.map(([label, to]) => (
                <li key={label}>
                  <button onClick={() => navigate(to)}
                          className="text-[length:calc(12.5px*var(--fz))] hover:underline text-start"
                          style={{ color: 'var(--text2)' }}>
                    — {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => navigate(items.lines[0][1])}
                    className="px-3 py-1.5 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              View <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button onClick={() => setItems(null)} title="Dismiss" aria-label="Dismiss"
                    className="w-8 h-8 rounded-lg grid place-items-center"
                    style={{ color: 'var(--text3)' }}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* A thin bar counting down, so it is clear this leaves on its own and
            nothing is being hidden. */}
        <div className="h-0.5" style={{ background: 'var(--bg3)' }}>
          <div className="h-full transition-all duration-1000 ease-linear"
               style={{ width: `${(remaining / (VISIBLE_MS / 1000)) * 100}%`,
                        background: 'var(--primary)' }} />
        </div>
      </div>
    </div>
  )
}
