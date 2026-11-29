import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bell, Check, Info, XCircle } from 'lucide-react'
import { ago, when } from '../lib'

const KIND = {
  error:   { icon: XCircle, colour: 'var(--danger)', tint: 'var(--danger-light)', rank: 0, label: 'Critical' },
  warning: { icon: AlertTriangle, colour: 'var(--warning)', tint: 'var(--warning-light)', rank: 1, label: 'Needs attention' },
  info:    { icon: Info, colour: 'var(--cyan)', tint: 'var(--cyan-light)', rank: 2, label: 'For information' },
}

/**
 * The alert panel.
 *
 * Grouped by severity with the worst first, because an outage read after four
 * renewal reminders has already waited too long. Unread is marked per item and
 * counted per group, so a quiet group can be skipped without opening it.
 */
export default function NotificationBell({ items = [], onRead }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState(() => new Set())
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

  const unread = items.filter((n) => !read.has(n.id))

  const groups = useMemo(() => {
    const by = {}
    for (const n of items) (by[n.kind] ??= []).push(n)

    return Object.entries(by)
      .sort(([a], [b]) => (KIND[a]?.rank ?? 9) - (KIND[b]?.rank ?? 9))
      .map(([kind, list]) => ({
        kind,
        /* Newest first inside a group: two of the same severity are ordered by
           which happened most recently. */
        list: list.slice().sort((x, y) => new Date(y.at) - new Date(x.at)),
        unread: list.filter((n) => !read.has(n.id)).length,
      }))
  }, [items, read])

  const markAll = () => {
    setRead(new Set(items.map((n) => n.id)))
    onRead?.()
  }

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)}
              className="w-9 h-9 rounded-lg grid place-items-center relative"
              style={{ color: 'var(--text2)' }}
              title={unread.length ? `${unread.length} unread alerts` : 'Alerts'}
              aria-label="Alerts">
        <Bell className="w-4 h-4" />
        {unread.length > 0 && (
          <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full grid place-items-center font-mono text-[length:calc(12.5px*var(--fz))] leading-none"
                style={{ background: unread.some((n) => n.kind === 'error')
                           ? 'var(--danger)' : 'var(--warning)', color: '#fff', fontSize: 9 }}>
            {unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-11 w-[400px] rounded-xl border overflow-hidden z-50"
             style={{ background: 'var(--card)', borderColor: 'var(--border)',
                      boxShadow: 'var(--shadow-md)' }}>
          <div className="px-4 py-3 flex items-center justify-between"
               style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest" style={{ color: 'var(--text)' }}>
              Alerts
            </p>
            {unread.length > 0 && (
              <button onClick={markAll} className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1 hover:underline"
                      style={{ color: 'var(--primary)' }} title="Mark everything as read">
                <Check className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto">
            {groups.map(({ kind, list, unread: n }) => {
              const { icon: Icon, colour, tint, label } = KIND[kind] ?? KIND.info

              return (
                <div key={kind}>
                  <div className="px-4 py-2 flex items-center justify-between sticky top-0"
                       style={{ background: tint, borderBottom: `1px solid ${colour}` }}>
                    <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest flex items-center gap-1.5"
                          style={{ color: colour }}>
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </span>
                    <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: colour }}>
                      {n > 0 ? `${n} unread of ${list.length}` : `${list.length}`}
                    </span>
                  </div>

                  {list.map((a) => {
                    const isUnread = !read.has(a.id)

                    return (
                      <button key={a.id}
                              onClick={() => {
                                setRead((r) => new Set(r).add(a.id))
                                setOpen(false)
                                if (a.clientId) navigate(`/superadmin/clients/${a.clientId}`)
                              }}
                              className="w-full px-4 py-2.5 text-start flex items-start gap-2.5"
                              style={{ borderBottom: '1px solid var(--border)',
                                       background: isUnread ? 'transparent' : 'var(--bg2)' }}>
                        <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                              style={{ background: isUnread ? colour : 'transparent' }}
                              title={isUnread ? 'Unread' : 'Read'} />

                        <span className="flex-1 min-w-0">
                          <span className="block text-[length:calc(12.5px*var(--fz))] truncate"
                                style={{ color: 'var(--text)', fontWeight: isUnread ? 600 : 400 }}>
                            {a.title}
                          </span>
                          <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                            {a.body}
                          </span>
                          <span className="block text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}
                                title={when(a.at)}>
                            {a.clientName ? `${a.clientName} · ` : ''}{ago(a.at)} ago
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              )
            })}

            {items.length === 0 && (
              <p className="px-4 py-8 text-center text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                Nothing needs attention.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
