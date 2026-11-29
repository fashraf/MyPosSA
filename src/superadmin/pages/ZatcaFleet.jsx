import { useState } from 'react'
import { Pager, usePaged } from '../ayn'
import {
  Building2, CheckCircle2, Cpu, FileCheck2, KeyRound, ScrollText, ShieldCheck,
  Signal, SignalZero, X,
} from 'lucide-react'
import {
  CREDENTIAL_STATE, DOCUMENT_TYPE, ENVIRONMENTS, ONBOARDING_STATE,
  ONBOARDING_STEPS, REPORTING_STATE, SAMPLES, zatcaService,
} from '../services/zatca'
import { Async, ChartCard, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import Copyable from '../components/Copyable'
import { ago, num, onDate, sar, usePanel, when } from '../lib'
import { Countdown, SimulationBanner, StateChip, Td, Th, ZATCA_NAV } from './Zatca'
import DataTable from '../../lib/DataTable'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const Env = ({ value }) => {
  const e = ENVIRONMENTS[value] ?? { label: value, tone: 'var(--text3)' }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[length:calc(12.5px*var(--fz))]"
          style={{ color: 'var(--text2)' }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: e.tone }} />
      {e.label}
    </span>
  )
}

const Onboarding = ({ value }) => {
  const s = ONBOARDING_STATE[value] ?? { label: value, tone: 'var(--text3)' }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[length:calc(12.5px*var(--fz))]"
          style={{ color: 'var(--text2)' }} title={s.meaning}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.tone }} />
      {s.label}
    </span>
  )
}

/*─────────────────────────────────────────────────────────────── merchants ──*/

/**
 * One row per merchant, with its own VAT number, environment and onboarding
 * state. Credentials are never shown — not even redacted. A console that
 * renders a masked secret still had the secret in the response.
 */
