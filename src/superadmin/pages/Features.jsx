import { useMemo, useState } from 'react'
import * as Icons from 'lucide-react'
import { AlertTriangle, Check, Info, Layers, Package, Search } from 'lucide-react'
import { featureService } from '../services'
import { Async, PageHeader, Skeleton, StatusBadge } from '../components'
import SearchSelect from '../components/SearchSelect'
import SubNav from '../components/SubNav'
import { num, sar, usePanel } from '../lib'
import { useToast } from '../toast'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

export const MAINT_NAV = [
  { to: '/superadmin/maintenance', end: true, label: 'Master data' },
  { to: '/superadmin/maintenance/features', label: 'Type features' },
  { to: '/superadmin/maintenance/plans', label: 'Plan features' },
  { to: '/superadmin/maintenance/lookup', label: 'Feature lookup' },
  { to: '/superadmin/maintenance/devices', label: 'Devices' },
]

const Glyph = ({ name, ...rest }) => {
  const C = Icons[name] ?? Package
  return <C {...rest} />
}

/*──────────────────────────────── 1 · business type → applicable features ──*/

/**
 * What a kind of business could ever use.
 *
 * Not what they pay for — that is the next page. A laundry has no kitchen no
 * matter which plan it buys, and offering one on the client form is how a
 * client ends up with a screen nobody can explain.
 */
