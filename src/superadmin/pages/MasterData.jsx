import { useMemo, useState } from 'react'
import { Pager, usePaged } from '../ayn'
import {
  Building2, Check, CreditCard, MapPin, Pencil, Plus, Search, Trash2, Wrench, X, XCircle,
} from 'lucide-react'
import { masterService } from '../services'
import { Async, PageHeader, Skeleton } from '../components'
import SearchSelect from '../components/SearchSelect'
import SubNav from '../components/SubNav'
import { MAINT_NAV } from './Features'
import { usePanel } from '../lib'
import { useToast } from '../toast'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/*
  The four lists, described rather than coded four times.
 
  Each says what its rows look like and what a new one starts as, so adding a
  fifth list is an entry here and nothing else.
*/
const SETS = {
  cities: {
    label: 'Cities', singular: 'city', icon: MapPin,
    load: () => masterService.cities(),
    fields: [
      { key: 'label', label: 'Name', required: true, placeholder: 'Riyadh' },
      { key: 'region', label: 'Region', required: true, placeholder: 'Riyadh' },
    ],
  },
  services: {
    label: 'Business types', singular: 'business type', icon: Building2,
    load: () => masterService.services(),
    fields: [
      { key: 'label', label: 'Name', required: true, placeholder: 'Laundry' },
    ],
  },
  payments: {
    label: 'Payment methods', singular: 'payment method', icon: CreditCard,
    load: () => masterService.paymentMethods(),
    fields: [
      { key: 'label', label: 'Name', required: true, placeholder: 'Mada' },
      { key: 'kind', label: 'Kind', required: true,
        options: ['cash', 'card', 'wallet', 'bank', 'credit'] },
    ],
  },
  reasons: {
    label: 'Deactivation reasons', singular: 'reason', icon: XCircle,
    load: () => masterService.reasons(),
    fields: [
      { key: 'label', label: 'Reason', required: true, placeholder: 'Non-payment' },
    ],
  },
}

