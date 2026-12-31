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
const TYPES = [['restaurant', 'Restaurant'], ['cafe', 'Café'], ['bakery', 'Bakery'], ['retail', 'Retail'], ['grocery', 'Grocery'], ['wholesale', 'Wholesale'],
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
const INDUSTRY = (t) => (['restaurant', 'cafe', 'bakery'].includes(t) ? 'food' : ['retail', 'grocery', 'wholesale'].includes(t) ? 'retail'
  : ['barber', 'salon'].includes(t) ? 'beauty' : t === 'laundry' ? 'laundry' : ['repair', 'professional', 'education'].includes(t) ? 'services' : 'more')
const OFF = { food: [], retail: ['kitchen', 'collection', 'ingredients'], beauty: ['kitchen', 'collection', 'ingredients'],
  laundry: ['kitchen', 'ingredients'], services: ['kitchen', 'collection', 'ingredients'], more: ['kitchen', 'ingredients'] }
const recommended = (type) => Object.fromEntries(ENTRIES.map((e) => [e, !OFF[INDUSTRY(type)].includes(e)]))

/* What the till's checkout asks for, per kind of business (POSMAIN src/config/menuByType.ts CHECKOUT_BY_INDUSTRY). */
const ORDER_TYPES = [['dine_in', 'Dine-in'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']]
const LEVELS = [['off', 'Off'], ['optional', 'Optional'], ['required', 'Required']]
const CHECKOUT = {
  food: { orderTypes: ['dine_in', 'takeaway', 'delivery'], defaultOrderType: 'takeaway', customer: 'optional', servedBy: 'off' },
  retail: { orderTypes: [], defaultOrderType: 'takeaway', customer: 'optional', servedBy: 'off' },
  beauty: { orderTypes: [], defaultOrderType: 'takeaway', customer: 'optional', servedBy: 'required' },
  laundry: { orderTypes: [], defaultOrderType: 'takeaway', customer: 'required', servedBy: 'off' },
  services: { orderTypes: [], defaultOrderType: 'takeaway', customer: 'required', servedBy: 'optional' },
  more: { orderTypes: [], defaultOrderType: 'takeaway', customer: 'optional', servedBy: 'optional' },
}
const checkoutRecommended = (type) => ({ ...CHECKOUT[INDUSTRY(type)] })
const sameCheckout = (a, b) => JSON.stringify([[...a.orderTypes].sort(), a.orderTypes.length ? a.defaultOrderType : '', a.customer, a.servedBy])
  === JSON.stringify([[...b.orderTypes].sort(), b.orderTypes.length ? b.defaultOrderType : '', b.customer, b.servedBy])
const describe = (c) => [
  c.orderTypes.length ? `Order types: ${c.orderTypes.map((o) => ORDER_TYPES.find(([k]) => k === o)[1]).join(', ')} (starts on ${ORDER_TYPES.find(([k]) => k === c.defaultOrderType)?.[1]})` : 'Order types: none (counter sale)',
  `Customer: ${LEVELS.find(([k]) => k === c.customer)[1]}${c.customer === 'required' ? ' (name and mobile before payment)' : ''}`,
  `Served by: ${LEVELS.find(([k]) => k === c.servedBy)[1]}`,
]

export default function TypeMenu() {
  const toast = useToast()
  const saved = usePanel(() => observability.typeMenus(), [])
  const [type, setType] = useState('restaurant')
  const [on, setOn] = useState(recommended('restaurant'))
  const [confirming, setConfirming] = useState(false)
  const byType = useMemo(() => Object.fromEntries((saved.data ?? []).map((r) => [r.businessType, r])), [saved.data])
  const current = (t) => ({ ...recommended(t), ...(byType[t]?.menu ?? {}) })
  const currentCheckout = (t) => ({ ...checkoutRecommended(t), ...(byType[t]?.checkout ?? {}) })
  const [checkout, setCheckout] = useState(checkoutRecommended('restaurant'))

  useEffect(() => { setOn(current(type)); setCheckout(currentCheckout(type)) }, [type, saved.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const base = current(type)
  const baseCheckout = currentCheckout(type)
  const checkoutChanged = !sameCheckout(checkout, baseCheckout)
  const changes = ENTRIES.filter((e) => on[e] !== base[e])
  const toggleOrderType = (k, v) => setCheckout((c) => {
    const orderTypes = ORDER_TYPES.map(([o]) => o).filter((o) => (o === k ? v : c.orderTypes.includes(o)))
    return { ...c, orderTypes, defaultOrderType: orderTypes.includes(c.defaultOrderType) ? c.defaultOrderType : (orderTypes[0] ?? 'takeaway') }
  })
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
        <div data-testid="tm-checkout">
          <div className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text2)' }}>Checkout</div>
          <p className="text-[length:calc(12px*var(--fz))] mb-2" style={{ color: 'var(--text2)' }}>
            What the till asks for when a {typeName.toLowerCase()} takes payment.{byType[type]?.checkout ? '' : ' Not saved yet: showing the recommendation.'}
          </p>
          <div className="py-2 border-b border-dotted" style={{ borderColor: 'var(--border)' }}>
            <span className="block font-semibold" style={{ color: 'var(--text)' }}>Order types</span>
            <span className="block text-[length:calc(12px*var(--fz))] mb-1.5" style={{ color: 'var(--text2)' }}>None ticked: every sale is a counter sale, no order-type cards at checkout.</span>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {ORDER_TYPES.map(([k, label]) => (
                <label key={k} className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="h-4 w-4" checked={checkout.orderTypes.includes(k)} onChange={(e) => toggleOrderType(k, e.target.checked)} data-testid={`co-type-${k}`} />
                  <span>{label}</span>
                  {checkout.orderTypes.length > 1 && checkout.orderTypes.includes(k) && (
                    checkout.defaultOrderType === k
                      ? <span className="text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text2)' }}>(starts here)</span>
                      : <button type="button" className="text-[length:calc(11px*var(--fz))] underline" style={{ color: 'var(--text2)' }} onClick={() => setCheckout((c) => ({ ...c, defaultOrderType: k }))}>make default</button>
                  )}
                </label>
              ))}
            </div>
          </div>
          {[['customer', 'Customer', 'Required: name and mobile before payment (laundry, repairs). Off: walk-in only.'],
            ['servedBy', 'Served by', 'Who did the work (barbers, salons). Required: chosen before payment.']].map(([k, label, hint]) => (
            <div key={k} className="flex flex-wrap items-center gap-3 py-2 border-b border-dotted last:border-0" style={{ borderColor: 'var(--border)' }}>
              <span className="flex-1 min-w-[12rem]">
                <span className="block font-semibold" style={{ color: 'var(--text)' }}>{label}</span>
                <span className="block text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text2)' }}>{hint}</span>
              </span>
              <div className="ayn-seg" role="group" aria-label={label}>
                {LEVELS.map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={checkout[k] === v} onClick={() => setCheckout((c) => ({ ...c, [k]: v }))} data-testid={`co-${k}-${v}`}>{l}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={() => { setOn(recommended(type)); setCheckout(checkoutRecommended(type)) }} className="h-9 px-3 rounded-lg border font-semibold" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>Use recommended</button>
          <button onClick={() => setConfirming(true)} disabled={changes.length === 0 && !checkoutChanged && byType[type]?.checkout} data-testid="tm-save"
                  className="h-9 px-4 rounded-lg font-semibold disabled:opacity-40" style={{ background: 'var(--text)', color: 'var(--bg, #fff)' }}>Save menu and checkout</button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Save the menu for ${typeName}?`}
          body={`Every ${typeName.toLowerCase()} client sees this menu the next time POSMAIN loads.`}
          consequences={[
            ...ENTRIES.filter((e) => on[e] !== base[e]).map((e) => `${LABEL[e]}: ${on[e] ? 'shown' : 'hidden'}`),
            ...describe(checkout).map((line) => `Checkout · ${line}`),
            `${ENTRIES.filter((e) => on[e]).length} of ${ENTRIES.length} optional entries shown`,
            'No data is deleted; permissions do not change',
          ]}
          confirmLabel="Confirm and save"
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            await observability.saveTypeMenu({ businessType: type, menu: on, checkout: { ...checkout, defaultOrderType: checkout.orderTypes.length ? checkout.defaultOrderType : 'takeaway' } })
            setConfirming(false); toast.success('Menu saved', `${typeName}: ${ENTRIES.filter((e) => on[e]).length} entries shown`); saved.retry()
          }}
        />
      )}
    </div>
  )
}
