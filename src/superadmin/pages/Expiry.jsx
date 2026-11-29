import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, RefreshCw, Wallet } from 'lucide-react'
import { expiryService } from '../services'
import { Async, FilterBar, KpiCard, KpiSkeleton, PageHeader, Select, StatusBadge } from '../components'
import BigConfirm from '../components/BigConfirm'
import { num, onDate, sar, usePanel } from '../lib'
import { useToast } from '../toast'
import DataTable from '../../lib/DataTable'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/**
 * Subscriptions running out.
 *
 * Sorted by days remaining, soonest first — the order you would work through
 * them in. A list sorted by client name would bury tomorrow's expiry under a
 * name beginning with A.
 */
export default function Expiry() {
  const navigate = useNavigate()
  const toast = useToast()
  const [within, setWithin] = useState('30')
  const [renewing, setRenewing] = useState(null)

  const rows = usePanel(() => expiryService.list(Number(within)), [within])
  const all = rows.data ?? []

  const band = (d) => (d < 0 ? 'expired' : d <= 7 ? 'week' : d <= 30 ? 'month' : 'later')

  const counts = useMemo(() => ({
    expired: all.filter((r) => r.daysToRenewal < 0).length,
    week: all.filter((r) => r.daysToRenewal >= 0 && r.daysToRenewal <= 7).length,
    month: all.filter((r) => r.daysToRenewal > 7 && r.daysToRenewal <= 30).length,
    owing: all.filter((r) => r.balanceH > 0).length,
    owedH: all.reduce((n, r) => n + r.balanceH, 0),
  }), [all])

  const renew = async (reason) => {
    await expiryService.renew(renewing.id, 360)
    toast.success('Subscription renewed',
                  `${renewing.clientName} now runs to ${onDate(renewing.renewsOn)} plus 360 days.`)
    setRenewing(null)
    rows.retry()
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={CalendarClock} title="Expiry management"
        description="Subscriptions ending soon, in the order you would deal with them."
        filters={
          <FilterBar>
            <Select label="Expiring within" value={within} onChange={setWithin} width={130} options={[
              { value: '7', label: '7 days' }, { value: '14', label: '14 days' },
              { value: '30', label: '30 days' }, { value: '60', label: '60 days' },
              { value: '90', label: '90 days' }]} />
          </FilterBar>}
      />

      <Async loading={rows.loading} error={rows.error} onRetry={rows.retry}
             skeleton={<KpiSkeleton count={5} />}>
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <KpiCard label="Already expired" value={counts.expired} format={num} invert />
            <KpiCard label="Within 7 days" value={counts.week} format={num} invert />
            <KpiCard label="Within 30 days" value={counts.month} format={num} invert />
            <KpiCard label="With a balance" value={counts.owing} format={num} invert
                     hint="Owing money" />
            <KpiCard label="Total owed" value={counts.owedH} format={sar} invert />
          </div>

          <div className="rounded-xl border mt-4" style={CARD}>
            <DataTable rows={all.map((r) => ({ ...r, id: r.id }))} pageSize={25}
              initialSort={{ key: 'daysToRenewal', dir: 'asc' }}
              searchKeys={['clientName', 'plan', 'businessType', 'id']}
              filters={[{ key: 'plan', label: 'Plan' }, { key: 'businessType', label: 'Business type' },
                        { key: 'clientStatus', label: 'Client status' }]}
              columns={[
                { key: 'clientName', label: 'Client', render: (r) => (
                  <div>
                    <p style={{ color: 'var(--text)' }}>{r.clientName}</p>
                    <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{r.businessType}</p>
                  </div>) },
                { key: 'daysToRenewal', label: 'Days left', align: 'right', render: (r) => (
                  <span className="font-bold" style={{
                    color: r.daysToRenewal < 0 ? 'var(--danger)'
                         : r.daysToRenewal <= 7 ? 'var(--danger)'
                         : r.daysToRenewal <= 30 ? 'var(--warning)' : 'var(--text)' }}>
                    {r.daysToRenewal < 0 ? `${Math.abs(r.daysToRenewal)} overdue` : r.daysToRenewal}
                  </span>) },
                { key: 'renewsOn', label: 'Ends', render: (r) => onDate(r.renewsOn) },
                { key: 'plan', label: 'Plan', dim: true },
                { key: 'mrrH', label: 'MRR', align: 'right', render: (r) => sar(r.mrrH) },
                /* A balance beside the expiry, because renewing someone who
                   already owes money is a decision, not a formality. */
                { key: 'balanceH', label: 'Balance', align: 'right', render: (r) => (
                  <span style={{ color: r.balanceH > 0 ? 'var(--danger)' : 'var(--text3)' }}>
                    {r.balanceH > 0 ? sar(r.balanceH) : '—'}
                  </span>) },
                { key: 'renewals', label: 'Renewals', align: 'right', dim: true },
                { key: 'lastRenewedOn', label: 'Last renewed', dim: true,
                  render: (r) => onDate(r.lastRenewedOn) },
                { key: 'clientStatus', label: 'Client', render: (r) => <StatusBadge status={r.clientStatus} /> },
                { key: 'act', label: '', sortable: false, align: 'right', render: (r) => (
                  <span className="flex gap-1.5 justify-end">
                    <button onClick={(e) => { e.stopPropagation(); setRenewing(r) }}
                            title="Renew for another 360 days"
                            className="px-2.5 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1"
                            style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                                     color: 'var(--primary)' }}>
                      <RefreshCw className="w-3.5 h-3.5" /> Renew
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); navigate(`/superadmin/clients/${r.clientId}`) }}
                            title="Open this client"
                            className="px-2.5 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                            style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                                     color: 'var(--text2)' }}>
                      View
                    </button>
                  </span>) },
              ]} />
          </div>
        </>
      </Async>

      {renewing && (
        <BigConfirm
          title="Renew this subscription" subtitle={renewing.clientName}
          confirmLabel="Renew 360 days"
          warnings={renewing.balanceH > 0
            ? [`This client owes ${sar(renewing.balanceH)}. Renewing does not collect it.`]
            : []}
          facts={[
            { label: 'Plan', value: renewing.plan },
            { label: 'Currently ends', value: onDate(renewing.renewsOn) },
            { label: 'Days remaining', value: num(renewing.daysToRenewal),
              tone: renewing.daysToRenewal <= 7 ? 'var(--danger)' : undefined },
            { label: 'MRR', value: sar(renewing.mrrH) },
            { label: 'Balance', value: renewing.balanceH ? sar(renewing.balanceH) : 'Nothing owed',
              tone: renewing.balanceH ? 'var(--danger)' : 'var(--success)' },
            { label: 'Renewals so far', value: num(renewing.renewals) },
          ]}
          remains={[
            'The new term starts the day after the current one ends, so no paid days are lost',
            'Their users, devices and data are untouched',
            'The renewal is recorded against your account',
          ]}
          onCancel={() => setRenewing(null)}
          onConfirm={renew}
        />
      )}
    </div>
  )
}