export function TypeFeatures() {
  const toast = useToast()
  const catalogue = usePanel(() => featureService.catalogue(), [])
  const byType = usePanel(() => featureService.byType(), [])

  const [type, setType] = useState('Restaurant')
  const [q, setQ] = useState('')
  const [local, setLocal] = useState({})

  const types = Object.keys(byType.data ?? {})
  const selected = new Set(local[type] ?? byType.data?.[type] ?? [])

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase()
    return (catalogue.data ?? []).filter((f) =>
      !n || f.label.toLowerCase().includes(n) || f.blurb.toLowerCase().includes(n))
  }, [catalogue.data, q])

  const toggle = (f) => {
    /* POS is not optional. A till that cannot take a sale is not a product. */
    if (f.core) { toast.info('POS cannot be turned off', 'Every business type needs a till.'); return }

    const next = new Set(selected)
    next.has(f.key) ? next.delete(f.key) : next.add(f.key)
    setLocal({ ...local, [type]: [...next] })
  }

  return (
    <Frame title="Business type features"
           description="What each kind of business could use. Plans decide what they actually get.">
      <div className="flex flex-wrap items-center gap-2">
        <div style={{ width: 200 }}>
          <SearchSelect label="Business type" value={type} clearable={false}
                        onChange={(v) => setType(v ?? type)}
                        options={types.map((t) => ({ value: t, label: t }))} />
        </div>

        <div className="flex items-center gap-2 px-3 rounded-xl border flex-1" style={{ ...CARD, maxWidth: 280 }}>
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a feature"
                 className="w-full py-2 bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]"
                 style={{ color: 'var(--text)' }} />
        </div>

        <span className="text-[length:calc(12.5px*var(--fz))] ms-auto" style={{ color: 'var(--text3)' }}>
          {selected.size} of {catalogue.data?.length ?? 0} enabled for {type}
        </span>
      </div>

      <Async loading={catalogue.loading || byType.loading} error={catalogue.error}
             onRetry={catalogue.retry} skeleton={<Skeleton rows={6} columns={3} />}>
        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {shown.map((f) => {
            const on = selected.has(f.key)

            return (
              <button key={f.key} onClick={() => toggle(f)}
                      title={f.core ? 'Always on' : on ? `Turn off for ${type}` : `Turn on for ${type}`}
                      className="rounded-xl border p-3 text-start transition-all"
                      style={{
                        background: on ? 'var(--primary-light)' : 'var(--card)',
                        borderColor: on ? 'var(--primary)' : 'var(--border)',
                        opacity: f.core ? 0.9 : 1,
                      }}>
                <span className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-lg grid place-items-center shrink-0"
                        style={{ background: on ? 'var(--primary)' : 'var(--bg3)' }}>
                    <Glyph name={f.icon} className="w-4 h-4"
                           style={{ color: on ? '#fff' : 'var(--text3)' }} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[length:calc(12.5px*var(--fz))] font-medium"
                            style={{ color: on ? 'var(--primary)' : 'var(--text)' }}>{f.label}</span>
                      {f.core && (
                        <span className="text-[length:calc(12.5px*var(--fz))] px-1.5 rounded-md"
                              style={{ background: 'var(--bg3)', color: 'var(--text3)' }}>always</span>
                      )}
                    </span>
                    <span className="block text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>
                      {f.blurb}
                    </span>
                  </span>

                  <span className="w-4 h-4 rounded-md border grid place-items-center shrink-0 mt-0.5"
                        style={{ background: on ? 'var(--primary)' : 'transparent',
                                 borderColor: on ? 'var(--primary)' : 'var(--border)' }}>
                    {on && <Check className="w-3 h-3" style={{ color: '#fff' }} />}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </Async>

      <Note />
    </Frame>
  )
}

/*──────────────────────── 2 · business type + subscription → included ──*/

/** What a plan includes for a given business type, and its limits. */
export function PlanFeatures() {
  const toast = useToast()
  const byType = usePanel(() => featureService.byType(), [])
  const matrix = usePanel(() => featureService.matrix(), [])
  const catalogue = usePanel(() => featureService.catalogue(), [])

  const [type, setType] = useState('Restaurant')
  const [plan, setPlan] = useState('Pro')
  const [local, setLocal] = useState({})

  const types = Object.keys(byType.data ?? {})
  const plans = Object.keys(matrix.data?.[type] ?? {})

  const applicable = byType.data?.[type] ?? []
  const cfg = local[`${type}/${plan}`] ?? matrix.data?.[type]?.[plan]
  const included = new Set(cfg?.features ?? [])

  /* A plan can include something the type no longer allows, if the type was
     narrowed afterwards. Shown rather than filtered away — it is a client
     paying for a screen they will never see. */
  const orphans = [...included].filter((f) => !applicable.includes(f))

  const set = (patch) => setLocal({ ...local, [`${type}/${plan}`]: { ...cfg, ...patch } })

  const toggle = (key) => {
    const next = new Set(included)
    next.has(key) ? next.delete(key) : next.add(key)
    set({ features: [...next] })
  }

  return (
    <Frame title="Plan features"
           description="What each plan includes for a business type, and the limits that come with it.">
      <div className="flex flex-wrap items-end gap-2">
        <div style={{ width: 190 }}>
          <SearchSelect label="Business type" value={type} clearable={false}
                        onChange={(v) => setType(v ?? type)}
                        options={types.map((t) => ({ value: t, label: t }))} />
        </div>
        <div style={{ width: 170 }}>
          <SearchSelect label="Subscription" value={plan} clearable={false}
                        onChange={(v) => setPlan(v ?? plan)}
                        options={plans.map((p) => ({ value: p, label: p }))} />
        </div>
        <span className="text-[length:calc(12.5px*var(--fz))] ms-auto" style={{ color: 'var(--text3)' }}>
          {included.size} of {applicable.length} applicable features included
        </span>
      </div>

      {orphans.length > 0 && (
        <div className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2"
             style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)' }}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--warning)' }} />
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--warning)' }}>
            This plan includes {orphans.length} feature{orphans.length === 1 ? '' : 's'} that
            {' '}{type} no longer allows: {orphans.map((o) => featureLabel(catalogue.data, o)).join(', ')}.
            Clients on it are paying for something they cannot see.
          </p>
        </div>
      )}

      <Async loading={matrix.loading || byType.loading} error={matrix.error} onRetry={matrix.retry}
             skeleton={<Skeleton rows={6} columns={3} />}>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 8fr) minmax(0, 4fr)' }}>
          <div className="space-y-2">
            {/* Only what the type allows. Anything else would be a choice that
                cannot work. */}
            {applicable.map((key) => {
              const f = (catalogue.data ?? []).find((x) => x.key === key)
              if (!f) return null
              const on = included.has(key)

              return (
                <button key={key} onClick={() => toggle(key)}
                        title={on ? 'Remove from this plan' : 'Add to this plan'}
                        className="w-full rounded-xl border px-3 py-2 text-start flex items-center gap-2.5"
                        style={{ background: on ? 'var(--primary-light)' : 'var(--card)',
                                 borderColor: on ? 'var(--primary)' : 'var(--border)' }}>
                  <span className="w-4 h-4 rounded-md border grid place-items-center shrink-0"
                        style={{ background: on ? 'var(--primary)' : 'transparent',
                                 borderColor: on ? 'var(--primary)' : 'var(--border)' }}>
                    {on && <Check className="w-3 h-3" style={{ color: '#fff' }} />}
                  </span>
                  <Glyph name={f.icon} className="w-3.5 h-3.5 shrink-0"
                         style={{ color: on ? 'var(--primary)' : 'var(--text3)' }} />
                  <span className="text-[length:calc(12.5px*var(--fz))] font-medium shrink-0" style={{ width: 130,
                        color: on ? 'var(--primary)' : 'var(--text)' }}>{f.label}</span>
                  <span className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text2)' }}>{f.blurb}</span>
                </button>
              )
            })}
          </div>

          <div className="rounded-xl border p-4 space-y-3 self-start" style={CARD}>
            <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
               style={{ color: 'var(--text3)' }}>Limits and billing</p>

            {cfg && (
              <>
                <Num label="Users" value={cfg.users} onChange={(v) => set({ users: v })}
                     hint="Blank means unlimited" />
                <Num label="Devices" value={cfg.devices} onChange={(v) => set({ devices: v })}
                     hint="Blank means unlimited" />
                <Num label="Branches" value={cfg.branches} onChange={(v) => set({ branches: v })}
                     hint="Blank means unlimited" />

                <div className="flex gap-2">
                  <div className="flex-1">
                    <Num label="Duration" value={cfg.duration} onChange={(v) => set({ duration: v })} />
                  </div>
                  <div style={{ width: 110 }}>
                    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Unit</span>
                    <div className="mt-1">
                      <SearchSelect value={cfg.durationUnit} clearable={false}
                                    onChange={(v) => set({ durationUnit: v })}
                                    options={['days', 'weeks', 'months'].map((u) => ({ value: u, label: u }))} />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <div className="flex-1">
                    <Num label="Amount (halalas)" value={cfg.amountH}
                         onChange={(v) => set({ amountH: v })}
                         hint={cfg.amountH == null ? 'Priced per agreement' : sar(cfg.amountH)} />
                  </div>
                  <div style={{ width: 90 }}>
                    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Currency</span>
                    <div className="mt-1">
                      <SearchSelect value={cfg.currency} clearable={false}
                                    onChange={(v) => set({ currency: v })}
                                    options={['SAR', 'USD', 'AED'].map((u) => ({ value: u, label: u }))} />
                    </div>
                  </div>
                </div>

                <Toggle label="Active" on={cfg.status === 'active'}
                        onChange={(v) => set({ status: v ? 'active' : 'inactive' })}
                        hint="Offered when creating a client" />
                <Toggle label="Custom billing" on={cfg.customBilling}
                        onChange={(v) => set({ customBilling: v })}
                        hint="Invoiced by agreement rather than the amount above" />
                <Toggle label="Renews automatically" on={cfg.autoRenew}
                        onChange={(v) => set({ autoRenew: v })} />

                <Num label="Renewal notice (days)" value={cfg.renewalNoticeDays}
                     onChange={(v) => set({ renewalNoticeDays: v })} />

                <button onClick={() => toast.success(`${plan} for ${type} saved`,
                                        'Held for this session until the endpoints are behind this screen.')}
                        className="w-full py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium"
                        style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
                  Save this combination
                </button>
              </>
            )}
          </div>
        </div>
      </Async>

      <Note />
    </Frame>
  )
}

