import { Construction } from 'lucide-react'
import { PageHeader } from '../components'


/**
 * A section the shell knows about and Phase 1 has not built.
 *
 * Named rather than hidden: a menu entry that silently goes nowhere reads as a
 * bug, and a page that says what it will hold reads as a plan.
 */
export default function Placeholder({ title, description, phase = 2, contents = [] }) {
  return (
    <div className="space-y-5">
      <PageHeader title={title} description={description} />

      <div className="rounded-xl border p-8 flex flex-col items-center gap-3 text-center"
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <Construction className="w-5 h-5" style={{ color: 'var(--text3)' }} />
        <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>
          Phase {phase}
        </p>
        <p className="text-[length:calc(12.5px*var(--fz))] max-w-md" style={{ color: 'var(--text3)' }}>
          Phase 1 is the shell and the platform overview. This section is next.
        </p>

        {contents.length > 0 && (
          <ul className="mt-2 space-y-1">
            {contents.map((c) => (
              <li key={c} className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>— {c}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
