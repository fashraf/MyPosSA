import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, CheckCircle2, Clock, FileCheck2, Gavel, Info,
  RefreshCw, ShieldAlert, Signal, SignalZero, Upload, X,
} from 'lucide-react'
import {
  IS_SIMULATED, MIN_REASON, REPORTING_STATE, TRANSITIONS, zatcaService,
} from '../services/zatca'
import { Async, ChartCard, MiniKpi, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import Copyable from '../components/Copyable'
import { ago, num, sar, usePanel, when } from '../lib'
import { useToast } from '../toast'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

export const ZATCA_NAV = [
  { to: '/superadmin/zatca', end: true, label: 'Overview' },
  { to: '/superadmin/zatca/sync', label: 'Sync centre' },
  { to: '/superadmin/zatca/attention', label: 'Needs a decision' },
  { to: '/superadmin/zatca/merchants', label: 'Merchants' },
  { to: '/superadmin/zatca/registrations', label: 'Registrations' },
  { to: '/superadmin/zatca/devices', label: 'EGS devices' },
  { to: '/superadmin/zatca/onboarding', label: 'Onboarding' },
  { to: '/superadmin/zatca/trial', label: 'Invoice testing' },
  { to: '/superadmin/zatca/qa', label: 'Test cases & QA' },
  { to: '/superadmin/zatca/documents', label: 'Invoice history' },
  { to: '/superadmin/zatca/tester', label: 'Relay tester' },
  { to: '/superadmin/zatca/logs', label: 'API logs' },
  { to: '/superadmin/zatca/config', label: 'Configuration' },
  { to: '/superadmin/zatca/audit', label: 'Audit trail' },
]

/**
 * The standing notice.
 *
 * Nothing in this console has reached the real ZATCA, and the kit says so
 * plainly: everything so far ran against the fake authority and the SDK
 * validator. A console that forgets to say this is the one way it can do
 * real harm — an operator who believes a simulated acceptance is an
 * acceptance stops chasing an unreported invoice.
 */
export function SimulationBanner() {
  if (!IS_SIMULATED) return null
  return (
    <div className="rounded-lg border px-3 py-2 flex items-start gap-2 mb-3"
         style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
      <Info className="w-4 h-4 mt-px shrink-0" style={{ color: 'var(--warning)' }} />
      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
        <strong>Not connected to ZATCA.</strong> These figures come from the console's
        fixture. No document here has been sent to the authority, and no result shown
        is a ZATCA acceptance. Set <span className="font-mono">VITE_DATA_SOURCE=api</span> once
        the relay's console endpoints are live.
      </p>
    </div>
  )
}

/**
 * The confirmation every sensitive action gets (§9).
 *
 * It states what is about to happen, to whom, in which environment, and what
 * follows from it — then asks for a reason that goes into the audit row. The
 * point is not "are you sure": it is to put the consequences in front of
 * someone before they are irreversible.
 *
 * `busy` latches, so a double click cannot send the action twice. Nothing is
 * reported as done until the call returns.
 */
export function Confirm({
  title, facts = [], consequences = [], danger, guarded, confirmLabel = 'Confirm',
  requireReason = true, onCancel, onConfirm,
}) {
  const [reason, setReason] = useState('')
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const ready = (!requireReason || reason.trim().length >= MIN_REASON) && (!guarded || armed)

  const go = async () => {
    if (busy) return
    setBusy(true); setError('')
    try { await onConfirm(reason) }
    catch (e) { setError(e.message); setBusy(false) }
  }

  const accent = danger ? 'var(--danger)' : 'var(--primary)'

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.6)' }} onClick={busy ? undefined : onCancel}>
      <div className="rounded-2xl border w-full max-w-[560px] max-h-[88vh] overflow-y-auto"
           onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <header className="px-5 py-3.5 flex items-start gap-2.5"
                style={{ borderBottom: '1px solid var(--border)' }}>
          <AlertTriangle className="w-4 h-4 mt-px shrink-0" style={{ color: accent }} />
          <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
              style={{ color: 'var(--text)' }}>{title}</h3>
        </header>

        <div className="p-5 space-y-4">
          {facts.length > 0 && (
            <dl className="rounded-lg border" style={{ borderColor: 'var(--border)' }}>
              {facts.map(([k, v], i) => (
                <div key={k} className="flex items-start gap-3 px-3 py-1.5"
                     style={{ borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <dt className="text-[length:calc(12.5px*var(--fz))] w-[130px] shrink-0"
                      style={{ color: 'var(--text3)' }}>{k}</dt>
                  <dd className="text-[length:calc(12.5px*var(--fz))] min-w-0 flex-1"
                      style={{ color: 'var(--text2)' }}>{v}</dd>
                </div>
              ))}
            </dl>
          )}

          {consequences.length > 0 && (
            <div>
              <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1"
                 style={{ color: 'var(--text3)' }}>What this does</p>
              <ul className="space-y-1">
                {consequences.map((c) => (
                  <li key={c} className="flex gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                    <span style={{ color: accent }}>·</span>{c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {guarded && (
            <label className="rounded-lg border px-3 py-2 flex items-start gap-2 cursor-pointer"
                   style={{ background: 'var(--danger-light)', borderColor: 'var(--danger)' }}>
              <input type="checkbox" checked={armed} onChange={(e) => setArmed(e.target.checked)}
                     className="mt-0.5" disabled={busy} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                <strong>This is the production environment.</strong> Tick to arm the action.
              </span>
            </label>
          )}

          {requireReason && (
            <label className="block">
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                Reason — at least {MIN_REASON} characters, kept in the audit row
              </span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                        disabled={busy} placeholder="Why this is being done"
                        className="w-full mt-1 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none resize-none"
                        style={{ background: 'var(--bg2)', borderColor: 'var(--border)',
                                 color: 'var(--text)' }} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                {reason.trim().length}/{MIN_REASON}
              </span>
            </label>
          )}

          {error && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>{error}</p>}
        </div>

        <footer className="px-5 py-3 flex items-center justify-end gap-2"
                style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCancel} disabled={busy}
                  className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] disabled:opacity-40"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                           color: 'var(--text)' }}>
            Cancel
          </button>
          <button onClick={go} disabled={!ready || busy}
                  className="px-3.5 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-40"
                  style={{ background: accent, color: '#fff' }}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  )
}

/** A reporting state, as its own word and colour. */
export function StateChip({ state, small }) {
  const s = REPORTING_STATE[state] ?? { label: state, tone: 'var(--text3)' }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap"
          style={{ fontSize: small ? 11.5 : 12.5, color: 'var(--text2)' }} title={s.meaning}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: s.tone }} />
      {s.label}
    </span>
  )
}

