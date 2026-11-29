import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

const ToastContext = createContext(null)

const TONE = {
  success: [CheckCircle2, 'var(--success)', 'var(--success-light)'],
  error:   [XCircle, 'var(--danger)', 'var(--danger-light)'],
  warning: [AlertTriangle, 'var(--warning)', 'var(--warning-light)'],
  info:    [Info, 'var(--cyan)', 'var(--cyan-light)'],
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const push = useCallback((tone, title, body, action) => {
    const id = `${Date.now()}-${Math.random()}`
    setToasts((t) => [...t, { id, tone, title, body, action }])
    return id
  }, [])

  const api = {
    success: (t, b, a) => push('success', t, b, a),
    error: (t, b, a) => push('error', t, b, a),
    warning: (t, b, a) => push('warning', t, b, a),
    info: (t, b, a) => push('info', t, b, a),
    dismiss,
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[260] flex flex-col items-center gap-2 w-[400px] max-w-[calc(100vw-2rem)]">
        {toasts.map((t) => <Toast key={t.id} {...t} onDismiss={() => dismiss(t.id)} />)}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext) ?? {
  success: () => {}, error: () => {}, warning: () => {}, info: () => {}, dismiss: () => {},
}

function Toast({ tone, title, body, action, onDismiss }) {
  const [Icon, colour, background] = TONE[tone] ?? TONE.info

  /*
   * Errors stay until dismissed.
   *
   * A success can vanish — the thing it reports already happened. An error is
   * often the only trace of what went wrong, and taking it away after four
   * seconds loses it.
   */
  useEffect(() => {
    if (tone === 'error') return
    const t = setTimeout(onDismiss, 4500)
    return () => clearTimeout(t)
  }, [tone, onDismiss])

  return (
    <div className="rounded-xl border p-3.5 flex items-start gap-3 animate-fade-in"
         role={tone === 'error' ? 'alert' : 'status'}
         style={{ background: 'var(--card)', borderColor: colour, boxShadow: 'var(--shadow-md)' }}>
      <span className="w-7 h-7 rounded-lg grid place-items-center shrink-0" style={{ background }}>
        <Icon className="w-4 h-4" style={{ color: colour }} />
      </span>

      <div className="flex-1 min-w-0">
        <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>{title}</p>
        {body && <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{body}</p>}
        {action && (
          <button onClick={() => { action.onClick(); onDismiss() }}
                  className="text-[length:calc(12.5px*var(--fz))] font-medium mt-1.5 hover:underline"
                  style={{ color: colour }}>
            {action.label}
          </button>
        )}
      </div>

      <button onClick={onDismiss} className="shrink-0" style={{ color: 'var(--text3)' }}
              aria-label="Dismiss">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
