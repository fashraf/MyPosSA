import { useEffect, useState } from 'react'
import { authedImage } from '../../lib/api'
import { clientLogoUrl } from '../services'

/** The client's own logo (uploaded in their POS), or two letters of its name. */
export default function ClientLogo({ id, name, size = 32 }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let on = true; if (id) authedImage(clientLogoUrl(id)).then((u) => on && setSrc(u)); return () => { on = false } }, [id])
  const words = (name ?? '?').trim().split(/\s+/)
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase()
  return (
    <span className="grid place-items-center rounded-lg overflow-hidden border shrink-0" style={{ width: size, height: size, background: 'var(--card)', borderColor: 'var(--border)' }}>
        {src ? <img src={src} alt="" className="w-full h-full object-contain" /> : <span className="text-[length:calc(11px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>{initials}</span>}
    </span>
  )
}

/** Logo, then the name with "Powered by Nazad" (8.5px) beneath it — how a client is shown everywhere in Ayn. */
const clip = (t, n = 12) => (t && t.length > n ? `${t.slice(0, n).trimEnd()}…` : t)
export function ClientBadge({ id, name, nameAr, size = 32, sub, nameClass = '' }) {
  const tip = [name, nameAr && nameAr !== name ? nameAr : null].filter(Boolean).join('\n')
  return (
    <span className="inline-flex items-center gap-2.5 min-w-0">
      <ClientLogo id={id} name={name} size={size} />
      <span className="min-w-0">
        <span className={`block whitespace-nowrap ${nameClass}`} style={{ color: 'var(--text)' }} title={tip}>{clip(name)}</span>
        <span className="block leading-none whitespace-nowrap" style={{ fontSize: '8.5px', color: 'var(--text3)' }}>Powered by Nazad</span>
        {sub && <span className="block mt-0.5">{sub}</span>}
      </span>
    </span>
  )
}