/** The lists a client is built from. */
export default function MasterData() {
  const toast = useToast()
  const [set, setSet] = useState('cities')
  const [q, setQ] = useState('')
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [local, setLocal] = useState({})

  const def = SETS[set]
  const loaded = usePanel(() => def.load(), [set])
  const rows = local[set] ?? loaded.data ?? []

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return rows
    return rows.filter((r) => def.fields.some((f) =>
      String(r[f.key] ?? '').toLowerCase().includes(n)))
  }, [rows, q, def])

  const commit = (next, message) => {
    setLocal({ ...local, [set]: next })
    setDraft(null); setConfirm(null)
    toast.success(message, 'Held for this session until the endpoints are behind this screen.')
  }

  const errors = useMemo(() => {
    if (!draft) return {}
    const e = {}
    for (const f of def.fields) {
      if (f.required && !String(draft[f.key] ?? '').trim()) e[f.key] = `${f.label} is required.`
    }
    /* Two cities called Riyadh would make the dropdown ambiguous forever. */
    const clash = rows.some((r) =>
      r.label?.toLowerCase() === String(draft.label ?? '').trim().toLowerCase() &&
      (r.value ?? r.key) !== draft._original)
    if (clash) e.label = 'Something with that name is already here.'
    return e
  }, [draft, def, rows])

  const save = () => {
    if (Object.keys(errors).length) return
    const id = draft._original ?? String(draft.label).replace(/\s+/g, '')
    const row = { ...draft, value: id }
    delete row._original

    commit(draft._original
      ? rows.map((r) => ((r.value ?? r.key) === draft._original ? row : r))
      : [...rows, row],
      draft._original ? `${row.label} updated` : `${row.label} added`)
  }

  const pg = usePaged(shown)
  return (
    <div className="space-y-3">
      <PageHeader
        icon={Wrench} title="Maintenance"
        description="The lists every client is built from."
        actions={
          <button onClick={() => setDraft({ _original: null })}
                  title={`Add a ${def.singular}`}
                  className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5"
                  style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Plus className="w-4 h-4" /> Add {def.singular}
          </button>
        }
        strip={<div className="rounded-xl border" style={CARD}><SubNav items={MAINT_NAV} /></div>}
      />

      <div className="grid gap-3 lg:grid-cols-[240px_1fr] items-start">
        {/* The lists, as a tidy menu with counts. */}
        <div className="ayn-card p-1.5 flex lg:flex-col gap-1 overflow-x-auto">
          {Object.entries(SETS).map(([key, s]) => {
            const on = key === set
            const Icon = s.icon
            const n = (local[key] ?? (on ? rows : null))?.length
            return (
              <button key={key} onClick={() => { setSet(key); setQ(''); setDraft(null) }}
                      className="shrink-0 flex items-center gap-2.5 px-2.5 h-10 rounded-lg text-start transition-colors"
                      style={on ? { background: 'var(--bg3)', color: 'var(--text)', fontWeight: 600 } : { color: 'var(--text2)' }}>
                <span className="w-7 h-7 rounded-md grid place-items-center shrink-0" style={{ background: on ? 'var(--card)' : 'var(--bg2)', border: '1px solid var(--border)' }}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="flex-1 whitespace-nowrap">{s.label}</span>
                {n != null && <span className="text-[length:calc(11px*var(--fz))] tabular-nums rounded-full px-1.5" style={{ background: 'var(--bg2)', color: 'var(--text3)' }}>{n}</span>}
              </button>
            )
          })}
        </div>

      <div className="ayn-card overflow-hidden">
        <div className="px-4 py-3 flex flex-wrap items-center gap-3 border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
          <div className="min-w-0">
            <p className="font-semibold" style={{ color: 'var(--text)' }}>{def.label}</p>
            <p className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
              {shown.length === rows.length ? `${rows.length} entries` : `${shown.length} of ${rows.length} entries`}
            </p>
          </div>
          <span className="flex-1" />
          <div className="flex items-center gap-2 px-3 h-9 rounded-lg border w-full sm:w-64" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text3)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Filter ${def.label.toLowerCase()}`}
                   className="flex-1 bg-transparent outline-none" style={{ color: 'var(--text)' }} />
          </div>
        </div>

        <Async loading={loaded.loading} error={loaded.error} onRetry={loaded.retry}
               skeleton={<Skeleton rows={8} columns={3} />}
               noResults={!loaded.loading && shown.length === 0 && rows.length > 0}
               onClear={() => setQ('')}>
          <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-dotted" style={{ borderColor: 'var(--border2)' }}>
                {[...def.fields.map((f) => f.label), ''].map((h, i) => (
                  <th key={h || i}
                      className={`px-4 py-2 text-[length:calc(11px*var(--fz))] font-medium uppercase tracking-wider whitespace-nowrap ${i === def.fields.length ? 'text-end' : 'text-start'}`}
                      style={{ color: 'var(--text3)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r) => (
                <tr key={r.value ?? r.key} className="group border-b border-dotted hover:bg-black/[.02]" style={{ borderColor: 'var(--border)' }}>
                  {def.fields.map((f, i) => (
                    <td key={f.key} className="px-4 py-2.5" dir={f.dir}
                        style={{ color: r[f.key] ? (i === 0 ? 'var(--text)' : 'var(--text2)') : 'var(--text3)', fontWeight: i === 0 ? 600 : 400 }}>
                      {r[f.key] || '—'}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-end">
                    <span className="inline-flex gap-1 opacity-70 group-hover:opacity-100">
                      <button onClick={() => setDraft({ ...r, _original: r.value ?? r.key })} title={`Edit ${r.label}`}
                              className="w-8 h-8 rounded-lg grid place-items-center hover:bg-black/[.05]" style={{ color: 'var(--text2)' }}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setConfirm(r)} title={`Remove ${r.label}`}
                              className="w-8 h-8 rounded-lg grid place-items-center hover:bg-black/[.05]" style={{ color: 'var(--danger)' }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <Pager p={pg} />
        </Async>
      </div>
      </div>

      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
        Changes are held for this session. They will persist once the
        master-data endpoints are behind this screen.
      </p>

      {draft && (
        <Sheet title={draft._original ? `Edit ${draft.label}` : `New ${def.singular}`}
               icon={def.icon} onClose={() => setDraft(null)}>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            {def.fields.map((f) => (
              <label key={f.key} className="block">
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  {f.label}
                  {f.required
                    ? <span style={{ color: 'var(--danger)' }}> *</span>
                    : <span style={{ color: 'var(--text3)' }}> — optional</span>}
                </span>

                <div className="mt-1">
                  {f.options ? (
                    <SearchSelect value={draft[f.key] ?? f.options[0]} clearable={false}
                                  onChange={(v) => setDraft({ ...draft, [f.key]: v })}
                                  options={f.options.map((o) => ({ value: o, label: o }))} />
                  ) : (
                    <input value={draft[f.key] ?? ''} dir={f.dir} placeholder={f.placeholder}
                           onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                           className="w-full px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                           style={{ background: 'var(--bg2)', color: 'var(--text)',
                                    borderColor: errors[f.key] ? 'var(--danger)' : 'var(--border)' }} />
                  )}
                </div>

                {errors[f.key] && (
                  <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--danger)' }}>{errors[f.key]}</p>
                )}
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button onClick={() => setDraft(null)}
                    className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
                    style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                             color: 'var(--text)' }}>Cancel</button>
            <button onClick={save} disabled={Object.keys(errors).length > 0}
                    className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              <Check className="w-3.5 h-3.5" /> Save
            </button>
          </div>
        </Sheet>
      )}

      {confirm && (
        <Sheet title={`Remove ${confirm.label}`} icon={Trash2} danger
               onClose={() => setConfirm(null)}>
          <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            {confirm.label} will no longer be offered when creating or editing a
            client.
          </p>
          {/* The thing people forget: removing an option does not unset it on
              the clients already using it. */}
          <p className="text-[length:calc(12.5px*var(--fz))] mt-2" style={{ color: 'var(--text2)' }}>
            Clients already using it keep it — this only removes it from the
            list of choices.
          </p>

          <div className="flex justify-end gap-2 mt-4">
            <button onClick={() => setConfirm(null)}
                    className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
                    style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                             color: 'var(--text)' }}>Cancel</button>
            <button onClick={() => commit(
                      rows.filter((r) => (r.value ?? r.key) !== (confirm.value ?? confirm.key)),
                      `${confirm.label} removed`)}
                    className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium"
                    style={{ background: 'var(--danger)', borderColor: 'var(--danger)', color: '#fff' }}>
              Remove
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/** A small, tidy modal. Sized to its content rather than to the screen. */
function Sheet({ title, icon: Icon, danger, onClose, children }) {
  const accent = danger ? 'var(--danger)' : 'var(--primary)'

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.5)' }} onClick={onClose}>
      <div className="rounded-2xl border w-full max-w-lg overflow-hidden"
           onClick={(e) => e.stopPropagation()}
           style={{ ...CARD, boxShadow: 'var(--shadow-md)' }}>
        <div className="px-4 py-3 flex items-center justify-between"
             style={{ background: 'var(--bg2)', borderBottom: `2px solid ${accent}` }}>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest flex items-center gap-1.5"
             style={{ color: accent }}>
            {Icon && <Icon className="w-3.5 h-3.5" />} {title}
          </p>
          <button onClick={onClose} style={{ color: 'var(--text3)' }} aria-label="Close" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 py-3.5">{children}</div>
      </div>
    </div>
  )
}
