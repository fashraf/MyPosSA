import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban, CheckCircle2, Download, FlaskConical, History, Play, RotateCcw,
  Settings2, ShieldCheck, SkipForward, XCircle,
} from 'lucide-react'
import { E2E_STEPS, adminService } from '../services/zatcaAdmin'
import { ENVIRONMENTS, IS_SIMULATED, MIN_REASON } from '../services/zatca'
import { Async, ChartCard, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import SearchSelect from '../components/SearchSelect'
import { num, usePanel, when } from '../lib'
import { useToast } from '../toast'
import { Confirm, SimulationBanner, ZATCA_NAV } from './Zatca'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const STATUS = {
  notRun:  { label: 'Not run', tone: 'var(--text3)', icon: Play },
  passed:  { label: 'Passed', tone: 'var(--success)', icon: CheckCircle2 },
  failed:  { label: 'Failed', tone: 'var(--danger)', icon: XCircle },
  blocked: { label: 'Blocked', tone: 'var(--warning)', icon: Ban },
  skipped: { label: 'Skipped', tone: 'var(--text3)', icon: SkipForward },
}

/**
 * Test Cases and QA (§17–§18).
 *
 * The brief asks for this to be functional rather than a checklist, and that
 * is the whole design constraint. A case either carries an assertion that
 * runs against the real code and records what actually happened, or it is
 * marked `blocked` with the reason it cannot run here. Nothing is ever
 * hardcoded green: a tick that was written by hand is worse than an amber
 * row that tells the truth, because the amber one gets fixed.
 *
 * Every result is also badged with whether it ran against the fixture. A
 * passing test under mocks proves the console's own logic, not ZATCA's
 * acceptance, and the two must never be read as the same thing.
 */
export function ZatcaQa() {
  const toast = useToast()
  const cases = usePanel(() => adminService.cases(), [])
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(null)
  const [progress, setProgress] = useState(null)
  const [cat, setCat] = useState('all')
  const [only, setOnly] = useState('all')
  const [open, setOpen] = useState(null)

  const all = cases.data ?? []
  const cats = useMemo(() => ['all', ...new Set(all.map((c) => c.cat))], [all])

  const rows = useMemo(() => all.filter((c) => {
    if (cat !== 'all' && c.cat !== cat) return false
    const st = results[c.id]?.status ?? 'notRun'
    if (only === 'failed') return st === 'failed'
    if (only === 'notRun') return st === 'notRun'
    return true
  }), [all, cat, only, results])

  const tally = useMemo(() => {
    const t = { total: all.length, passed: 0, failed: 0, blocked: 0, notRun: 0 }
    for (const c of all) {
      const st = results[c.id]?.status ?? 'notRun'
      t[st] = (t[st] ?? 0) + 1
    }
    return t
  }, [all, results])

  const run = async (ids) => {
    setRunning(ids.length === 1 ? ids[0] : 'suite')
    setProgress({ done: 0, total: ids.length })
    const out = await adminService.runAll(ids, (r, done, total) => {
      setResults((s) => ({ ...s, [r.id]: r }))
      setProgress({ done, total })
    })
    setRunning(null); setProgress(null)
    const failed = out.filter((r) => r.status === 'failed').length
    if (ids.length > 1) {
      toast[failed ? 'warning' : 'success'](
        `${out.length} cases run`,
        failed ? `${failed} failed — open each to see what it actually returned.`
               : 'All assertions held.')
    }
  }

  const exportCsv = () => {
    const head = ['id', 'category', 'scenario', 'expected', 'status', 'actual', 'ms', 'executedAt', 'simulated']
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const body = all.map((c) => {
      const r = results[c.id]
      return [c.id, c.cat, c.scenario, c.expected, r?.status ?? 'notRun',
              r?.actual ?? '', r?.ms ?? '', r?.at ?? '', r?.simulated ? 'yes' : ''].map(esc).join(',')
    })
    const url = URL.createObjectURL(new Blob([[head.join(','), ...body].join('\n')],
                                             { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url; a.download = `zatca-test-results-${new Date().toISOString().slice(0, 10)}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title="Test cases & QA" icon={FlaskConical}
        description="Assertions that run against the real code and record what actually happened."
        actions={
          <>
            <button onClick={exportCsv} disabled={tally.notRun === tally.total}
                    className="px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 disabled:opacity-40"
                    style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                             color: 'var(--text)' }}>
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button onClick={() => run(all.map((c) => c.id))} disabled={Boolean(running)}
                    className="px-3 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              <Play className="w-4 h-4" />
              {running === 'suite' ? `Running ${progress?.done}/${progress?.total}` : 'Run all'}
            </button>
          </>
        }
      />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        <div className="grid gap-3 mb-3"
             style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          {[['Total', tally.total, 'var(--text)'],
            ['Passed', tally.passed, 'var(--success)'],
            ['Failed', tally.failed, 'var(--danger)'],
            ['Blocked', tally.blocked, 'var(--warning)'],
            ['Not run', tally.notRun, 'var(--text3)']].map(([label, v, tone]) => (
            <div key={label} className="rounded-xl border px-3 py-2.5" style={CARD}>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</p>
              <p className="font-mono font-bold text-[length:calc(19px*var(--fz))]" style={{ color: tone }}>{num(v)}</p>
            </div>
          ))}
        </div>

        {tally.passed > 0 && IS_SIMULATED && (
          <div className="rounded-lg border px-3 py-2 mb-3"
               style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
              These passes were asserted against the console's own logic and the fixture.
              <strong> A pass here is not a ZATCA acceptance.</strong> The cases that need a live
              authority are marked blocked, with what blocks them.
            </p>
          </div>
        )}

        <ChartCard
          title="Test cases"
          subtitle={`${num(rows.length)} shown of ${num(all.length)}`}
          right={
            <div className="flex items-center gap-2">
              <div style={{ width: 190 }}>
                <SearchSelect value={cat} onChange={(v) => setCat(v ?? 'all')} clearable={false}
                              options={cats.map((c) => ({
                                value: c, label: c === 'all' ? 'Every category' : c }))} />
              </div>
              <div style={{ width: 140 }}>
                <SearchSelect value={only} onChange={(v) => setOnly(v ?? 'all')} clearable={false}
                              options={[{ value: 'all', label: 'All results' },
                                        { value: 'failed', label: 'Failed only' },
                                        { value: 'notRun', label: 'Not run' }]} />
              </div>
            </div>
          }>
          <Async loading={cases.loading} error={cases.error} onRetry={cases.retry}
                 skeleton={<Skeleton rows={10} columns={5} />}
                 noResults={all.length > 0 && rows.length === 0}
                 onClear={() => { setCat('all'); setOnly('all') }}>
            <ul>
              {rows.map((c) => {
                const r = results[c.id]
                const st = STATUS[r?.status ?? 'notRun']
                const Icon = st.icon
                return (
                  <li key={c.id} className="px-5 py-3 flex items-start gap-3"
                      style={{ borderBottom: '1px solid var(--border)' }}>
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${running === c.id ? 'animate-pulse' : ''}`}
                          style={{ color: st.tone }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                        <span className="font-mono font-bold">{c.id}</span>{' '}
                        {c.scenario}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                        {c.cat} · expects: {c.expected}
                      </p>
                      {r && (
                        <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5"
                           style={{ color: r.status === 'failed' ? 'var(--danger)' : 'var(--text2)' }}>
                          {r.actual}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {r?.simulated && r.status === 'passed' && (
                        <span className="px-1.5 py-0.5 rounded text-[length:calc(11.5px*var(--fz))]"
                              style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}>
                          fixture
                        </span>
                      )}
                      {r && <span className="text-[length:calc(12.5px*var(--fz))] font-mono"
                                  style={{ color: 'var(--text3)' }}>{r.ms} ms</span>}
                      <button onClick={() => run([c.id])} disabled={Boolean(running)}
                              className="px-2.5 py-1 rounded-lg border text-[length:calc(12.5px*var(--fz))] disabled:opacity-40"
                              style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                                       color: 'var(--text)' }}>
                        {r ? 'Re-run' : 'Run'}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Async>
        </ChartCard>

        {/* §19 — the single-merchant sequence, as a map rather than a second runner. */}
        <ChartCard className="mt-3" title="Single-merchant end-to-end sequence"
                   subtitle="The brief's §19 order, with the screen that does each step and the case that proves it"
                   right={
                     <button onClick={() => run(E2E_STEPS.filter((s) => s.test).map((s) => s.test))}
                             disabled={Boolean(running)}
                             className="px-2.5 py-1 rounded-lg border text-[length:calc(12.5px*var(--fz))] disabled:opacity-40"
                             style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                                      color: 'var(--text)' }}>
                       Run the sequence
                     </button>
                   }>
          <ol>
            {E2E_STEPS.map((s) => {
              const r = s.test ? results[s.test] : null
              const st = STATUS[r?.status ?? 'notRun']
              const Icon = st.icon
              const internal = s.where.startsWith('/')
              return (
                <li key={s.n} className="px-5 py-2 flex items-center gap-3"
                    style={{ borderBottom: '1px solid var(--border)' }}>
                  <span className="font-mono text-[length:calc(12.5px*var(--fz))] w-6 shrink-0"
                        style={{ color: 'var(--text3)' }}>{s.n}</span>
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: st.tone }} />
                  <span className="text-[length:calc(12.5px*var(--fz))] flex-1 min-w-0 truncate"
                        style={{ color: 'var(--text)' }}>{s.label}</span>
                  {s.test && (
                    <span className="font-mono text-[length:calc(11.5px*var(--fz))] shrink-0"
                          style={{ color: 'var(--text3)' }}>{s.test}</span>
                  )}
                  {internal
                    ? <Link to={s.where} className="text-[length:calc(12.5px*var(--fz))] shrink-0"
                            style={{ color: 'var(--primary)' }}>open</Link>
                    : <span className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>
                        {s.where}
                      </span>}
                </li>
              )
            })}
          </ol>
        </ChartCard>
      </div>
    </div>
  )
}

