import { useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, Check, ClipboardList, Lock, Plus, X,
} from 'lucide-react'
import {
  FIELD_RULES, REGISTRATION_STATUS, adminService, isBound, validateMerchant,
} from '../services/zatcaAdmin'
import { CREDENTIAL_STATE, ENVIRONMENTS, MIN_REASON, ONBOARDING_STATE,
         SAMPLES, zatcaService } from '../services/zatca'
import { Async, ChartCard, PageHeader, Skeleton } from '../components'
import SubNav from '../components/SubNav'
import SearchSelect from '../components/SearchSelect'
import Copyable from '../components/Copyable'
import { num, onDate, usePanel, when } from '../lib'
import { useToast } from '../toast'
import { Confirm, SimulationBanner, ZATCA_NAV } from './Zatca'
import DataTable from '../../lib/DataTable'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

export const RegStatus = ({ status }) => {
  const s = REGISTRATION_STATUS[status] ?? { label: status, tone: 'var(--text3)' }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[length:calc(12.5px*var(--fz))]"
          style={{ color: 'var(--text2)' }} title={s.meaning}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: s.tone }} />
      {s.label}
    </span>
  )
}

/*─────────────────────────────────────────────────────────────────── list ──*/

/**
 * Every ZATCA registration, one per terminal.
 *
 * One per terminal because that is what a credential is issued against: a
 * merchant with three tills has three registrations, three ICV chains and
 * three certificates, and merging them in a list would hide exactly the
 * thing that goes wrong.
 */
export function ZatcaRegistrations() {
  const [status, setStatus] = useState('all')
  const [environment, setEnvironment] = useState('all')
  const rows = usePanel(() => adminService.registrations({ status, environment }),
                        [status, environment])
  const [open, setOpen] = useState(null)
  const [creating, setCreating] = useState(false)

  const columns = [
    { key: 'id', label: 'Registration', render: (r) => <Copyable value={r.id} /> },
    { key: 'merchantName', label: 'Merchant',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate" style={{ color: 'var(--text)' }}>{r.merchantName}</p>
          <p className="truncate font-mono" style={{ color: 'var(--text3)' }}>{r.vat}</p>
        </div>
      ) },
    { key: 'deviceName', label: 'EGS device',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate" style={{ color: 'var(--text)' }}>{r.deviceName}</p>
          <p className="truncate font-mono" style={{ color: 'var(--text3)' }}>{r.serial}</p>
        </div>
      ) },
    { key: 'environment', label: 'Environment',
      render: (r) => ENVIRONMENTS[r.environment]?.label ?? r.environment },
    { key: 'complianceCsid', label: 'Compliance',
      render: (r) => <Dot ok={r.complianceCsid === 'issued'} yes="Issued" no="None" /> },
    { key: 'productionCsid', label: 'Production',
      render: (r) => <Dot ok={r.credentialState === 'ACTIVE'} yes="Active"
                          no={r.productionCsid === 'issued' ? CREDENTIAL_STATE[r.credentialState]?.label : 'None'} /> },
    { key: 'notAfter', label: 'Expires',
      sortValue: (r) => (r.notAfter ? new Date(r.notAfter).getTime() : 0),
      render: (r) => {
        if (!r.notAfter) return <span style={{ color: 'var(--text3)' }}>—</span>
        const days = Math.round((new Date(r.notAfter) - Date.now()) / 864e5)
        return (
          <span style={{ color: days < 60 ? 'var(--warning)' : 'var(--text2)' }}>
            {onDate(r.notAfter)}{days < 60 && ` · ${days}d`}
          </span>
        )
      } },
    { key: 'status', label: 'Status', render: (r) => <RegStatus status={r.status} /> },
    { key: 'updatedAt', label: 'Updated',
      sortValue: (r) => new Date(r.updatedAt).getTime(), render: (r) => when(r.updatedAt) },
  ]

  return (
    <div>
      <PageHeader
        title="ZATCA registrations" icon={ClipboardList}
        description="One registration per EGS device — that is what a certificate is issued against."
        filters={
          <>
            <div style={{ width: 190 }}>
              <SearchSelect value={status} onChange={(v) => setStatus(v ?? 'all')} clearable={false}
                            options={[{ value: 'all', label: 'Any status' },
                              ...Object.entries(REGISTRATION_STATUS)
                                .map(([k, v]) => ({ value: k, label: v.label }))]} />
            </div>
            <div style={{ width: 160 }}>
              <SearchSelect value={environment} onChange={(v) => setEnvironment(v ?? 'all')}
                            clearable={false}
                            options={[{ value: 'all', label: 'Any environment' },
                              ...Object.entries(ENVIRONMENTS)
                                .map(([k, v]) => ({ value: k, label: v.label }))]} />
            </div>
          </>
        }
        actions={
          <button onClick={() => setCreating(true)}
                  className="px-3 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5"
                  style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Plus className="w-4 h-4" /> New registration
          </button>
        }
      />
      <SubNav items={ZATCA_NAV} />

      <div className="mt-4">
        <SimulationBanner />
        <div className="rounded-xl border" style={CARD}>
          <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
                 skeleton={<Skeleton rows={8} columns={8} />}>
            <DataTable columns={columns} rows={rows.data ?? []}
                       searchKeys={['id', 'merchantName', 'vat', 'deviceName', 'serial', 'credentialId']}
                       initialSort={{ key: 'updatedAt', dir: 'desc' }}
                       pageSize={25} onRowClick={setOpen} empty="No registrations." />
          </Async>
        </div>
      </div>

      {open && <RegistrationDetail reg={open} onClose={() => setOpen(null)}
                                   onChanged={() => { setOpen(null); rows.retry() }} />}
      {creating && <RegistrationWizard onClose={() => setCreating(false)}
                                       onDone={() => { setCreating(false); rows.retry() }} />}
    </div>
  )
}

