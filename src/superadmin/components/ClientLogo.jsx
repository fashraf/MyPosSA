import { useEffect, useState } from 'react'
import { authedImage } from '../../lib/api'
import { clientLogoUrl } from '../services'

/** The client's own logo (uploaded in their POS), or their initials; "Powered by Nazad" beneath, 8.5px. */
export default function ClientLogo({ id, name, size = 32, powered = true }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let on = true; if (id) authedImage(clientLogoUrl(id)).then((u) => on && setSrc(u)); return () => { on = false } }, [id])
  const initials = (name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className="inline-flex flex-col items-center shrink-0" style={{ minWidth: size }}>
      <span className="grid place-items-center rounded-lg overflow-hidden border" style={{ width: size, height: size, background: 'var(--card)', borderColor: 'var(--border)' }}>
        {src ? <img src={src} alt="" className="w-full h-full object-contain" /> : <span className="text-[length:calc(11px*var(--fz))] font-semibold" style={{ color: 'var(--text2)' }}>{initials}</span>}
      </span>
      {powered && <span className="mt-0.5 whitespace-nowrap leading-none" style={{ fontSize: '8.5px', color: 'var(--text3)' }}>Powered by Nazad</span>}
    </span>
  )
}
