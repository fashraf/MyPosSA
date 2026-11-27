import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

/**
 * A value you will need to paste somewhere.
 *
 * Client ids, database names and invoice references are read off this console
 * and typed into a terminal or an email. Retyping `NAZAD_FAISALIAH` correctly
 * is a coin flip, so it is copied instead.
 */
export default function Copyable({ value, label, mono = true, className = '' }) {
  const [done, setDone] = useState(false)

  const copy = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(value)
      setDone(true)
      setTimeout(() => setDone(false), 1400)
    } catch {
      /* Clipboard access can be refused. Saying nothing would look like it
         worked, so the icon simply does not change. */
    }
  }

  return (
    <span className={`inline-flex items-center gap-1 group ${className}`}>
      <span className={mono ? 'font-mono' : undefined}>{label ?? value}</span>
      <button onClick={copy} title={done ? 'Copied' : `Copy ${value}`}
              aria-label={`Copy ${value}`}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
              style={{ color: done ? 'var(--success)' : 'var(--text3)' }}>
        {done ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      </button>
    </span>
  )
}