const Dot = ({ ok, yes, no }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span className="w-1.5 h-1.5 rounded-full"
          style={{ background: ok ? 'var(--success)' : 'var(--text3)' }} />
    {ok ? yes : no}
  </span>
)

/*──────────────────────────────────────────────────── the update page §8.3 ──*/

/**
 * The registration, in the brief's four sections.
 *
 * Section B's identity fields are shown but locked. They are bound into the
 * certificate: change a VAT number after issue and the certificate no longer
 * describes the merchant, so ZATCA needs a new one. Letting someone edit them
 * here would mean discovering that when reporting starts failing.
 */
function RegistrationDetail({ reg, onClose, onChanged }) {
  const toast = useToast()
  const [tab, setTab] = useState('merchant')
  const [confirm, setConfirm] = useState(null)
  const merchant = usePanel(() => zatcaService.merchant(reg.merchantId), [reg.merchantId])
  const audit = usePanel(() => adminService.audit(), [])

  const m = merchant.data ?? {}
  const history = (audit.data ?? []).filter(
    (a) => a.merchantId === reg.merchantId && (!a.deviceId || a.deviceId === reg.deviceId))

  const act = async (to, reason) => {
    await adminService.setStatus({ id: reg.id, to, reason })
    toast.success(`${reg.id} is now ${REGISTRATION_STATUS[to]?.label ?? to}`,
                  'Recorded in the audit trail.')
    onChanged()
  }

  const TABS = [['merchant', 'A · Merchant'], ['egs', 'B · EGS'],
                ['cert', 'C · Certificate'], ['history', 'D · History']]

  return (
    <>
      <div className="fixed inset-0 z-40 flex justify-end" style={{ background: 'rgba(15,23,42,.55)' }}
           onClick={onClose}>
        <div className="h-full w-full max-w-[620px] overflow-y-auto border-s"
             onClick={(e) => e.stopPropagation()}
             style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <header className="px-5 py-3.5 sticky top-0 z-10"
                  style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)' }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                    style={{ color: 'var(--text)' }}>{reg.id}</h3>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5 truncate" style={{ color: 'var(--text3)' }}>
                  {reg.merchantName} · {reg.deviceName}
                </p>
              </div>
              <button onClick={onClose} style={{ color: 'var(--text3)' }}><X className="w-4 h-4" /></button>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <RegStatus status={reg.status} />
              <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                {ENVIRONMENTS[reg.environment]?.label}
              </span>
            </div>
            <div className="flex mt-2 -mb-3.5">
              {TABS.map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)}
                        className="px-3 py-2 text-[length:calc(12.5px*var(--fz))] font-medium whitespace-nowrap"
                        style={tab === k
                          ? { color: 'var(--primary)', borderBottom: '2px solid var(--primary)' }
                          : { color: 'var(--text3)' }}>{label}</button>
              ))}
            </div>
          </header>

          <div className="p-5 space-y-5">
            {tab === 'merchant' && (
              <>
                <Facts rows={[
                  ['Legal name', <Locked v={m.name} />],
                  ['Legal name (Arabic)', <Locked v={<span dir="rtl">{m.nameAr}</span>} />],
                  ['VAT registration', <Locked v={m.vat} mono />],
                  ['Commercial registration', <Locked v={m.cr} mono />],
                  ['Address', <Locked v={`${m.building} ${m.street}, ${m.district}, ${m.city} ${m.postal}, ${m.country}`} />],
                  ['Contact person', m.poc],
                  ['Email', m.email],
                  ['Phone', m.phone],
                ]} />
                <Note>
                  Contact details may be changed without restarting onboarding. The locked fields
                  are bound into the certificate — changing one means a new certificate, so they
                  are changed through re-registration, not here.
                </Note>
              </>
            )}

            {tab === 'egs' && (
              <>
                <Facts rows={[
                  ['Device', reg.deviceName],
                  ['Serial number', <Locked v={reg.serial} mono />],
                  ['Environment', <Locked v={ENVIRONMENTS[reg.environment]?.label} />],
                  ['Gateway', <span className="font-mono text-[length:calc(11.5px*var(--fz))]">{ENVIRONMENTS[reg.environment]?.base}</span>],
                  ['Invoice counter (ICV)', <span className="font-mono">{num(reg.icv)}</span>],
                  ['Onboarding state', ONBOARDING_STATE[reg.onboarding]?.label ?? reg.onboarding],
                ]} />
                <Note>
                  The CSR is built on the terminal from a key generated in its hardware keystore.
                  That key cannot be exported, so no CSR is composed here — and the kit does not
                  document the ZATCA subject fields, which would have to be invented.
                </Note>
              </>
            )}

            {tab === 'cert' && (
              <>
                <Facts rows={[
                  ['Compliance CSID', reg.complianceCsid === 'issued' ? 'Issued' : 'Not issued'],
                  ['Production CSID', reg.credentialId
                    ? <Copyable value={reg.credentialId} /> : 'Not issued'],
                  ['Credential state', CREDENTIAL_STATE[reg.credentialState]?.label ?? '—'],
                  ['Generation', reg.generation],
                  ['Expires', reg.notAfter ? onDate(reg.notAfter) : '—'],
                ]} />
                <div>
                  <h4 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1.5"
                      style={{ color: 'var(--text3)' }}>Compliance samples</h4>
                  <ul className="space-y-1">
                    {SAMPLES.map((s) => (
                      <li key={s.id} className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))]"
                          style={{ color: 'var(--text2)' }}>
                        <Check className="w-3.5 h-3.5 shrink-0"
                               style={{ color: reg.credentialState === 'ACTIVE'
                                 ? 'var(--success)' : 'var(--text3)' }} />
                        {s.label} <span className="font-mono"
                                        style={{ color: 'var(--text3)' }}>({s.documentType})</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Note>
                  No private key, CSID secret or unmasked credential is readable from this console.
                  The secret is held by Central, encrypted under its key-encryption key.
                </Note>
              </>
            )}

            {tab === 'history' && (
              <Async loading={audit.loading} error={audit.error} onRetry={audit.retry}
                     skeleton={<Skeleton rows={4} />} empty={history.length === 0}
                     emptyProps={{ title: 'Nothing recorded for this registration yet' }}>
                <ul>
                  {history.map((a) => (
                    <li key={a.id} className="py-2.5"
                        style={{ borderBottom: '1px solid var(--border)' }}>
                      <p className="text-[length:calc(12.5px*var(--fz))] font-mono" style={{ color: 'var(--text)' }}>
                        {a.action}
                      </p>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.reason}</p>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                        {when(a.at)} · {a.actor}
                        {a.before != null && ` · ${a.before} → ${a.after}`}
                      </p>
                    </li>
                  ))}
                </ul>
              </Async>
            )}
          </div>

          <footer className="px-5 py-3 flex flex-wrap items-center gap-2 sticky bottom-0"
                  style={{ background: 'var(--card)', borderTop: '1px solid var(--border)' }}>
            {reg.status === 'draft' ? (
              <button onClick={() => setConfirm('deleted')}
                      className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                      style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>
                Delete draft
              </button>
            ) : reg.status === 'suspended' ? (
              <button onClick={() => setConfirm('complianceCsid')}
                      className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                      style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                               color: 'var(--text)' }}>
                Lift suspension
              </button>
            ) : (
              <button onClick={() => setConfirm('suspended')}
                      className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                      style={{ borderColor: 'var(--warning)', color: 'var(--warning)' }}>
                Suspend registration
              </button>
            )}
            <span className="text-[length:calc(12.5px*var(--fz))] ms-auto" style={{ color: 'var(--text3)' }}>
              Active is reached by the terminal confirming its certificate, never by hand.
            </span>
          </footer>
        </div>
      </div>

      {confirm && (
        <Confirm
          title={confirm === 'deleted' ? 'Delete this draft registration'
            : confirm === 'suspended' ? 'Suspend this registration' : 'Lift the suspension'}
          danger={confirm !== 'complianceCsid'}
          confirmLabel={confirm === 'deleted' ? 'Delete draft' : 'Confirm'}
          facts={[
            ['Merchant', reg.merchantName], ['Registration', reg.id],
            ['EGS device', `${reg.deviceName} · ${reg.serial}`],
            ['Environment', ENVIRONMENTS[reg.environment]?.label],
          ]}
          consequences={confirm === 'deleted'
            ? ['The draft is removed. Nothing exists at ZATCA for it, so nothing is revoked.',
               'Issued registrations and invoices are never deletable — only drafts.']
            : confirm === 'suspended'
            ? ['Documents on this credential stop being reported.',
               'The 24-hour deadline keeps running while it is suspended.',
               'Nothing at ZATCA changes; this is a local hold.']
            : ['Reporting resumes on the next worker cycle.']}
          guarded={reg.environment === 'core'}
          onCancel={() => setConfirm(null)}
          onConfirm={async (reason) => { await act(confirm, reason); setConfirm(null) }}
        />
      )}
    </>
  )
}