/**
 * How long is left of the 24 hours.
 *
 * Central alerts the owner at deadline − 6h and marks the document LATE after
 * it, so those are the two thresholds shown rather than a generic age.
 */
export function Countdown({ minutes }) {
  const over = minutes <= 0
  const soon = !over && minutes <= 360
  const tone = over ? 'var(--danger)' : soon ? 'var(--warning)' : 'var(--text3)'
  const abs = Math.abs(minutes)
  const text = abs >= 1440 ? `${Math.floor(abs / 1440)}d ${Math.round((abs % 1440) / 60)}h`
    : abs >= 60 ? `${Math.floor(abs / 60)}h ${abs % 60}m` : `${abs}m`

  return (
    <span className="font-mono whitespace-nowrap" style={{ fontSize: 12.5, color: tone }}>
      {over ? `${text} over` : text}
    </span>
  )
}

/*──────────────────────────────────────────────────────────────── overview ──*/

/**
 * The quick dashboard.
 *
 * Ordered by what forces a decision, not by what is easy to count. The 24-hour
 * deadline comes first because a document past it is a breach whoever is at
 * fault; the three tiers come next because they are what the next screen acts
 * on; totals come last.
 */
export function ZatcaOverview() {
  const sum = usePanel(() => zatcaService.summary(), [])
  const devices = usePanel(() => zatcaService.devices(), [])
  const attention = usePanel(() => zatcaService.attention(), [])

  const s = sum.data ?? {}

  return (
    <div>
      <PageHeader
        title="ZATCA Phase 2" icon={FileCheck2}
        description="Onboarding, the 24-hour reporting queue and the terminals behind it, across every merchant."
      />
      <SubNav items={ZATCA_NAV} />
      <div className="mt-4">
        <SimulationBanner />

        <Async loading={sum.loading} error={sum.error} onRetry={sum.retry}
               skeleton={<Skeleton rows={3} columns={4} />}>
          {/* What is at risk. The only row that is about time running out. */}
          <div className="grid gap-3 mb-3"
               style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <MiniKpi label="Past the 24-hour deadline" value={s.overdue}
                     tone={s.overdue ? 'var(--danger)' : undefined}
                     hint="Reported late is still reported — but it is a breach"
                     to="/superadmin/zatca/sync" />
            <MiniKpi label="Due within 6 hours" value={s.atRisk}
                     tone={s.atRisk ? 'var(--warning)' : undefined}
                     hint="Central alerts the owner at this point"
                     to="/superadmin/zatca/sync" />
            <MiniKpi label="Needs a decision" value={s.attention}
                     tone={s.attention ? 'var(--warning)' : undefined}
                     hint="An operator must settle these one by one"
                     to="/superadmin/zatca/attention" />
            <MiniKpi label="Value unreported" value={s.openValueH} format={sar}
                     hint="Across every open document" />
          </div>

          {/* The three tiers — the shape of the sync centre, in figures. */}
          <div className="grid gap-3 mb-3"
               style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <MiniKpi label="Held on terminals" value={s.onDevice}
                     tone={s.onDevice ? 'var(--warning)' : undefined}
                     hint="Signed but never uploaded — only the device can send these"
                     to="/superadmin/zatca/sync" />
            <MiniKpi label="At Central, in the queue" value={s.atCentral}
                     hint="The reporting worker owns these"
                     to="/superadmin/zatca/sync" />
            <MiniKpi label="Terminals offline" value={s.devicesOffline}
                     tone={s.devicesOffline ? 'var(--warning)' : undefined}
                     hint={`of ${num(s.devices)} registered`}
                     to="/superadmin/zatca/devices" />
            <MiniKpi label="Certificates expiring" value={s.certsExpiring}
                     tone={s.certsExpiring ? 'var(--warning)' : undefined}
                     hint="Within 60 days" to="/superadmin/zatca/devices" />
          </div>

          {/* Settled totals. Last, because nothing here needs doing. */}
          <div className="grid gap-3"
               style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <MiniKpi label="Reported" value={s.reported} tone="var(--success)"
                     hint="Accepted by the authority" />
            <MiniKpi label="Rejected" value={s.rejected}
                     tone={s.rejected ? 'var(--danger)' : undefined}
                     hint="Frozen — corrected on the terminal, never resent" />
            <MiniKpi label="Merchants live" value={s.merchantsActive}
                     hint={`${num(s.merchantsOnboarding)} still onboarding`}
                     to="/superadmin/zatca/merchants" />
            <MiniKpi label="Documents total" value={s.documents}
                     to="/superadmin/zatca/documents" />
          </div>
        </Async>

        <div className="grid gap-3 mt-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
          <ChartCard title="Terminals holding a backlog"
                     subtitle="Nothing reaches ZATCA until these come online">
            <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
                   skeleton={<Skeleton rows={4} />}
                   empty={(devices.data ?? []).every((d) => !d.onDevice)}
                   emptyProps={{ title: 'No terminal is holding anything',
                                 body: 'Every signed document has reached Central.',
                                 icon: CheckCircle2 }}>
              <ul>
                {(devices.data ?? []).filter((d) => d.onDevice > 0)
                  .sort((a, b) => b.onDevice - a.onDevice).map((d) => (
                  <li key={d.id} className="px-5 py-3 flex items-center gap-3"
                      style={{ borderBottom: '1px solid var(--border)' }}>
                    {d.online
                      ? <Signal className="w-4 h-4 shrink-0" style={{ color: 'var(--success)' }} />
                      : <SignalZero className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[length:calc(12.5px*var(--fz))] font-medium truncate" style={{ color: 'var(--text)' }}>
                        {d.name}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>
                        {d.merchantName} · last contact {ago(d.lastContactAt)} ago
                        {d.blockedBy ? ` · ${d.blockedBy}` : ''}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[length:calc(15px*var(--fz))] shrink-0"
                          style={{ color: 'var(--warning)' }}>{num(d.onDevice)}</span>
                  </li>
                ))}
              </ul>
            </Async>
          </ChartCard>

          <ChartCard title="Waiting on an operator"
                     subtitle="Each is settled once, with a reason and an audit row"
                     right={<Link to="/superadmin/zatca/attention"
                                  className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--primary)' }}>
                              Open the queue
                            </Link>}>
            <Async loading={attention.loading} error={attention.error} onRetry={attention.retry}
                   skeleton={<Skeleton rows={4} />}
                   empty={(attention.data ?? []).length === 0}
                   emptyProps={{ title: 'Nothing needs a decision',
                                 body: 'The worker is handling everything that is open.',
                                 icon: CheckCircle2 }}>
              <ul>
                {(attention.data ?? []).slice(0, 6).map((d) => (
                  <li key={d.documentId} className="px-5 py-3 flex items-center gap-3"
                      style={{ borderBottom: '1px solid var(--border)' }}>
                    <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: 'var(--warning)' }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[length:calc(12.5px*var(--fz))] font-medium truncate" style={{ color: 'var(--text)' }}>
                        {d.merchantName} · ICV {num(d.icv)}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>
                        {REPORTING_STATE[d.state]?.meaning}
                      </p>
                    </div>
                    <Countdown minutes={d.minutesLeft} />
                  </li>
                ))}
              </ul>
            </Async>
          </ChartCard>
        </div>
      </div>
    </div>
  )
}