/*─────────────────────────────────────────────────────────── configuration ──*/

export function ZatcaConfig() {
  const toast = useToast()
  const cfg = usePanel(() => adminService.config(), [])
  const [env, setEnv] = useState(null)
  const [confirm, setConfirm] = useState(false)

  const c = cfg.data ?? {}
  const chosen = env ?? c.environment

  return (
    <div>
      <PageHeader title="Configuration" icon={Settings2}
                  description="Environment, gateways and the limits the integration enforces." />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />
        <Async loading={cfg.loading} error={cfg.error} onRetry={cfg.retry}
               skeleton={<Skeleton rows={6} />}>
          <div className="grid gap-3"
               style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>

            <ChartCard title="Active environment"
                       subtitle="Simulation and production keep entirely separate credential stores">
              <div className="p-4 space-y-3">
                {Object.entries(ENVIRONMENTS).map(([k, v]) => (
                  <label key={k} className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5 cursor-pointer"
                         style={chosen === k
                           ? { borderColor: v.tone, background: 'var(--bg2)' }
                           : { borderColor: 'var(--border)' }}>
                    <input type="radio" name="env" checked={chosen === k}
                           onChange={() => setEnv(k)} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: 'var(--text)' }}>
                        {v.label}{v.guarded && ' — guarded'}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))] font-mono break-all"
                         style={{ color: 'var(--text3)' }}>{v.base}</p>
                    </div>
                  </label>
                ))}
                <button onClick={() => setConfirm(true)} disabled={!env || env === c.environment}
                        className="w-full py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-40"
                        style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                  Change environment
                </button>
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Changing this never moves a credential. A credential issued against simulation
                  cannot be used against production, and the reverse.
                </p>
              </div>
            </ChartCard>

            <ChartCard title="Reporting" subtitle="From DESIGN_CLOUD_RELAY.md — enforced by Central, shown here">
              <Rows rows={[
                ['Reporting deadline', `${c.reporting?.deadlineHours} hours from issue`],
                ['Owner alert', `${c.reporting?.alertBeforeHours} hours before the deadline`],
                ['Retry backoff', `${c.reporting?.backoffBaseSeconds}s · 2ⁿ with jitter`],
                ['Backoff cap', `${c.reporting?.backoffCapMinutes} minutes`],
              ]} />
            </ChartCard>

            <ChartCard title="Limits" subtitle="Structural, not preferences">
              <Rows rows={[
                ['Seller name', `${c.limits?.sellerNameBytes} UTF-8 bytes — removes the QR TLV long-form ambiguity`],
                ['QR payload budget', `${c.limits?.qrBudgetChars} characters — the guideline prose, not the schematron's 1000`],
                ['Signed XML', `${num(c.limits?.signedXmlMaxBytes)} bytes`],
              ]} />
            </ChartCard>

            <ChartCard title="Retention" subtitle="Deliberately not implemented">
              <div className="p-4">
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                  The brief cites six years, and longer for certain real-estate transactions, and
                  asks for the legal scope to be verified before it is hardcoded. The kit does not
                  settle it, so no retention rule is applied and nothing is deleted on a schedule.
                </p>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
                  Invoices and audit rows are append-only regardless — neither is deletable from
                  this console under any setting.
                </p>
              </div>
            </ChartCard>

            <ChartCard title="Data source">
              <Rows rows={[
                ['Mode', c.mocks ? 'Fixture — no ZATCA contact' : 'Live relay'],
                ['Relay base', c.relayBase],
                ['Switch', 'VITE_DATA_SOURCE=api'],
              ]} />
            </ChartCard>
          </div>
        </Async>
      </div>

      {confirm && (
        <Confirm
          title="Change the active environment"
          danger={env === 'core'} guarded={env === 'core'}
          confirmLabel="Change environment"
          facts={[['From', ENVIRONMENTS[c.environment]?.label],
                  ['To', ENVIRONMENTS[env]?.label],
                  ['Gateway', ENVIRONMENTS[env]?.base]]}
          consequences={[
            'Credentials do not move. Each environment keeps its own store.',
            env === 'core'
              ? 'Requests made after this reach the live authority. A reported document cannot be withdrawn.'
              : 'Requests made after this reach the simulation gateway only.',
          ]}
          onCancel={() => setConfirm(false)}
          onConfirm={async (reason) => {
            await adminService.saveConfig({ environment: env }, reason)
            toast.success(`Environment is now ${ENVIRONMENTS[env].label}`, 'Recorded in the audit trail.')
            setConfirm(false); setEnv(null); cfg.retry()
          }}
        />
      )}
    </div>
  )
}