const Locked = ({ v, mono }) => (
  <span className="inline-flex items-center gap-1.5">
    <Lock className="w-3 h-3 shrink-0" style={{ color: 'var(--text3)' }} />
    <span className={mono ? 'font-mono' : undefined}>{v}</span>
  </span>
)

const Note = ({ children }) => (
  <p className="text-[length:calc(12.5px*var(--fz))] rounded-lg border px-3 py-2"
     style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text3)' }}>
    {children}
  </p>
)

const Facts = ({ rows }) => (
  <dl>
    {rows.map(([k, v], i) => (
      <div key={i} className="flex items-start gap-3 py-1.5"
           style={{ borderBottom: '1px solid var(--border)' }}>
        <dt className="text-[length:calc(12.5px*var(--fz))] w-[180px] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
        <dd className="text-[length:calc(12.5px*var(--fz))] min-w-0 flex-1" style={{ color: 'var(--text2)' }}>{v}</dd>
      </div>
    ))}
  </dl>
)

/*──────────────────────────────────────────────────────── the wizard §8.2 ──*/

const STEPS = [
  { key: 'merchant', label: 'Merchant' },
  { key: 'device', label: 'EGS device' },
  { key: 'environment', label: 'Environment' },
  { key: 'review', label: 'Review' },
  { key: 'handoff', label: 'Hand-off' },
]

