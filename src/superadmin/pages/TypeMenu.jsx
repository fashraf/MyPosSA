import { useEffect, useMemo, useState } from 'react'
import { observability } from '../services'
import { useToast } from '../toast'
import { Heading } from '../ayn'
import { ConfirmDialog, usePanel, when } from '../lib'

/*
 * Type menu: one POSMAIN menu per kind of business. Every client of that type sees it (sidebar, phone menu, quick
 * links, search, dashboard shortcuts). Types not saved here use the recommendation below, which matches POSMAIN's
 * built-in one (src/config/menuByType.ts). Hiding an entry hides it from the menu only: no data, no permissions.
 */
const TYPES = [['restaurant', 'Restaurant'], ['cafe', 'Café'], ['retail', 'Retail'], ['grocery', 'Grocery'], ['wholesale', 'Wholesale'],
  ['barber', 'Barber'], ['salon', 'Salon'], ['laundry', 'Laundry'], ['repair', 'Repair shop'], ['professional', 'Professional services'],
  ['education', 'Education'], ['other', 'Other']]
const GROUPS = [
  ['Main menu', [['kitchen', 'Kitchen'], ['collection', 'Collection & dispatch']]],
  ['Operations', [['restaurant', 'Business day']]],
  ['Manage', [['catalog', 'Products & services'], ['inventory', 'Inventory'], ['ingredients', 'Ingredients'], ['vendors', 'Vendors'],
    ['customers', 'Customers'], ['discounts', 'Discounts'], ['finance', 'Finance'], ['zatca', 'ZATCA e-invoices']]],
  ['Settings', [['bills', 'Bill builder'], ['devices', 'Devices']]],
]
const ENTRIES = GROUPS.flatMap(([, items]) => items.map(([k]) => k))
const LABEL = Object.fromEntries(GROUPS.flatMap(([, items]) => items))
const INDUSTRY = (t) => (['restaurant', 'cafe'].includes(t) ? 'food' : ['retail', 'grocery', 'wholesale'].includes(t) ? 'retail'
  : ['barber', 'salon'].includes(t) ? 'beauty' : t === 'laundry' ? 'laundry' : ['repair', 'professional', 'education'].includes(t) ? 'services' : 'more')
const OFF = { food: [], retail: ['kitchen', 'collection', 'ingredients'], beauty: ['kitchen', 'collection', 'ingredients'],
  laundry: ['kitchen', 'ingredients'], services: ['kitchen', 'collection', 'ingredients'], more: ['kitchen', 'ingredients'] }
const recommended = (type) => Object.fromEntries(ENTRIES.map((e) => [e, !OFF[INDUSTRY(type)].includes(e)]))

export default function TypeMenu() {
  const toast = useToast()
  const saved = usePanel(() => observability.typeMenus(), [])
  const [type, setType] = useState('restaurant')
  const [on, setOn] = useState(recommended('restaurant'))
  const [confirming, setConfirming] = useState(false)
  const byType = useMemo(() => Object.fromEntries((saved.data ?? []).map((r) => [r.businessType, r])), [saved.data])
  const current = (t) => ({ ...recommended(t), ...(byType[t]?.menu ?? {}) })

  useEffect(() => { setOn(current(type)) }, [type, saved.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const base = current(type)
  const changes = ENTRIES.filter((e) => on[e] !== base[e])
  const typeName = TYPES.find(([v]) => v === type)?.[1] ?? type

  return (
    <div className="p-5 grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]" data-testid="type-menu">
      <div className="ayn-card p-3">
        <Heading>Kind of business</Heading>
        <ul className="mt-2 space-y-1">
          {TYPES.map(([v, l]) => {
            const shown = ENTRIES.filter((e) => current(v)[e]).length
            return (
              <li key={v}>
                <button onClick={() => setType(v)} data-testid={`type-${v}`}
                        className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-start border border-dotted"
                        style={{ borderColor: type === v ? 'var(--text)' : 'transparent', background: type === v ? 'var(--surface2, rgba(0,0,0,.04))' : 'transparent', color: 'var(--text)' }}>
                  <span className="font-semibold">{l}</span>
                  <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text2)' }}>{shown}/{ENTRIES.length}{byType[v] ? '' : ' · default'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="ayn-card p-4 space-y-4">
        <div>
          <Heading>Menu for {typeName}</Heading>
          <p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>
            Every {typeName.toLowerCase()} client sees this menu in POSMAIN.
            {byType[type] ? ` Last saved ${when(byType[type].updatedAtUtc)} by ${byType[type].updatedBy ?? '—'}.` : ' Not saved yet: showing the recommendation.'}
            {' '}Always shown: Dashboard, Point of Sale, Sales, Users, Roles, Branches, Company, Settings.
          </p>
        </div>
        {GROUPS.map(([group, items]) => (
          <div key={group}>
            <div className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text2)' }}>{group}</div>
            {items.map(([k, label]) => (
              <label key={k} className="flex items-center gap-3 py-2 border-b border-dotted last:border-0 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                <span className="flex-1">
                  <span className="block font-semibold" style={{ color: on[k] ? 'var(--text)' : 'var(--text2)' }}>{label}</span>
                  <span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                    {recommended(type)[k] ? 'Recommended' : 'Not usually needed'}{on[k] !== base[k] ? ' · unsaved change' : ''}
                  </span>
                </span>
                <input type="checkbox" className="h-4 w-4" checked={on[k]} onChange={(e) => setOn((o) => ({ ...o, [k]: e.target.checked }))} data-testid={`tm-${k}`} />
              </label>
            ))}
          </div>
        ))}
        <div className="flex gap-2 justify-end">
          <button onClick={() => setOn(recommended(type))} className="h-9 px-3 rounded-lg border font-semibold" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Use recommended</button>
          <button onClick={() => setConfirming(true)} disabled={changes.length === 0 && byType[type]} data-testid="tm-save"
                  className="h-9 px-4 rounded-lg font-semibold disabled:opacity-40" style={{ background: 'var(--text)', color: 'var(--bg, #fff)' }}>Save menu</button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Save the menu for ${typeName}?`}
          body={`Every ${typeName.toLowerCase()} client sees this menu the next time POSMAIN loads.`}
          consequences={[
            ...ENTRIES.filter((e) => on[e] !== base[e]).map((e) => `${LABEL[e]}: ${on[e] ? 'shown' : 'hidden'}`),
            `${ENTRIES.filter((e) => on[e]).length} of ${ENTRIES.length} optional entries shown`,
            'No data is deleted; permissions do not change',
          ]}
          confirmLabel="Confirm and save"
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            await observability.saveTypeMenu({ businessType: type, menu: on })
            setConfirming(false); toast.success('Menu saved', `${typeName}: ${ENTRIES.filter((e) => on[e]).length} entries shown`); saved.retry()
          }}
        />
      )}
    </div>
  )
}