/*────────────────────────────────────────────────────────────── sync centre ──*/

const SCOPES = [
  { key: 'all',      label: 'Everything open',
    hint: 'Every document that is not settled' },
  { key: 'offline',  label: 'Offline terminals only',
    hint: 'Backlogs held on terminals that cannot be reached' },
  { key: 'overdue',  label: 'Past the deadline',
    hint: 'Already over 24 hours' },
  { key: 'selected', label: 'Selected rows',
    hint: 'Only what is ticked below' },
]

/**
 * The sync centre.
 *
 * One list, three tiers, and an action per tier — because "sync" means
 * something different depending on where a document is stuck, and a single
 * button that pretends otherwise would report success for 112 documents
 * sitting on a terminal nobody can reach.
 */
export function ZatcaSync() {
  const toast = useToast()
  const open = usePanel(() => zatcaService.open(), [])
  const [scope, setScope] = useState('all')
  const [ticked, setTicked] = useState([])
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState(null)
  const [tier, setTier] = useState('all')

  const rows = open.data ?? []
  const keyOf = (d) => d.documentId ?? `${d.deviceId}:${d.icv}`

  const visible = useMemo(
    () => (tier === 'all' ? rows : rows.filter((d) => d.tier === tier)), [rows, tier])

  /* What the chosen scope resolves to. Computed from the rows on screen so
     the count on the button is the count that will be acted on. */
  const targeted = useMemo(() => {
    if (scope === 'selected') return rows.filter((d) => ticked.includes(keyOf(d)))
    if (scope === 'offline')  return rows.filter((d) => d.onDevice && !d.deviceOnline)
    if (scope === 'overdue')  return rows.filter((d) => d.overdue)
    return rows
  }, [rows, scope, ticked])

  /* Split before acting, so the button can say what will happen rather than
     "sync" — and so the frozen ones are visibly excluded, not dropped. */
  const split = useMemo(() => ({
    onDevice:  targeted.filter((d) => d.tier === 'onDevice'),
    atCentral: targeted.filter((d) => d.tier === 'atCentral'),
    refused:   targeted.filter((d) => d.tier !== 'onDevice' && d.tier !== 'atCentral'),
  }), [targeted])

  const counts = useMemo(() => ({
    all: rows.length,
    onDevice: rows.filter((d) => d.tier === 'onDevice').length,
    atCentral: rows.filter((d) => d.tier === 'atCentral').length,
    attention: rows.filter((d) => d.tier === 'attention').length,
  }), [rows])

  const run = async () => {
    setBusy(true)
    try {
      const out = await zatcaService.run(targeted.map(keyOf))
      setReport(out)
      open.retry()
      setTicked([])
      const parts = []
      if (out.nudged) parts.push(`${out.nudged} moved to the front of the queue`)
      if (out.flushed.length) parts.push(`${out.flushed.length} terminal(s) asked to upload`)
      toast.success(parts.join(' · ') || 'Nothing to do',
                    out.simulated ? 'Simulated — nothing was sent to ZATCA.' : undefined)
    } catch (e) {
      toast.error('Sync failed', e.message)
    } finally { setBusy(false) }
  }

  const toggle = (k) => setTicked((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]))
  const allTicked = visible.length > 0 && visible.every((d) => ticked.includes(keyOf(d)))

  return (
    <div>
      <PageHeader
        title="Sync centre" icon={RefreshCw}
        description="What is unreported, where it is stuck, and the one thing that can be done about each."
      />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        {/* The explanation sits above the controls rather than in a tooltip:
            the whole screen turns on this distinction. */}
        <div className="rounded-xl border px-4 py-3 mb-3" style={CARD}>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            <Tier icon={Upload} tone="var(--warning)" count={counts.onDevice}
                  title="Held on the terminal"
                  body="Signed, never uploaded. Only the device can send these — it will on its next poll, and not at all while it is offline." />
            <Tier icon={Clock} tone="var(--cyan)" count={counts.atCentral}
                  title="At Central, in the queue"
                  body="The reporting worker submits these on a 30s·2ⁿ backoff. Retrying only clears the wait." />
            <Tier icon={Gavel} tone="var(--danger)" count={counts.attention}
                  title="Needs a decision"
                  body="A blocked credential or a 409 from the gateway. No button fixes these — an operator settles each one." />
          </div>
        </div>

        {/* Scope, then the action that scope implies. */}
        <div className="rounded-xl border p-4 mb-3" style={CARD}>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {SCOPES.map((s) => (
              <button key={s.key} onClick={() => setScope(s.key)} title={s.hint}
                      className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                      style={scope === s.key
                        ? { background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }
                        : { background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              {split.atCentral.length > 0 && (
                <>Moves <strong>{num(split.atCentral.length)}</strong> to the front of Central's queue</>
              )}
              {split.atCentral.length > 0 && split.onDevice.length > 0 && ' · '}
              {split.onDevice.length > 0 && (
                <>asks <strong>{num(new Set(split.onDevice.map((d) => d.deviceId)).size)}</strong> terminal(s)
                  to upload <strong>{num(split.onDevice.length)}</strong> document(s)</>
              )}
              {split.refused.length > 0 && (
                <span style={{ color: 'var(--text3)' }}>
                  {' '}· skips <strong>{num(split.refused.length)}</strong> that cannot be retried
                </span>
              )}
              {targeted.length === 0 && 'Nothing in this scope.'}
            </p>

            <button onClick={run}
                    disabled={busy || split.onDevice.length + split.atCentral.length === 0}
                    className="px-4 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-2 disabled:opacity-50"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              {/* The count is what will be acted on, not what was selected.
                  A button reading 177 above a line admitting 15 are skipped
                  is a button that overstates itself. */}
              {busy ? 'Working' : `Sync ${num(split.onDevice.length + split.atCentral.length)}`}
            </button>
          </div>
        </div>

        {report && <RunReport report={report} onClose={() => setReport(null)} />}

        <ChartCard
          title="Open documents"
          subtitle={`${num(visible.length)} shown · ticking rows switches the scope to Selected`}
          right={
            <div className="flex items-center gap-1">
              {[['all', 'All'], ['onDevice', 'On terminal'], ['atCentral', 'At Central'], ['attention', 'Decision']]
                .map(([k, label]) => (
                <button key={k} onClick={() => setTier(k)}
                        className="px-2.5 py-1 rounded-lg text-[length:calc(12.5px*var(--fz))]"
                        style={tier === k
                          ? { background: 'var(--primary-light)', color: 'var(--primary)' }
                          : { color: 'var(--text3)' }}>
                  {label} {k === 'all' ? counts.all : counts[k]}
                </button>
              ))}
            </div>
          }>
          <Async loading={open.loading} error={open.error} onRetry={open.retry}
                 skeleton={<Skeleton rows={8} columns={6} />}
                 empty={visible.length === 0}
                 emptyProps={{ title: 'Nothing open here',
                               body: 'Every document in this tier has settled.',
                               icon: CheckCircle2 }}>
            <div className="overflow-x-auto">
              <table className="w-full text-[length:calc(12.5px*var(--fz))]">
                <thead>
                  <tr style={{ color: 'var(--text3)' }}>
                    <th className="ps-5 py-2 w-8">
                      <input type="checkbox" checked={allTicked}
                             onChange={() => {
                               const keys = visible.map(keyOf)
                               setTicked(allTicked ? [] : keys)
                               setScope('selected')
                             }} />
                    </th>
                    <Th>Merchant</Th><Th>Terminal</Th><Th>ICV</Th><Th>Type</Th>
                    <Th>State</Th><Th>Deadline</Th><Th>Attempts</Th><Th right>Total</Th>
                  </tr>
                </thead>
                <tbody>
                  {visible.slice(0, 200).map((d) => {
                    const k = keyOf(d)
                    return (
                      <tr key={k} style={{ borderTop: '1px solid var(--border)' }}>
                        <td className="ps-5 py-2">
                          <input type="checkbox" checked={ticked.includes(k)}
                                 disabled={d.tier === 'attention' || d.frozen}
                                 onChange={() => { toggle(k); setScope('selected') }} />
                        </td>
                        <Td>{d.merchantName}</Td>
                        <Td>
                          <span className="inline-flex items-center gap-1.5">
                            {d.onDevice && !d.deviceOnline &&
                              <SignalZero className="w-3.5 h-3.5" style={{ color: 'var(--danger)' }} />}
                            {d.deviceName}
                          </span>
                        </Td>
                        <Td mono>{num(d.icv)}</Td>
                        <Td>{d.documentType === 381 ? 'Credit note' : d.documentType === 383 ? 'Debit note' : 'Invoice'}</Td>
                        <Td>
                          {d.onDevice
                            ? <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text2)' }}>
                                <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--warning)' }} />
                                On terminal
                              </span>
                            : <StateChip state={d.state} />}
                        </Td>
                        <Td><Countdown minutes={d.minutesLeft} /></Td>
                        <Td mono>{d.attempts}</Td>
                        <Td mono right>{sar(d.totalH)}</Td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {visible.length > 200 && (
                <p className="px-5 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Showing the first 200 of {num(visible.length)}. Narrow by tier or scope to see the rest.
                </p>
              )}
            </div>
          </Async>
        </ChartCard>
      </div>
    </div>
  )
}

function Tier({ icon: Icon, tone, count, title, body }) {
  return (
    <div className="flex gap-2.5">
      <Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: tone }} />
      <div className="min-w-0">
        <p className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: 'var(--text)' }}>
          {title} <span className="font-mono" style={{ color: tone }}>{num(count)}</span>
        </p>
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{body}</p>
      </div>
    </div>
  )
}

/**
 * What the run actually did.
 *
 * Including what it refused. A run that silently drops the rows it cannot act
 * on is how an operator comes to believe a backlog was cleared.
 */
function RunReport({ report, onClose }) {
  return (
    <div className="rounded-xl border p-4 mb-3" style={CARD}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: 'var(--text)' }}>
            Run at {when(report.at)}
            {report.simulated && (
              <span className="ms-2 px-1.5 py-0.5 rounded text-[length:calc(11.5px*var(--fz))]"
                    style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}>
                simulated
              </span>
            )}
          </p>
          <ul className="mt-2 space-y-1">
            {report.nudged > 0 && (
              <Line tone="var(--success)" icon={Clock}>
                {num(report.nudged)} document(s) moved to the front of Central's queue. The worker
                takes them on its next cycle — this is not a ZATCA acceptance.
              </Line>
            )}
            {report.flushed.map((f) => (
              <Line key={f.deviceId} tone={f.online ? 'var(--success)' : 'var(--danger)'}
                    icon={f.online ? Upload : SignalZero}>
                <strong>{f.name}</strong> — {num(f.documents)} document(s).{' '}
                {f.online
                  ? 'Flagged for upload on its next poll.'
                  : 'Offline, so nothing will move until it reconnects.'}
              </Line>
            ))}
            {report.refused.length > 0 && (
              <Line tone="var(--text3)" icon={AlertTriangle}>
                {num(report.refused.length)} skipped:{' '}
                {[...new Set(report.refused.map((r) => r.why))].join(' ')}
              </Line>
            )}
            {report.nudged === 0 && report.flushed.length === 0 && (
              <Line tone="var(--text3)" icon={Info}>Nothing could be acted on in that scope.</Line>
            )}
          </ul>
        </div>
        <button onClick={onClose} className="p-1 rounded" style={{ color: 'var(--text3)' }}>
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

const Line = ({ icon: Icon, tone, children }) => (
  <li className="flex gap-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
    <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: tone }} />
    <span>{children}</span>
  </li>
)