/**
 * Creating a registration.
 *
 * The wizard stops at the hand-off rather than pretending to drive the whole
 * onboarding. Steps 6–14 of the brief's sequence belong to the terminal and
 * the merchant owner: the CSR is built from a key this console cannot reach,
 * and the OTP is entered in the owner's own dashboard. What the console can
 * honestly do is get the record right and say what happens next.
 */
function RegistrationWizard({ onClose, onDone }) {
  const toast = useToast()
  const merchants = usePanel(() => zatcaService.merchants(), [])
  const devices = usePanel(() => zatcaService.devices(), [])

  const [step, setStep] = useState(0)
  const [merchantId, setMerchantId] = useState(null)
  const [deviceId, setDeviceId] = useState(null)
  const [environment, setEnvironment] = useState('simulation')
  const [busy, setBusy] = useState(false)

  const merchant = (merchants.data ?? []).find((m) => m.id === merchantId)
  const free = (devices.data ?? []).filter(
    (d) => d.merchantId === merchantId && !d.credentialId)
  const device = free.find((d) => d.id === deviceId)

  const problems = merchant ? validateMerchant(merchant) : ['Choose a merchant']

  const canNext = [
    Boolean(merchant) && problems.length === 0,
    Boolean(device),
    Boolean(environment),
    true, true,
  ][step]

  const create = async () => {
    setBusy(true)
    try {
      await adminService.record({
        action: 'registration.create', merchantId, deviceId,
        before: null, after: 'draft',
        reason: `Registration drafted for ${device.name} in ${ENVIRONMENTS[environment].label}`,
      })
      toast.success('Registration drafted',
                    'The terminal builds its CSR next; the owner enters the OTP.')
      setStep(4)
    } catch (e) { toast.error('Could not create the registration', e.message) }
    finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.55)' }} onClick={onClose}>
      <div className="rounded-2xl border w-full max-w-[720px] max-h-[88vh] flex flex-col"
           onClick={(e) => e.stopPropagation()}
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <header className="px-5 py-3.5 flex items-start justify-between gap-3"
                style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <h3 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                style={{ color: 'var(--text)' }}>New ZATCA registration</h3>
            <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>
              Step {step + 1} of {STEPS.length} · {STEPS[step].label}
            </p>
          </div>
          <button onClick={onClose} style={{ color: 'var(--text3)' }}><X className="w-4 h-4" /></button>
        </header>

        <ol className="flex gap-1.5 px-5 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex-1 px-2 py-1.5 rounded-lg text-[length:calc(12.5px*var(--fz))] text-center"
                style={i === step
                  ? { background: 'var(--primary-light)', color: 'var(--primary)', fontWeight: 600 }
                  : { color: i < step ? 'var(--success)' : 'var(--text3)' }}>
              {i < step && '✓ '}{s.label}
            </li>
          ))}
        </ol>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {step === 0 && (
            <Async loading={merchants.loading} error={merchants.error} onRetry={merchants.retry}
                   skeleton={<Skeleton rows={3} />}>
              <Field label="Merchant">
                <SearchSelect value={merchantId} onChange={setMerchantId} clearable={false}
                              options={(merchants.data ?? []).map((m) => ({
                                value: m.id, label: `${m.name} · ${m.vat}` }))} />
              </Field>
              {merchant && (
                <Facts rows={[
                  ['VAT registration', <span className="font-mono">{merchant.vat}</span>],
                  ['Commercial registration', <span className="font-mono">{merchant.cr}</span>],
                  ['City', merchant.city],
                  ['Terminals already registered', num(merchant.devices)],
                ]} />
              )}
              {merchant && problems.length > 0 && (
                <Warn>
                  This merchant's record is not complete enough to register:
                  <ul className="list-disc ms-4 mt-1">
                    {problems.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                </Warn>
              )}
            </Async>
          )}

          {step === 1 && (
            <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
                   skeleton={<Skeleton rows={3} />}>
              {free.length === 0 ? (
                <Warn>
                  Every terminal belonging to this merchant already has a credential. Register a
                  new device first — a second registration against the same terminal would mean
                  two credentials sharing one ICV chain.
                </Warn>
              ) : (
                <>
                  <Field label="EGS device">
                    <SearchSelect value={deviceId} onChange={setDeviceId} clearable={false}
                                  options={free.map((d) => ({
                                    value: d.id, label: `${d.name} · ${d.serial}` }))} />
                  </Field>
                  {device && (
                    <Facts rows={[
                      ['Serial number', <span className="font-mono">{device.serial}</span>],
                      ['Invoice counter', <span className="font-mono">{num(device.icv)}</span>],
                      ['Last contact', device.lastContactAt ? when(device.lastContactAt) : 'never'],
                    ]} />
                  )}
                  <Note>
                    Each device keeps its own ICV counter and PIH chain. They are never shared,
                    and a shared chain breaks both terminals at once.
                  </Note>
                </>
              )}
            </Async>
          )}

          {step === 2 && (
            <>
              <Field label="Environment">
                <SearchSelect value={environment} onChange={setEnvironment} clearable={false}
                              options={Object.entries(ENVIRONMENTS)
                                .map(([k, v]) => ({ value: k, label: v.label }))} />
              </Field>
              <Facts rows={[
                ['Gateway', <span className="font-mono text-[length:calc(11.5px*var(--fz))]">{ENVIRONMENTS[environment].base}</span>],
                ['Credential store', environment === 'core' ? 'Production' : 'Simulation'],
              ]} />
              {environment === 'core' ? (
                <Warn>
                  Production onboarding is a separate authorized activity. The brief is explicit
                  that it should not happen during routine sandbox testing, and a production
                  credential cannot be undone by deleting a row here.
                </Warn>
              ) : (
                <Note>
                  Simulation and production have separate credential stores. A credential issued
                  here can never be used against the other gateway.
                </Note>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <Facts rows={[
                ['Merchant', merchant?.name],
                ['VAT registration', <span className="font-mono">{merchant?.vat}</span>],
                ['EGS device', `${device?.name} · ${device?.serial}`],
                ['Environment', ENVIRONMENTS[environment].label],
                ['Starting state', 'Draft → Pending CSR'],
              ]} />
              <Note>
                Creating this record does not contact ZATCA. Nothing is requested until the
                terminal submits its CSR and the owner enters an OTP.
              </Note>
            </>
          )}

          {step === 4 && (
            <>
              <div className="rounded-lg border px-3 py-2.5 flex items-start gap-2"
                   style={{ background: 'var(--success-light)', borderColor: 'var(--success)' }}>
                <Check className="w-4 h-4 mt-px shrink-0" style={{ color: 'var(--success)' }} />
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                  Registration drafted for <strong>{device?.name}</strong> in{' '}
                  {ENVIRONMENTS[environment].label}, and recorded in the audit trail.
                </p>
              </div>
              <div>
                <h4 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1.5"
                    style={{ color: 'var(--text3)' }}>What happens next, and who does it</h4>
                <ol className="space-y-1.5">
                  {[['Terminal', 'Generates a P-256 key in its hardware keystore and builds the CSR.'],
                    ['Terminal', 'Submits the CSR to Central.'],
                    ['Merchant owner', 'Requests an OTP and enters it in the owner dashboard. A wrong OTP is a 400 and is never retried — a new one must be issued.'],
                    ['Central', 'Requests the compliance CSID, then runs the three signed samples.'],
                    ['Central', 'Requests the production CSID; the terminal confirms installation by signing a nonce.'],
                    ['This console', 'Watches all of it on the Onboarding screen and flags anything that stops.']]
                    .map(([who, what], i) => (
                    <li key={i} className="flex gap-2.5 text-[length:calc(12.5px*var(--fz))]">
                      <span className="font-mono shrink-0 w-6" style={{ color: 'var(--text3)' }}>
                        {i + 1}.
                      </span>
                      <span style={{ color: 'var(--text2)' }}>
                        <strong style={{ color: 'var(--text)' }}>{who}</strong> — {what}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>

        <footer className="px-5 py-3 flex items-center justify-between gap-2"
                style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
                  disabled={step === 4}
                  className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 disabled:opacity-40"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                           color: 'var(--text)' }}>
            <ArrowLeft className="w-3.5 h-3.5" /> {step === 0 ? 'Cancel' : 'Back'}
          </button>

          {step < 3 && (
            <button onClick={() => setStep(step + 1)} disabled={!canNext}
                    className="px-3.5 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Continue <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {step === 3 && (
            <button onClick={create} disabled={busy}
                    className="px-3.5 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-40"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              {busy ? 'Creating' : 'Create registration'}
            </button>
          )}
          {step === 4 && (
            <button onClick={onDone}
                    className="px-3.5 py-2 rounded-lg text-[length:calc(12.5px*var(--fz))] font-medium"
                    style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Done
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}

const Field = ({ label, children }) => (
  <label className="block">
    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
    <div className="mt-1">{children}</div>
  </label>
)

const Warn = ({ children }) => (
  <div className="rounded-lg border px-3 py-2 flex items-start gap-2"
       style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
    <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" style={{ color: 'var(--warning)' }} />
    <div className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{children}</div>
  </div>
)

export { Facts, Field, Note, Warn }