export function ZatcaMerchants() {
  const rows = usePanel(() => zatcaService.merchants(), [])
  const [open, setOpen] = useState(null)

  const columns = [
    { key: 'name', label: 'Merchant',
      render: (r) => (
        <div className="min-w-0">
          <p className="font-medium truncate" style={{ color: 'var(--text)' }}>{r.name}</p>
          <p className="truncate" style={{ color: 'var(--text3)' }} dir="rtl">{r.nameAr}</p>
        </div>
      ) },
    { key: 'vat', label: 'VAT number', render: (r) => <Copyable value={r.vat} /> },
    { key: 'city', label: 'City' },
    { key: 'environment', label: 'Environment', render: (r) => <Env value={r.environment} /> },
    { key: 'onboarding', label: 'Onboarding', render: (r) => <Onboarding value={r.onboarding} /> },
    { key: 'devices', label: 'Terminals',
      render: (r) => (
        <span className="font-mono">
          {num(r.devices)}
          {r.devicesOffline > 0 && (
            <span style={{ color: 'var(--warning)' }}> · {num(r.devicesOffline)} offline</span>
          )}
        </span>
      ) },
    { key: 'open', label: 'Open', sortValue: (r) => r.open,
      render: (r) => (
        <span className="font-mono" style={{ color: r.overdue ? 'var(--danger)' : 'var(--text2)' }}>
          {num(r.open)}{r.overdue > 0 && ` (${num(r.overdue)} late)`}
        </span>
      ) },
  ]

  return (
    <div>
      <PageHeader title="Merchants" icon={Building2}
                  description="Each with its own VAT registration, environment and ZATCA onboarding. Nothing is shared between them." />
      <SubNav items={ZATCA_NAV} />
      <div className="mt-4">
        <SimulationBanner />
        <div className="rounded-xl border" style={CARD}>
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={6} columns={6} />}>
            <DataTable columns={columns} rows={rows.data ?? []}
                       searchKeys={['name', 'nameAr', 'vat', 'cr', 'city', 'id']}
                       initialSort={{ key: 'open', dir: 'desc' }}
                       onRowClick={setOpen} empty="No merchants." />
          </Async>
        </div>
      </div>
      {open && <MerchantSheet merchant={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function MerchantSheet({ merchant: m, onClose }) {
  const devices = usePanel(() => zatcaService.devices(), [])
  const mine = (devices.data ?? []).filter((d) => d.merchantId === m.id)

  return (
    <Sheet title={m.name} subtitle={`${m.id} · VAT ${m.vat}`} onClose={onClose}>
      <Section title="Registration">
        <Facts rows={[
          ['Business name (Arabic)', <span dir="rtl">{m.nameAr}</span>],
          ['VAT registration', <Copyable value={m.vat} />],
          ['CR number', <Copyable value={m.cr} />],
          ['Address', `${m.building} ${m.street}, ${m.district}, ${m.city} ${m.postal}, ${m.country}`],
          ['Contact', `${m.poc} · ${m.email} · ${m.phone}`],
        ]} />
      </Section>

      <Section title="ZATCA">
        <Facts rows={[
          ['Environment', <Env value={m.environment} />],
          ['Gateway', <span className="font-mono text-[length:calc(11.5px*var(--fz))]">{ENVIRONMENTS[m.environment]?.base}</span>],
          ['Onboarding state', <Onboarding value={m.onboarding} />],
          ['Certificate expires', m.notAfter ? onDate(m.notAfter) : 'No production certificate yet'],
        ]} />
        <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
          CSIDs and private keys are not readable from this console. The device key is generated
          inside the terminal and cannot be exported; the CSID secret is held by Central,
          encrypted under its KEK.
        </p>
      </Section>

      <Section title={`Terminals (${mine.length})`}>
        <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
               skeleton={<Skeleton rows={3} />} empty={mine.length === 0}
               emptyProps={{ title: 'No terminals registered' }}>
          <ul>
            {mine.map((d) => (
              <li key={d.id} className="py-2 flex items-center gap-3"
                  style={{ borderBottom: '1px solid var(--border)' }}>
                {d.online
                  ? <Signal className="w-4 h-4 shrink-0" style={{ color: 'var(--success)' }} />
                  : <SignalZero className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />}
                <div className="min-w-0 flex-1">
                  <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>{d.name}</p>
                  <p className="text-[length:calc(12.5px*var(--fz))] truncate font-mono" style={{ color: 'var(--text3)' }}>
                    {d.serial} · ICV {num(d.icv)}
                  </p>
                </div>
                {d.onDevice > 0 && (
                  <span className="font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>
                    {num(d.onDevice)} held
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Async>
      </Section>
    </Sheet>
  )
}

/*──────────────────────────────────────────────────────────────── terminals ──*/

/**
 * The EGS register.
 *
 * ICV and PIH are shown per device and never aggregated, because they are per
 * device: one chain shared between two terminals breaks both, and the break
 * only surfaces when ZATCA rejects.
 */
export function ZatcaDevices() {
  const rows = usePanel(() => zatcaService.devices(), [])
  const [open, setOpen] = useState(null)

  const columns = [
    { key: 'name', label: 'Terminal',
      render: (r) => (
        <div className="flex items-center gap-2 min-w-0">
          {r.online
            ? <Signal className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--success)' }} />
            : <SignalZero className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--danger)' }} />}
          <div className="min-w-0">
            <p className="font-medium truncate" style={{ color: 'var(--text)' }}>{r.name}</p>
            <p className="truncate font-mono" style={{ color: 'var(--text3)' }}>{r.serial}</p>
          </div>
        </div>
      ) },
    { key: 'merchantName', label: 'Merchant' },
    { key: 'environment', label: 'Environment', render: (r) => <Env value={r.environment} /> },
    { key: 'credentialState', label: 'Credential',
      render: (r) => {
        if (!r.credentialState) {
          return <span style={{ color: 'var(--text3)' }}>Not onboarded</span>
        }
        const c = CREDENTIAL_STATE[r.credentialState]
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: c?.tone }} />
            {c?.label} <span style={{ color: 'var(--text3)' }}>· gen {r.generation}</span>
          </span>
        )
      } },
    { key: 'icv', label: 'ICV', sortValue: (r) => r.icv,
      render: (r) => <span className="font-mono">{num(r.icv)}</span> },
    { key: 'lastContactAt', label: 'Last contact',
      sortValue: (r) => (r.lastContactAt ? new Date(r.lastContactAt).getTime() : 0),
      render: (r) => (
        <span style={{ color: r.online ? 'var(--text2)' : 'var(--danger)' }}>
          {r.lastContactAt ? `${ago(r.lastContactAt)} ago` : 'never'}
        </span>
      ) },
    { key: 'onDevice', label: 'Held', sortValue: (r) => r.onDevice,
      render: (r) => (
        <span className="font-mono" style={{ color: r.onDevice ? 'var(--warning)' : 'var(--text3)' }}>
          {num(r.onDevice)}
        </span>
      ) },
    { key: 'atCentral', label: 'In queue', sortValue: (r) => r.atCentral,
      render: (r) => <span className="font-mono">{num(r.atCentral)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Terminals" icon={Cpu}
                  description="Every EGS device, its credential and its own ICV / PIH chain. Counters are never shared between terminals." />
      <SubNav items={ZATCA_NAV} />
      <div className="mt-4">
        <SimulationBanner />
        <div className="rounded-xl border" style={CARD}>
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={8} columns={7} />}>
            <DataTable columns={columns} rows={rows.data ?? []}
                       searchKeys={['name', 'serial', 'merchantName', 'id', 'credentialId']}
                       initialSort={{ key: 'onDevice', dir: 'desc' }}
                       onRowClick={setOpen} empty="No terminals registered." />
          </Async>
        </div>
      </div>
      {open && <DeviceSheet device={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function DeviceSheet({ device: d, onClose }) {
  const step = ONBOARDING_STEPS.findIndex((s) => s.states.includes(d.onboarding))

  return (
    <Sheet title={d.name} subtitle={`${d.id} · ${d.serial}`} onClose={onClose}>
      <Section title="Onboarding">
        {/* The five stages, with the one it is on. The states come from
            ZatcaOnboardingState, so a side exit lands on its own stage
            rather than nowhere. */}
        <ol className="flex flex-wrap gap-1.5">
          {ONBOARDING_STEPS.map((s, i) => {
            const done = step > i
            const here = step === i
            return (
              <li key={s.key} className="px-2.5 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                  style={here
                    ? { borderColor: ONBOARDING_STATE[d.onboarding]?.tone,
                        background: 'var(--card2)', color: 'var(--text)' }
                    : { borderColor: 'var(--border)',
                        color: done ? 'var(--success)' : 'var(--text3)' }}>
                {done && '✓ '}{s.label}
              </li>
            )
          })}
        </ol>
        <div className="mt-2">
          <Onboarding value={d.onboarding} />
          {ONBOARDING_STATE[d.onboarding]?.meaning && (
            <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
              {ONBOARDING_STATE[d.onboarding].meaning}
            </p>
          )}
        </div>
      </Section>

      <Section title="Credential">
        <Facts rows={[
          ['Credential', d.credentialId
            ? <Copyable value={d.credentialId} /> : 'None issued'],
          ['State', d.credentialState
            ? CREDENTIAL_STATE[d.credentialState]?.label : '—'],
          ['Generation', d.generation],
          ['Certificate expires', d.notAfter ? onDate(d.notAfter) : '—'],
          ['Environment', <Env value={d.environment} />],
        ]} />
      </Section>

      <Section title="Invoice chain">
        <Facts rows={[
          ['Invoice counter (ICV)', <span className="font-mono">{num(d.icv)}</span>],
          ['Previous invoice hash (PIH)', d.pih
            ? <Copyable value={d.pih} label={`${d.pih.slice(0, 24)}…`} />
            : 'No documents signed yet'],
          ['Last upload', d.lastUploadAt ? when(d.lastUploadAt) : 'never'],
          ['Last contact', d.lastContactAt ? `${when(d.lastContactAt)} (${ago(d.lastContactAt)} ago)` : 'never'],
        ]} />
        <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
          PIH on the terminal is base64(hex(sha256)) — 88 characters. The declared invoice hash is
          base64 of the raw digest — 44. They are compared as the raw 32 bytes, never as strings.
        </p>
      </Section>

      {(d.onDevice > 0 || !d.online) && (
        <Section title="Backlog">
          <div className="rounded-lg border px-3 py-2"
               style={{ background: d.online ? 'var(--card2)' : 'var(--danger-light)',
                        borderColor: d.online ? 'var(--border)' : 'var(--danger)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
              <strong>{num(d.onDevice)}</strong> signed document(s) held on this terminal
              {d.online
                ? ', waiting for its next upload poll.'
                : ' — and it is not reachable.'}
            </p>
            {d.blockedBy && (
              <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--danger)' }}>{d.blockedBy}</p>
            )}
          </div>
        </Section>
      )}

      <Section title="Compliance samples">
        <ul className="space-y-1">
          {SAMPLES.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))]"
                style={{ color: 'var(--text2)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0"
                           style={{ color: d.onboarding === 'ACTIVE' ? 'var(--success)' : 'var(--text3)' }} />
              {s.label} <span className="font-mono" style={{ color: 'var(--text3)' }}>({s.documentType})</span>
            </li>
          ))}
        </ul>
        <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text3)' }}>
          Simplified documents only. Standard B2B clearance is not implemented — an upload carrying
          clearance flags is refused with <span className="font-mono">422 clearance_not_supported</span>.
        </p>
      </Section>
    </Sheet>
  )
}

/*──────────────────────────────────────────────────────────────── documents ──*/

/** Every document, settled or not, with the authority's own messages. */
export function ZatcaDocuments() {
  const rows = usePanel(() => zatcaService.documents(), [])
  const [open, setOpen] = useState(null)

  const columns = [
    { key: 'icv', label: 'ICV', sortValue: (r) => r.icv,
      render: (r) => <span className="font-mono">{num(r.icv)}</span> },
    { key: 'merchantName', label: 'Merchant' },
    { key: 'deviceName', label: 'Terminal' },
    { key: 'documentType', label: 'Type', render: (r) => DOCUMENT_TYPE[r.documentType] },
    { key: 'state', label: 'State',
      render: (r) => (r.onDevice
        ? <span style={{ color: 'var(--warning)' }}>On terminal</span>
        : <StateChip state={r.state} />) },
    { key: 'issuedAt', label: 'Issued', sortValue: (r) => new Date(r.issuedAt).getTime(),
      render: (r) => when(r.issuedAt) },
    { key: 'deadlineAt', label: 'Deadline', sortValue: (r) => r.minutesLeft,
      render: (r) => (REPORTING_STATE[r.state]?.tier === 'settled' && !r.onDevice
        ? <span style={{ color: 'var(--text3)' }}>—</span>
        : <Countdown minutes={r.minutesLeft} />) },
    { key: 'totalH', label: 'Total', sortValue: (r) => r.totalH,
      render: (r) => <span className="font-mono">{sar(r.totalH)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Documents" icon={FileCheck2}
                  description="Every signed document and where it stands with the authority." />
      <SubNav items={ZATCA_NAV} />
      <div className="mt-4">
        <SimulationBanner />
        <div className="rounded-xl border" style={CARD}>
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={10} columns={8} />}>
            <DataTable columns={columns} rows={rows.data ?? []}
                       searchKeys={['merchantName', 'deviceName', 'uuid', 'documentId', 'credentialId']}
                       filters={[{ key: 'state', label: 'State' },
                                 { key: 'merchantName', label: 'Merchant' }]}
                       initialSort={{ key: 'issuedAt', dir: 'desc' }}
                       pageSize={15} onRowClick={setOpen} empty="No documents." />
          </Async>
        </div>
      </div>
      {open && <DocumentSheet doc={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function DocumentSheet({ doc: d, onClose }) {
  return (
    <Sheet title={`ICV ${num(d.icv)}`}
           subtitle={`${d.merchantName} · ${d.deviceName}`} onClose={onClose}>
      <Section title="Document">
        <Facts rows={[
          ['UUID', <Copyable value={d.uuid} />],
          ['Invoice hash', <Copyable value={d.invoiceHash} label={`${d.invoiceHash.slice(0, 20)}…`} />],
          ['Type', `${DOCUMENT_TYPE[d.documentType]} (${d.documentType})`],
          ['Credential', d.credentialId ? <Copyable value={d.credentialId} /> : '—'],
          ['Total', <span className="font-mono">{sar(d.totalH)}</span>],
          ['Issued', when(d.issuedAt)],
        ]} />
      </Section>

      <Section title="Reporting">
        {d.onDevice ? (
          <div className="rounded-lg border px-3 py-2"
               style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
              Central has never seen this document. It is signed and sitting on the terminal, which
              holds its own durable queue and deadline countdown. Nothing here can report it.
            </p>
          </div>
        ) : (
          <>
            <Facts rows={[
              ['State', <StateChip state={d.state} />],
              ['What that means', <span style={{ color: 'var(--text3)' }}>
                {REPORTING_STATE[d.state]?.meaning}</span>],
              ['Attempts', <span className="font-mono">{d.attempts}</span>],
              ['Deadline', `${when(d.deadlineAt)} · `],
              ['Reported at', d.reportedAt ? when(d.reportedAt) : '—'],
              ['PIH gap', d.pihGap
                ? <span style={{ color: 'var(--warning)' }}>
                    Flagged. A gap is never a refusal — refusing would burn the 24-hour window.
                  </span>
                : 'No'],
            ]} />
          </>
        )}
      </Section>

      {d.messages?.length > 0 && (
        <Section title="Authority messages">
          <ul className="space-y-2">
            {d.messages.map((m, i) => (
              <li key={i} className="rounded-lg border px-3 py-2"
                  style={{ background: 'var(--card2)',
                           borderColor: m.type === 'ERROR' ? 'var(--danger)' : 'var(--border)' }}>
                <p className="text-[length:calc(12.5px*var(--fz))] font-mono" style={{
                  color: m.type === 'ERROR' ? 'var(--danger)' : 'var(--warning)' }}>
                  {m.code} · {m.category}
                </p>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{m.message}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {d.state === 'REJECTED' && (
        <Section title="What happens now">
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            Rejected is final. Central never sends this document again and no operator transition
            exists for it. The terminal issues a corrective credit note (381) or debit note (383)
            referencing it, as a new document with the next ICV.
          </p>
        </Section>
      )}
    </Sheet>
  )
}

/*────────────────────────────────────────────────────────────── diagnostics ──*/

/**
 * The relay's request log.
 *
 * OTPs, CSID secrets and signed payloads never appear. They are redacted
 * where the row is written, not where it is displayed — a log that holds a
 * secret is a leak whether or not a screen renders it.
 */
export function ZatcaLogs() {
  const rows = usePanel(() => zatcaService.logs(), [])

  const tone = (s) => (s >= 500 ? 'var(--danger)' : s >= 400 ? 'var(--warning)' : 'var(--success)')

  const pg = usePaged((rows.data ?? []))
  return (
    <div>
      <PageHeader title="Diagnostics" icon={ScrollText}
                  description="Calls between the terminals, Central and the authority. Secrets are redacted at the source." />
      <SubNav items={ZATCA_NAV} />
      <div className="mt-4">
        <SimulationBanner />

        <ChartCard title="Relay activity" subtitle="Newest first">
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={7} columns={6} />}
                 empty={(rows.data ?? []).length === 0}
                 emptyProps={{ title: 'No calls recorded', icon: CheckCircle2 }}>
            <div className="overflow-x-auto">
              <table className="w-full text-[length:calc(12.5px*var(--fz))]">
                <thead>
                  <tr style={{ color: 'var(--text3)' }}>
                    <Th>When</Th><Th>Merchant</Th><Th>Terminal</Th><Th>Operation</Th>
                    <Th>Status</Th><Th>Code</Th><Th>Detail</Th><Th right>Took</Th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((l) => (
                    <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <Td>{when(l.at)}</Td>
                      <Td>{l.merchantName}</Td>
                      <Td>{l.deviceName}</Td>
                      <Td>{l.endpointLabel}</Td>
                      <Td><span className="font-mono font-bold" style={{ color: tone(l.status) }}>
                        {l.status}</span></Td>
                      <Td mono>{l.code ?? '—'}</Td>
                      <Td>{l.message}</Td>
                      <Td mono right>{l.ms} ms</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager p={pg} />
            </div>
          </Async>
        </ChartCard>

        <div className="rounded-xl border px-4 py-3 mt-3" style={CARD}>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold mb-1.5" style={{ color: 'var(--text)' }}>
            <KeyRound className="w-3.5 h-3.5 inline me-1.5" style={{ color: 'var(--primary)' }} />
            Codes worth recognising
          </p>
          <ul className="grid gap-x-6 gap-y-1"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
            {[
              ['otp_rejected', 'HTTP 400, not 401. The OTP is never retried — the owner enters a new one.'],
              ['icv_conflict', 'Same terminal, credential and ICV with a different hash. The stored document is never overwritten.'],
              ['uuid_conflict', 'That UUID already belongs to another document.'],
              ['document_mismatch', 'A declared field does not match the signed XML.'],
              ['clearance_not_supported', 'Standard B2B clearance is not implemented.'],
              ['credential_not_active', 'The credential is blocked, retired or revoked.'],
              ['zatca_vault_unavailable', 'Central cannot read its KEK file. Nothing was stored.'],
            ].map(([code, text]) => (
              <li key={code} className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                <span className="font-mono" style={{ color: 'var(--text2)' }}>{code}</span> — {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

/*──────────────────────────────────────────────────────────── small atoms ──*/

function Sheet({ title, subtitle, children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: 'rgba(15,23,42,.55)' }}
         onClick={onClose}>
      <div className="h-full w-full max-w-[560px] overflow-y-auto border-s"
           onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <header className="px-5 py-3.5 flex items-start justify-between gap-3 sticky top-0"
                style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)' }}>
          <div className="min-w-0">
            <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest truncate"
                style={{ color: 'var(--text)' }}>{title}</h3>
            {subtitle && (
              <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5 truncate" style={{ color: 'var(--text3)' }}>{subtitle}</p>
            )}
          </div>
          <button onClick={onClose} style={{ color: 'var(--text3)' }}><X className="w-4 h-4" /></button>
        </header>
        <div className="p-5 space-y-5">{children}</div>
      </div>
    </div>
  )
}

const Section = ({ title, children }) => (
  <section>
    <h4 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
        style={{ color: 'var(--text3)' }}>{title}</h4>
    {children}
  </section>
)

const Facts = ({ rows }) => (
  <dl>
    {rows.map(([k, v], i) => (
      <div key={i} className="flex items-start gap-3 py-1.5"
           style={{ borderBottom: '1px solid var(--border)' }}>
        <dt className="text-[length:calc(12.5px*var(--fz))] w-[170px] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
        <dd className="text-[length:calc(12.5px*var(--fz))] min-w-0 flex-1" style={{ color: 'var(--text2)' }}>{v}</dd>
      </div>
    ))}
  </dl>
)