/*──────────────────────────────── 3 · feature → where it is included ──*/

/** The reverse question: who gets this feature? */
export function FeatureLookup() {
  const catalogue = usePanel(() => featureService.catalogue(), [])
  const byType = usePanel(() => featureService.byType(), [])
  const matrix = usePanel(() => featureService.matrix(), [])

  const [feature, setFeature] = useState('kitchen')
  const [type, setType] = useState(null)
  const [plan, setPlan] = useState(null)

  const rows = useMemo(() => {
    const out = []
    for (const [t, plans] of Object.entries(matrix.data ?? {})) {
      if (type && t !== type) continue
      const applicable = (byType.data?.[t] ?? []).includes(feature)

      for (const [p, cfg] of Object.entries(plans)) {
        if (plan && p !== plan) continue
        const included = cfg.features.includes(feature)
        /* Rows that neither allow nor include it are noise. */
        if (!applicable && !included) continue
        out.push({ type: t, plan: p, applicable, included, ...cfg })
      }
    }
    return out
  }, [matrix.data, byType.data, feature, type, plan])

  const f = (catalogue.data ?? []).find((x) => x.key === feature)

  return (
    <Frame title="Feature lookup"
           description="Which business types allow a feature, and which of their plans include it.">
      <div className="flex flex-wrap items-end gap-2">
        <div style={{ width: 210 }}>
          <SearchSelect label="Feature" value={feature} clearable={false}
                        onChange={(v) => setFeature(v ?? feature)}
                        options={(catalogue.data ?? []).map((x) => ({
                          value: x.key, label: x.label, sub: x.blurb }))} />
        </div>
        <div style={{ width: 180 }}>
          <SearchSelect label="Business type" value={type} onChange={setType}
                        placeholder="Any type"
                        options={Object.keys(byType.data ?? {}).map((t) => ({ value: t, label: t }))} />
        </div>
        <div style={{ width: 160 }}>
          <SearchSelect label="Subscription" value={plan} onChange={setPlan} placeholder="Any plan"
                        options={['Trial', 'Basic', 'Pro', 'Enterprise'].map((p) => ({ value: p, label: p }))} />
        </div>
      </div>

      {f && (
        <div className="rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5" style={CARD}>
          <Glyph name={f.icon} className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
          <span className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>{f.label}</span>
          <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{f.blurb}</span>
        </div>
      )}

      <Async loading={matrix.loading} error={matrix.error} onRetry={matrix.retry}
             skeleton={<Skeleton rows={8} columns={6} />}
             empty={rows.length === 0}
             emptyProps={{ title: 'Nowhere', body: 'No business type allows this feature yet.' }}>
        <div className="rounded-xl border overflow-hidden" style={CARD}>
          <table className="w-full">
            <thead>
              <tr style={{ background: 'var(--bg2)' }}>
                {['Business type', 'Plan', 'Allowed', 'Included', 'Users', 'Devices',
                  'Duration', 'Price', 'Status'].map((h, i) => (
                  <th key={h}
                      className={`px-3 py-2 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest ${i >= 4 ? 'text-end' : 'text-start'}`}
                      style={{ color: 'var(--text3)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.type}-${r.plan}`} style={{ borderTop: '1px solid var(--border)' }}>
                  <td className="px-3 py-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{r.type}</td>
                  <td className="px-3 py-2 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{r.plan}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.applicable ? 'healthy' : 'inactive'}
                                 label={r.applicable ? 'yes' : 'no'} />
                  </td>
                  <td className="px-3 py-2">
                    {/* Included without allowed is the combination worth
                        seeing: someone is paying for a screen they cannot open. */}
                    <StatusBadge
                      status={r.included && r.applicable ? 'healthy'
                            : r.included ? 'critical' : 'inactive'}
                      label={r.included && !r.applicable ? 'orphaned' : r.included ? 'yes' : 'no'} />
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                    {r.users == null ? '∞' : num(r.users)}
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                    {r.devices == null ? '∞' : num(r.devices)}
                  </td>
                  <td className="px-3 py-2 text-end text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                    {r.duration} {r.durationUnit}
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>
                    {r.amountH == null ? 'agreement' : sar(r.amountH)}
                  </td>
                  <td className="px-3 py-2 text-end">
                    <StatusBadge status={r.status === 'active' ? 'active' : 'inactive'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Async>
    </Frame>
  )
}

/*──────────────────────────────────────────────────────────────── bits ──*/

const featureLabel = (catalogue, key) =>
  (catalogue ?? []).find((f) => f.key === key)?.label ?? key

function Frame({ title, description, children }) {
  return (
    <div className="space-y-3">
      <PageHeader icon={Layers} title="Maintenance" description={description} />
      <div className="rounded-xl border" style={CARD}><SubNav items={MAINT_NAV} /></div>
      <h2 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
          style={{ color: 'var(--text)' }}>{title}</h2>
      {children}
    </div>
  )
}

function Num({ label, value, onChange, hint }) {
  return (
    <label className="block">
      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
      <input type="number" value={value ?? ''} placeholder="unlimited"
             onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
             className="w-full mt-1 px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none font-mono"
             style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
      {hint && <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}
    </label>
  )
}

function Toggle({ label, on, onChange, hint }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{label}</p>
        {hint && <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</p>}
      </div>
      <button onClick={() => onChange(!on)} aria-pressed={on} title={label}
              className="w-10 h-5.5 rounded-full shrink-0 relative transition-colors"
              style={{ background: on ? 'var(--primary)' : 'var(--bg3)', height: 22, width: 40 }}>
        <span className="absolute top-1 w-3.5 h-3.5 rounded-full bg-white transition-all"
              style={{ insetInlineStart: on ? 22 : 4 }} />
      </button>
    </div>
  )
}

const Note = () => (
  <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--text3)' }}>
    <Info className="w-3.5 h-3.5" />
    Changes are held for this session until the configuration endpoints are behind these screens.
  </p>
)
