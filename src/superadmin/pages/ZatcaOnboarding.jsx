import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleDashed, Route, Terminal as TerminalIcon } from 'lucide-react'
import { ONBOARDING_STATE, ONBOARDING_STEPS, zatcaService } from '../services/zatca'
import { Async, ChartCard, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import { ago, num, usePanel } from '../lib'
import { SimulationBanner, ZATCA_NAV } from './Zatca'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/**
 * What to do when onboarding goes sideways.
 *
 * Every side exit in ZatcaOnboardingState, and the recovery the kit
 * prescribes for it. The happy path needs no instructions; these are the
 * states where someone is waiting and nobody has told them what to do.
 */
const RECOVERY = {
  OTP_REJECTED: {
    cause: 'ZATCA answered HTTP 400 to the compliance-CSID call — not 401, which is why a naive client reads it as a server fault.',
    doing: 'Nothing. The OTP is never retried automatically, by design.',
    next: 'The owner requests a fresh OTP in the dashboard and enters it. A new one must be issued; the old one is spent.',
    who: 'Merchant owner',
  },
  CSR_REJECTED: {
    cause: 'ZATCA refused the certificate request itself.',
    doing: 'Nothing. A rejected CSR is not resubmitted unchanged.',
    next: 'Check the terminal\'s configured common name, VAT number and address against the merchant record, then have the device build a new CSR.',
    who: 'Platform',
  },
  SAMPLES_FAILED: {
    cause: 'One or more compliance documents were rejected by the authority.',
    doing: 'Holding at this step. The same compliance CSID stays valid.',
    next: 'Read the per-sample messages, fix the cause on the terminal, and re-sign the corrected samples. No new CSID is needed.',
    who: 'Platform',
  },
  FATE_UNKNOWN: {
    cause: 'The production-CSID call timed out. Whether ZATCA issued one is unknown.',
    doing: 'Nothing, deliberately. Calling again blind could issue a second credential.',
    next: 'Reconcile against the ZATCA portal before any further call. This is the one state where guessing is expensive.',
    who: 'Platform operator',
    danger: true,
  },
  REPORTING_BLOCKED: {
    cause: 'ZATCA answered 401/403 for the credential, so its whole document queue is held.',
    doing: 'Holding every document on that credential, to avoid a retry storm.',
    next: 'Resolve the credential, then release its queue from the decisions screen.',
    who: 'Platform operator',
    to: '/superadmin/zatca/attention',
  },
  REVOKED: {
    cause: 'The credential was revoked.',
    doing: 'Nothing can be reported under it again.',
    next: 'Settle its open documents one by one, then re-onboard the terminal for a new credential.',
    who: 'Platform operator',
    to: '/superadmin/zatca/attention',
    danger: true,
  },
  EXPIRED: {
    cause: 'The production certificate passed its notAfter date.',
    doing: 'Nothing is being reported on it.',
    next: 'Renew. A renewal carries the chain across the renewed and renewing credential, so the PIH stays continuous.',
    who: 'Platform',
  },
}

/**
 * Onboarding, as a thing to act on rather than a status column.
 *
 * The OTP step belongs to the merchant owner in their own dashboard, so this
 * screen does not try to take it over. What it adds is the part nobody owns
 * today: noticing that a terminal has been sitting in a side exit for two
 * days, and saying whose move it is.
 */
export function ZatcaOnboardingBoard() {
  const devices = usePanel(() => zatcaService.devices(), [])
  const rows = devices.data ?? []

  const byStep = useMemo(() => ONBOARDING_STEPS.map((s) => ({
    ...s, devices: rows.filter((d) => s.states.includes(d.onboarding)),
  })), [rows])

  const stuck = useMemo(() => rows
    .filter((d) => RECOVERY[d.onboarding])
    .sort((a, b) => (a.lastContactAt ?? '').localeCompare(b.lastContactAt ?? '')), [rows])

  return (
    <div>
      <PageHeader title="Onboarding" icon={Route}
                  description="Where every terminal stands on the way to a production credential, and whose move it is when it stops." />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />

        <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
               skeleton={<Skeleton rows={5} columns={5} />}>

          {/* The pipeline, as five columns. A terminal in a side exit shows
              on the step it fell out of, not in a bucket of its own. */}
          <div className="grid gap-3 mb-3"
               style={{ gridTemplateColumns: `repeat(${ONBOARDING_STEPS.length}, minmax(0, 1fr))` }}>
            {byStep.map((s) => (
              <div key={s.key} className="rounded-xl border p-3" style={CARD}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest truncate"
                     style={{ color: 'var(--text3)' }}>{s.label}</p>
                  <span className="font-mono font-bold text-[length:calc(15px*var(--fz))]" style={{ color: 'var(--text)' }}>
                    {s.devices.length}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {s.devices.map((d) => {
                    const st = ONBOARDING_STATE[d.onboarding]
                    return (
                      <li key={d.id} className="rounded-lg border px-2 py-1.5"
                          style={{ borderColor: 'var(--border)',
                                   background: RECOVERY[d.onboarding] ? 'var(--bg2)' : undefined }}>
                        <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>
                          {d.name}
                        </p>
                        <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>
                          {d.merchantName}
                        </p>
                        <span className="inline-flex items-center gap-1.5 mt-0.5"
                              style={{ fontSize: 11.5, color: 'var(--text2)' }}>
                          <span className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ background: st?.tone }} />
                          {st?.label}
                        </span>
                      </li>
                    )
                  })}
                  {s.devices.length === 0 && (
                    <li className="flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] py-1"
                        style={{ color: 'var(--text3)' }}>
                      <CircleDashed className="w-3.5 h-3.5" /> none
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </div>

          <ChartCard title="Stopped, and whose move it is"
                     subtitle="Side exits from ZatcaOnboardingState, with the recovery the kit prescribes">
            {stuck.length === 0 ? (
              <div className="py-12 flex flex-col items-center gap-2 text-center px-6">
                <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--success)' }} />
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                  No terminal is stuck
                </p>
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Everything is either moving or already active.
                </p>
              </div>
            ) : (
              <ul>
                {stuck.map((d) => {
                  const r = RECOVERY[d.onboarding]
                  const st = ONBOARDING_STATE[d.onboarding]
                  return (
                    <li key={d.id} className="px-5 py-4"
                        style={{ borderBottom: '1px solid var(--border)' }}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[length:calc(12.5px*var(--fz))] font-bold flex items-center gap-2"
                             style={{ color: 'var(--text)' }}>
                            <TerminalIcon className="w-3.5 h-3.5 shrink-0"
                                          style={{ color: r.danger ? 'var(--danger)' : 'var(--warning)' }} />
                            {d.merchantName} · {d.name}
                          </p>
                          <span className="inline-flex items-center gap-1.5 mt-1"
                                style={{ fontSize: 12.5, color: 'var(--text2)' }}>
                            <span className="w-1.5 h-1.5 rounded-full"
                                  style={{ background: st?.tone }} />
                            {st?.label}
                            <span style={{ color: 'var(--text3)' }}>
                              · last contact {d.lastContactAt ? `${ago(d.lastContactAt)} ago` : 'never'}
                            </span>
                          </span>
                        </div>
                        <span className="px-2 py-1 rounded-lg text-[length:calc(12.5px*var(--fz))] shrink-0"
                              style={{ background: 'var(--bg2)', color: 'var(--text2)' }}>
                          {r.who}
                        </span>
                      </div>

                      <dl className="mt-2.5 grid gap-x-5 gap-y-1"
                          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                        {[['Why it stopped', r.cause],
                          ['What the relay is doing', r.doing],
                          ['What moves it on', r.next]].map(([k, v]) => (
                          <div key={k}>
                            <dt className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                                style={{ color: 'var(--text3)' }}>{k}</dt>
                            <dd className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{v}</dd>
                          </div>
                        ))}
                      </dl>

                      {r.to && (
                        <Link to={r.to} className="inline-block mt-2 text-[length:calc(12.5px*var(--fz))]"
                              style={{ color: 'var(--primary)' }}>
                          Open the decisions queue →
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </ChartCard>

          <p className="text-[length:calc(12.5px*var(--fz))] mt-3" style={{ color: 'var(--text3)' }}>
            The OTP itself is entered by the merchant owner in their own dashboard
            (<span className="font-mono text-[length:calc(11.5px*var(--fz))]">POST /owner/api/devices/{'{deviceId}'}/zatca/activations</span>).
            This console watches the outcome; it does not hold merchant OTPs, and should not.
            {' '}{num(rows.length)} terminals tracked.
          </p>
        </Async>
      </div>
    </div>
  )
}
