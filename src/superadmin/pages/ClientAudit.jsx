import { useMemo, useState } from 'react'
import { Pager, usePaged } from '../ayn'
import { ChevronDown, ChevronRight, Database, History, Timer } from 'lucide-react'
import { auditService, clientService } from '../services'
import { Async, EmptyState, PageHeader, Skeleton, StatusBadge } from '../components'
import SearchSelect from '../components/SearchSelect'
import { num, usePanel, when } from '../lib'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const OP_TONE = {
  INSERT: 'var(--success)', UPDATE: 'var(--warning)',
  DELETE: 'var(--danger)', VIEW: 'var(--text3)',
}

/**
 * Everything done to one client, row by row, with the detail nested inside.
 *
 * The grid answers "what happened"; opening a row answers "what exactly
 * changed, through which endpoint, in which table, and how long it took". Both
 * on one screen, because checking the second usually follows immediately from
 * reading the first.
 */
export default function ClientAudit() {
  const clients = usePanel(() => clientService.list(), [])
  const [clientId, setClientId] = useState(null)
  const [op, setOp] = useState(null)
  const [open, setOpen] = useState(null)

  const audit = usePanel(
    () => (clientId ? auditService.forClient(clientId) : Promise.resolve([])), [clientId])

  const options = useMemo(() => (clients.data ?? []).map((c) => ({
    value: c.id, label: c.name, sub: `${c.id} · ${c.businessType} · ${c.plan}`,
  })), [clients.data])

  const rows = useMemo(
    () => (audit.data ?? []).filter((a) => !op || a.operation === op), [audit.data, op])

  const chosen = (clients.data ?? []).find((c) => c.id === clientId)

  const pg = usePaged(rows)
  return (
    <div className="space-y-4">
      <PageHeader icon={History} title="Client activity"
                  description="Every action against one client, with what changed and how long it took." />

      <div className="rounded-xl border p-4 grid gap-3"
           style={{ ...CARD, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
        <SearchSelect label="Client" value={clientId} onChange={(v) => { setClientId(v); setOpen(null) }}
                      options={options} placeholder="Choose a client" icon={Database} />

        <SearchSelect label="Operation" value={op} onChange={setOp} placeholder="All operations"
                      options={['INSERT', 'UPDATE', 'VIEW', 'DELETE'].map((o) => ({ value: o, label: o }))} />
      </div>

      {!clientId ? (
        <div className="rounded-xl border" style={CARD}>
          <EmptyState title="Choose a client"
                      body="Activity is shown one client at a time, so a row always belongs to somebody." />
        </div>
      ) : (
        <Async loading={audit.loading} error={audit.error} onRetry={audit.retry}
               skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={10} columns={6} /></div>}
               empty={rows.length === 0}
               emptyProps={{ title: 'No activity', body: `Nothing recorded for ${chosen?.name}.` }}>
          <div className="rounded-xl border overflow-hidden" style={CARD}>
            <div className="px-4 py-3 flex items-center justify-between gap-3"
                 style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                <span style={{ color: 'var(--text)' }}>{chosen?.name}</span> · {num(rows.length)} entries
              </p>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                Click a row for the full detail
              </p>
            </div>

            <table className="w-full">
              <thead>
                <tr style={{ background: 'var(--bg2)' }}>
                  {['', 'When', 'Operation', 'Action', 'Table', 'User', 'Time', 'Result'].map((h, i) => (
                    <th key={h || i}
                        className={`px-3 py-2.5 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest ${i >= 6 ? 'text-right' : 'text-left'}`}
                        style={{ color: 'var(--text3)' }}>{h}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {pg.rows.map((a) => {
                  const expanded = open === a.id

                  return (
                    <>
                      <tr key={a.id} onClick={() => setOpen(expanded ? null : a.id)}
                          className="cursor-pointer"
                          style={{ borderTop: '1px solid var(--border)',
                                   background: expanded ? 'var(--bg2)' : undefined }}>
                        <td className="px-3 py-2.5" style={{ width: 28 }}>
                          {expanded ? <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />
                                    : <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />}
                        </td>
                        <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                          {when(a.at)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="text-[length:calc(12.5px*var(--fz))] font-bold" style={{ color: OP_TONE[a.operation] }}>
                            {a.operation}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{a.label}</td>
                        <td className="px-3 py-2.5 font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                          {a.table}
                        </td>
                        <td className="px-3 py-2.5 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.admin}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-[length:calc(12.5px*var(--fz))]"
                            /* A slow call is worth noticing beside the action
                               that caused it. */
                            style={{ color: a.durationMs > 200 ? 'var(--warning)' : 'var(--text3)' }}>
                          {a.durationMs} ms
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <StatusBadge status={a.result === 'failed' ? 'critical' : 'healthy'}
                                       label={a.result} />
                        </td>
                      </tr>

                      {expanded && (
                        <tr key={`${a.id}-d`} style={{ background: 'var(--bg2)' }}>
                          <td colSpan={8} className="px-6 py-4">
                            <div className="grid gap-4"
                                 style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
                              <Detail title="Call" rows={[
                                ['Method', a.method], ['Endpoint', a.endpoint],
                                ['Table', a.table], ['Operation', a.operation],
                                ['Rows affected', num(a.rowsAffected)],
                              ]} mono />

                              <Detail title="Who and when" rows={[
                                ['User', a.admin], ['When', when(a.at)],
                                ['From', a.ip], ['Reference', a.id],
                                ['Result', a.result],
                              ]} />

                              <div>
                                <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
                                   style={{ color: 'var(--text3)' }}>What changed</p>

                                {a.before == null && a.after == null ? (
                                  <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                                    {/* A read changes nothing, and saying so is
                                        better than two empty boxes. */}
                                    Nothing — this was a read.
                                  </p>
                                ) : (
                                  <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                    <div className="rounded-lg border p-2.5"
                                         style={{ background: 'var(--danger-light)', borderColor: 'var(--danger)' }}>
                                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>Before</p>
                                      <p className="font-mono text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text)' }}>
                                        {a.before ?? '—'}
                                      </p>
                                    </div>
                                    <div className="rounded-lg border p-2.5"
                                         style={{ background: 'var(--success-light)', borderColor: 'var(--success)' }}>
                                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--success)' }}>After</p>
                                      <p className="font-mono text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text)' }}>
                                        {a.after ?? '—'}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                <p className="text-[length:calc(12.5px*var(--fz))] mt-3 flex items-center gap-1.5"
                                   style={{ color: 'var(--text3)' }}>
                                  <Timer className="w-3.5 h-3.5" /> Query took {a.durationMs} ms
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  )
                })}
              </tbody>
            </table>
              <Pager p={pg} />
          </div>
        </Async>
      )}
    </div>
  )
}

function Detail({ title, rows, mono }) {
  return (
    <div>
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2"
         style={{ color: 'var(--text3)' }}>{title}</p>
      <dl className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className={`text-[length:calc(12.5px*var(--fz))] shrink-0 truncate ${mono ? 'font-mono' : ''}`}
                style={{ color: 'var(--text)', maxWidth: 200 }} title={String(v ?? '')}>
              {v ?? '—'}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