const Rows = ({ rows }) => (
  <dl>
    {rows.map(([k, v], i) => (
      <div key={k} className="flex items-start gap-3 px-5 py-2"
           style={{ borderTop: i ? '1px solid var(--border)' : undefined }}>
        <dt className="text-[length:calc(12.5px*var(--fz))] w-[150px] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
        <dd className="text-[length:calc(12.5px*var(--fz))] min-w-0 flex-1" style={{ color: 'var(--text2)' }}>{v}</dd>
      </div>
    ))}
  </dl>
)

/*────────────────────────────────────────────────────────────── audit trail ──*/

/**
 * The audit trail (§21).
 *
 * Append-only: there is no edit control and no delete control, because there
 * is no edit and no delete. Every row carries who, what, which merchant and
 * device, when, the before and after, and the stated reason.
 */
export function ZatcaAudit() {
  const rows = usePanel(() => adminService.audit(), [])
  const [q, setQ] = useState('')

  const all = rows.data ?? []
  const shown = all.filter((a) => {
    const n = q.trim().toLowerCase()
    if (!n) return true
    return [a.action, a.merchantId, a.deviceId, a.reason, a.actor]
      .some((v) => String(v ?? '').toLowerCase().includes(n))
  })

  return (
    <div>
      <PageHeader title="Audit trail" icon={History}
                  description="Every sensitive action, with who did it and why. Append-only." />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        <ChartCard title="Recorded actions"
                   subtitle={`${num(shown.length)} of ${num(all.length)}`}
                   right={
                     <input value={q} onChange={(e) => setQ(e.target.value)}
                            placeholder="Search action, merchant, reason"
                            className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                            style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                     color: 'var(--text)', width: 280 }} />
                   }>
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={6} columns={5} />}
                 noResults={all.length > 0 && shown.length === 0}
                 onClear={() => setQ('')}>
            <ul>
              {shown.map((a) => (
                <li key={a.id} className="px-5 py-3 flex items-start gap-3"
                    style={{ borderBottom: '1px solid var(--border)' }}>
                  <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0"
                               style={{ color: a.result === 'success'
                                 ? 'var(--success)' : 'var(--danger)' }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                      <span className="font-mono font-bold">{a.action}</span>
                      {a.before != null && (
                        <span style={{ color: 'var(--text3)' }}>
                          {' '}· {String(a.before)} → {String(a.after)}
                        </span>
                      )}
                    </p>
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.reason}</p>
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                      {when(a.at)} · {a.actor}
                      {a.merchantId && ` · ${a.merchantId}`}
                      {a.deviceId && ` · ${a.deviceId}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Async>
        </ChartCard>

        <p className="text-[length:calc(12.5px*var(--fz))] mt-3" style={{ color: 'var(--text3)' }}>
          Audit rows cannot be edited or deleted from this console, and the relay's own
          <span className="font-mono"> zatca_operator_transitions </span>
          table refuses UPDATE and DELETE at the database.
        </p>
      </div>
    </div>
  )
}