/*───────────────────────────────────────────────── the operator's queue ──*/

/**
 * The decisions a person has to make.
 *
 * This is the runbook's `zatca-relay-operator.js attention` on a screen. Each
 * row carries the cause, the choices the runbook allows for that cause, and
 * nothing else — a decision list that offers a transition the service would
 * refuse is worse than no list.
 */
export function ZatcaAttention() {
  const toast = useToast()
  const rows = usePanel(() => zatcaService.attention(), [])
  const [open, setOpen] = useState(null)

  /**
   * CREDENTIAL_BLOCKED documents are grouped by credential.
   *
   * The runbook settles them through the credential, not one at a time — a
   * blocked credential with fourteen held documents is one decision, and
   * listing it fourteen times buries the three that are each their own.
   */
  const groups = useMemo(() => {
    const out = []
    const blocked = new Map()

    for (const d of rows.data ?? []) {
      if (d.state !== 'CREDENTIAL_BLOCKED') { out.push({ kind: 'one', doc: d }); continue }
      const g = blocked.get(d.credentialId)
      if (g) { g.docs.push(d) } else {
        const entry = { kind: 'credential', credentialId: d.credentialId, docs: [d] }
        blocked.set(d.credentialId, entry)
        out.push(entry)
      }
    }
    return out
  }, [rows.data])

  return (
    <div>
      <PageHeader
        title="Needs a decision" icon={Gavel}
        description="Documents the relay will not move on its own. Each is settled once, with a reason and an audit row."
      />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        <ChartCard title="Operator queue"
                   subtitle="Mirrors zatca-relay-operator.js attention">
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={5} columns={5} />}
                 empty={(rows.data ?? []).length === 0}
                 emptyProps={{ title: 'Nothing is waiting on a person',
                               body: 'Every open document is one the worker can handle.',
                               icon: CheckCircle2 }}>
            <ul>
              {groups.map((g) => {
                const d = g.kind === 'credential' ? g.docs[0] : g.doc
                const held = g.kind === 'credential' ? g.docs.length : 0
                /* The soonest deadline in the group: the one that decides how
                   urgent the whole credential is. */
                const soonest = g.kind === 'credential'
                  ? Math.min(...g.docs.map((x) => x.minutesLeft)) : d.minutesLeft
                return (
                <li key={g.kind === 'credential' ? g.credentialId : d.documentId}
                    className="px-5 py-3.5"
                    style={{ borderBottom: '1px solid var(--border)' }}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: 'var(--text)' }}>
                        {g.kind === 'credential'
                          ? <>{d.merchantName} · credential {g.credentialId} · {num(held)} document(s) held</>
                          : <>{d.merchantName} · {d.deviceName} · ICV {num(d.icv)}</>}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>
                        {REPORTING_STATE[d.state]?.meaning}
                      </p>
                      {d.credentialState === 'REVOKED' && (
                        <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--danger)' }}>
                          Its credential is revoked. ZATCA will not accept this document under any
                          other credential, so it can never go back to the queue.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 mt-1.5">
                        <StateChip state={d.state} />
                        <Countdown minutes={soonest} />
                        {g.kind === 'credential'
                          ? <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                              soonest deadline in the group · ICV {num(Math.min(...g.docs.map((x) => x.icv)))}–{num(Math.max(...g.docs.map((x) => x.icv)))}
                            </span>
                          : <Copyable value={d.uuid} label={`UUID ${d.uuid.slice(0, 13)}…`} />}
                        {d.pihGap && (
                          <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>
                            PIH gap flagged
                          </span>
                        )}
                      </div>
                    </div>
                    <button onClick={() => setOpen(d)}
                            className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] shrink-0"
                            style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
                      {g.kind === 'credential' ? 'Resolve credential' : 'Decide'}
                    </button>
                  </div>
                </li>
                )
              })}
            </ul>
          </Async>
        </ChartCard>
      </div>

      {open && (
        <DecisionDialog doc={open} onClose={() => setOpen(null)}
                        onDone={(msg) => { setOpen(null); rows.retry(); toast.success(msg) }} />
      )}
    </div>
  )
}

