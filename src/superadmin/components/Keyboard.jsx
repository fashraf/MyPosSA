import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Command, X } from 'lucide-react'

/*
  Shortcuts, for a console someone is in all day.
 
  Two-key sequences in the "go to" style rather than modifiers, because a
  console competes with the browser for every Ctrl and Alt combination and
  loses.
*/
export const SHORTCUTS = [
  { keys: ['/'], label: 'Search', hint: 'Jump to the search box' },
  { keys: ['g', 'o'], label: 'Overview', to: '/superadmin' },
  { keys: ['g', 'c'], label: 'Clients', to: '/superadmin/clients' },
  { keys: ['g', 'd'], label: 'POS devices', to: '/superadmin/platform/devices' },
  { keys: ['g', 'e'], label: 'Expiring subscriptions', to: '/superadmin/subscriptions/expiry' },
  { keys: ['g', 'r'], label: 'Revenue', to: '/superadmin/revenue' },
  { keys: ['g', 's'], label: 'Support', to: '/superadmin/support' },
  { keys: ['g', 'a'], label: 'Audit log', to: '/superadmin/audit' },
  { keys: ['g', 'm'], label: 'Maintenance', to: '/superadmin/maintenance' },
  { keys: ['?'], label: 'This list', hint: 'Show or hide the shortcuts' },
]

export function useShortcuts({ onSearch }) {
  const navigate = useNavigate()
  const [help, setHelp] = useState(false)
  const [pending, setPending] = useState(null)

  useEffect(() => {
    const onKey = (e) => {
      /* Never while typing. A shortcut that fires inside a search box makes
         the box unusable, which is the opposite of the point. */
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) {
        if (e.key === 'Escape') e.target.blur()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === '?') { e.preventDefault(); setHelp((h) => !h); return }
      if (e.key === 'Escape') { setHelp(false); setPending(null); return }
      if (e.key === '/') { e.preventDefault(); onSearch?.(); return }

      if (pending === 'g') {
        const match = SHORTCUTS.find((s) => s.keys[0] === 'g' && s.keys[1] === e.key)
        setPending(null)
        if (match?.to) { e.preventDefault(); navigate(match.to) }
        return
      }

      if (e.key === 'g') {
        setPending('g')
        /* The sequence expires, so a stray g does not silently arm the next
           keystroke minutes later. */
        setTimeout(() => setPending(null), 1500)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, onSearch, pending])

  return { help, setHelp, pending }
}

export function ShortcutHelp({ onClose }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.5)' }} onClick={onClose}>
      <div className="rounded-2xl border w-full max-w-md overflow-hidden"
           onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)',
                    boxShadow: 'var(--shadow-md)' }}>
        <div className="px-5 py-3 flex items-center justify-between"
             style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest flex items-center gap-1.5"
             style={{ color: 'var(--text)' }}>
            <Command className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} /> Keyboard shortcuts
          </p>
          <button onClick={onClose} style={{ color: 'var(--text3)' }} aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2">
          {SHORTCUTS.map((s) => (
            <div key={s.label} className="px-3 py-2 flex items-center gap-3">
              <span className="flex gap-1 shrink-0" style={{ width: 62 }}>
                {s.keys.map((k) => (
                  <kbd key={k} className="px-1.5 py-0.5 rounded-md border font-mono text-[length:calc(12.5px*var(--fz))]"
                       style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                color: 'var(--text2)' }}>{k}</kbd>
                ))}
              </span>
              <span className="text-[length:calc(12.5px*var(--fz))] flex-1" style={{ color: 'var(--text)' }}>{s.label}</span>
              {s.hint && (
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{s.hint}</span>
              )}
            </div>
          ))}
        </div>

        <p className="px-5 py-2.5 text-[length:calc(12.5px*var(--fz))]"
           style={{ borderTop: '1px solid var(--border)', color: 'var(--text3)' }}>
          Shortcuts are ignored while you are typing.
        </p>
      </div>
    </div>
  )
}

/** The "g" indicator, so a half-typed sequence is visible rather than puzzling. */
export function PendingKey({ pending }) {
  if (!pending) return null

  return (
    <div className="fixed bottom-4 start-4 z-50 px-3 py-2 rounded-xl border flex items-center gap-2"
         style={{ background: 'var(--card)', borderColor: 'var(--primary)',
                  boxShadow: 'var(--shadow-md)' }}>
      <kbd className="px-1.5 py-0.5 rounded-md border font-mono text-[length:calc(12.5px*var(--fz))]"
           style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--primary)' }}>
        {pending}
      </kbd>
      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
        then o · c · d · e · r · s · a · m
      </span>
    </div>
  )
}
