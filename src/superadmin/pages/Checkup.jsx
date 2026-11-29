import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronRight, Stethoscope, XCircle } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { usePanel } from '../lib'
import { Note, Segmented, stamp } from '../ayn'

const TONE = { pass: ['var(--success)', CheckCircle2, 'Fine'], warn: ['var(--warning)', AlertTriangle, 'Look at'], fail: ['var(--danger)', XCircle, 'Broken'] }

/** One page that answers "is anything wrong right now?" — every check, worst first, each linking to where to fix it. */
export default function Checkup() {
  const nav = useNavigate()
  const r = usePanel(() => observability.checkup(), [])
  const [show, setShow] = useState('problems')
  const d = r.data
  const groups = useMemo(() => {
    const rank = { fail: 0, warn: 1, pass: 2 }
    const list = (d?.checks ?? []).filter((c) => show === 'all' || c.status !== 'pass').sort((a, b) => rank[a.status] - rank[b.status])
    return Object.entries(list.reduce((g, c) => ((g[c.area] ??= []).push(c), g), {}))
  }, [d, show])
  const verdict = !d ? null : d.totals.fail ? ['fail', `${d.totals.fail} thing${d.totals.fail === 1 ? '' : 's'} broken`] : d.totals.warn ? ['warn', `${d.totals.warn} thing${d.totals.warn === 1 ? '' : 's'} to look at`] : ['pass', 'Everything is fine']
  return (
    <div className="space-y-4">
      <PageHeader icon={Stethoscope} title="Check-up" description="Server, databases, APIs, ZATCA, sessions, subscriptions, errors and administrators — checked in one go." />
      {r.error && <Note tone="bad" title="Could not run the check-up">{r.error.message}</Note>}
      {r.loading && !d && <div className="ayn-card p-8 text-center" style={{ color: 'var(--text3)' }}>Checking everything…</div>}
      {d && (
        <>
          <div className="ayn-card p-4 flex flex-wrap items-center gap-4">
            {(() => { const [c, I] = TONE[verdict[0]]; return <span className="w-12 h-12 rounded-2xl grid place-items-center" style={{ background: `color-mix(in srgb, ${c} 12%, transparent)`, color: c }}><I className="w-6 h-6" /></span> })()}
            <div className="flex-1 min-w-[180px]">
              <p className="text-[length:calc(18px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{verdict[1]}</p>
              <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Checked {stamp(d.at)}</p>
            </div>
            {['fail', 'warn', 'pass'].map((k) => (
              <div key={k} className="text-center px-3">
                <p className="text-[length:calc(20px*var(--fz))] font-semibold tabular-nums" style={{ color: TONE[k][0] }}>{d.totals[k]}</p>
                <p className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>{TONE[k][2]}</p>
              </div>
            ))}
            <Segmented value={show} onChange={setShow} options={[['problems', 'Problems only'], ['all', 'Every check']]} />
          </div>
          {groups.length === 0 && <Note tone="ok" title="Nothing needs attention">Every check passed.</Note>}
          {groups.map(([area, list]) => (
            <div key={area} className="ayn-card overflow-hidden">
              <p className="px-4 py-2.5 font-semibold border-b border-dotted" style={{ color: 'var(--text)', borderColor: 'var(--border2)' }}>{area}</p>
              {list.map((c, i) => {
                const [col, I] = TONE[c.status]
                return (
                  <button key={i} onClick={() => c.to && nav(c.to)} disabled={!c.to}
                          className="w-full flex items-start gap-3 px-4 py-3 text-start border-b border-dotted last:border-0 hover:bg-black/[.02]" style={{ borderColor: 'var(--border)' }}>
                    <I className="w-4 h-4 mt-0.5 shrink-0" style={{ color: col }} />
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium" style={{ color: 'var(--text)' }}>{c.name}</span>
                      <span className="block" style={{ color: 'var(--text2)' }}>{c.detail}</span>
                      {c.fix && c.status !== 'pass' && <span className="block mt-0.5 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>What to do: {c.fix}</span>}
                    </span>
                    {c.to && <ChevronRight className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--text3)' }} />}
                  </button>
                )
              })}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