function DecisionDialog({ doc, onClose, onDone }) {
  /* A revoked credential has its own, narrower set — the runbook is explicit
     that those documents can never go back to RETRYING. */
  const choices = doc.credentialState === 'REVOKED'
    ? TRANSITIONS.REVOKED_CREDENTIAL
    : TRANSITIONS[doc.state] ?? []

  const [choice, setChoice] = useState(null)
  const [reason, setReason] = useState('')
  const [proof, setProof] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const picked = choices.find((c) => c.to === choice)
  const ready = picked && reason.trim().length >= MIN_REASON && (!picked.proof || proof.trim())

  const go = async () => {
    setBusy(true); setError('')
    try {
      await zatcaService.transition({ documentId: doc.documentId, to: choice, reason, proof })
      onDone(`ICV ${num(doc.icv)} recorded as ${REPORTING_STATE[choice]?.label ?? choice}`)
    } catch (e) { setError(e.message); setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.55)' }} onClick={onClose}>
      <div className="rounded-2xl border w-full max-w-[640px] max-h-[86vh] overflow-y-auto"
           onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <header className="px-5 py-3.5 flex items-start justify-between gap-3"
                style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest" style={{ color: 'var(--text)' }}>
              Settle ICV {num(doc.icv)}
            </h3>
            <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>
              {doc.merchantName} · {doc.deviceName} · {doc.credentialId}
            </p>
          </div>
          <button onClick={onClose} style={{ color: 'var(--text3)' }}><X className="w-4 h-4" /></button>
        </header>

        <div className="p-5 space-y-4">
          <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              {REPORTING_STATE[doc.state]?.meaning}
            </p>
            <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
              Look the UUID up in the ZATCA portal before choosing. Central never assumes what a
              409 meant.
            </p>
          </div>

          <div className="space-y-2">
            {choices.map((c) => (
              <button key={c.to} onClick={() => setChoice(c.to)}
                      className="w-full text-start px-3.5 py-2.5 rounded-lg border"
                      style={choice === c.to
                        ? { borderColor: c.danger ? 'var(--danger)' : 'var(--primary)',
                            background: c.danger ? 'var(--danger-light)' : 'var(--primary-light)' }
                        : { borderColor: 'var(--border)', background: 'var(--card2)' }}>
                <p className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: 'var(--text)' }}>{c.label}</p>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{c.hint}</p>
              </button>
            ))}
            {choices.length === 0 && (
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                No operator transition exists for this state.
              </p>
            )}
          </div>

          {picked?.proof && (
            <label className="block">
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                ZATCA portal reference <span style={{ color: 'var(--danger)' }}>required</span>
              </span>
              <input value={proof} onChange={(e) => setProof(e.target.value)}
                     placeholder="Portal reference the screenshot names"
                     className="w-full mt-1 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                     style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            </label>
          )}

          {picked && (
            <label className="block">
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                Reason — at least {MIN_REASON} characters, kept in the audit row
              </span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                        placeholder="What you checked and what it showed"
                        className="w-full mt-1 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none resize-none"
                        style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                {reason.trim().length}/{MIN_REASON}
              </span>
            </label>
          )}

          {error && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>{error}</p>}
        </div>

        <footer className="px-5 py-3 flex items-center justify-end gap-2"
                style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onClose} className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            Cancel
          </button>
          <button onClick={go} disabled={!ready || busy}
                  className="px-3.5 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                  style={{ background: picked?.danger ? 'var(--danger)' : 'var(--primary)', color: picked?.danger ? '#fff' : 'var(--primary-fg)' }}>
            {busy ? 'Recording' : 'Record decision'}
          </button>
        </footer>
      </div>
    </div>
  )
}

/*──────────────────────────────────────────────────── shared table atoms ──*/

const Th = ({ children, right }) => (
  <th className={`px-3 py-2 font-medium ${right ? 'text-end' : 'text-start'}`}>{children}</th>
)
const Td = ({ children, mono, right }) => (
  <td className={`px-3 py-2 ${mono ? 'font-mono' : ''} ${right ? 'text-end' : ''}`}
      style={{ color: 'var(--text2)' }}>{children}</td>
)

export { Th, Td, CARD }
