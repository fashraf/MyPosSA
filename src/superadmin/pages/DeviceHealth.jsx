import { useState } from 'react'
import { Activity, Radio, Smartphone, Monitor } from 'lucide-react'
import { PageHeader } from '../components'
import { observability } from '../services'
import { usePanel, ago } from '../lib'
import { useToast } from '../toast'
import { ClientBadge } from '../components/ClientLogo'
import { Note, Panel, Pill, Segmented, Stamp, StatCard, Table } from '../ayn'

const mb = (b) => (b == null || b < 0 ? '—' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`)

/**
 * Health → Devices: every till, phone and browser that signed in, from its own silent reports. What it runs, when
 * it last reported, storage, orders waiting offline, how the API answers it and its recent errors. Ping asks a
 * device for a fresh report (it answers within about a minute when online).
 */
export default function DeviceHealth() {
  const toast = useToast()
  const [days, setDays] = useState('7')
  const [show, setShow] = useState('')
  const r = usePanel(() => observability.deviceHealth({ days }), [days])
  const all = r.data ?? []
  const rows = all.filter((d) => !show || (show === 'online' ? d.online : show === 'offline' ? !d.online : show === 'app' ? d.channel === 'app' : show === 'web' ? d.channel === 'web' : show === 'waiting' ? (d.report?.outbox?.waiting ?? 0) > 0 : true))
  const ping = async (d) => {
    try { await observability.pingDevice(d.clientId, d.deviceId); toast.success('Asked for a fresh report', 'Refresh in a minute to see it.') }
    catch (e) { toast.error('Could not ping', e.message) }
  }
  const waiting = all.reduce((n, d) => n + (d.report?.outbox?.waiting ?? 0), 0)
  return (
    <div className="space-y-4">
      <PageHeader icon={Activity} title="Devices" description="Every till, phone and browser: versions, last report, storage, offline orders, how the API answers it, errors." />
      <div className="ayn-grid">
        <StatCard label="Devices" value={all.length} sub={`${all.filter((d) => d.online).length} reporting now`} onClick={() => setShow('')} />
        <StatCard icon={Smartphone} label="App" value={all.filter((d) => d.channel === 'app').length} onClick={() => setShow('app')} />
        <StatCard icon={Monitor} label="Web" value={all.filter((d) => d.channel === 'web').length} onClick={() => setShow('web')} />
        <StatCard label="Orders waiting offline" value={waiting} tone={waiting ? 'warn' : 'ok'} onClick={() => setShow('waiting')} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Segmented value={show} onChange={setShow} options={[['', 'All'], ['online', 'Reporting'], ['offline', 'Silent'], ['app', 'App'], ['web', 'Web'], ['waiting', 'Orders waiting']]} />
        <Segmented value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days']]} />
      </div>
      {r.error && <Note tone="bad" title="Could not load">{r.error.message}</Note>}
      <Panel pad={false}>
        <Table rows={rows.map((d) => ({ ...d, id: `${d.clientId}:${d.deviceId}` }))} empty={r.loading ? 'Reading…' : 'No device has reported yet.'}
          expand={(d) => <DeviceReport d={d} />}
          columns={[
            ['Device', (d) => <span className="flex flex-col"><b style={{ color: 'var(--text)' }}>{d.deviceName ?? d.deviceId}</b><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{d.report?.os ?? ''}{d.user ? ` · ${d.user}` : ''}</span></span>],
            ['Client', (d) => <ClientBadge id={d.clientId} name={d.client} size={22} />],
            ['Runs', (d) => <span className="flex flex-col"><span>{d.channel === 'app' ? `App ${d.appVersion ?? '?'}` : 'Web'}</span><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>web {d.webVersion ?? '?'}</span></span>],
            ['Last report', (d) => <span className="flex flex-col"><Stamp at={d.lastSeenAt} /><Pill tone={d.online ? 'ok' : 'neutral'}>{d.online ? 'reporting' : `silent ${ago(d.lastSeenAt)}`}</Pill></span>],
            ['API', (d) => d.report?.api ? <span className="flex flex-col"><span>{d.report.api.calls} calls · avg {d.report.api.avgMs} ms</span><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: d.report.api.failures ? 'var(--danger)' : 'var(--text3)' }}>p95 {d.report.api.p95Ms} ms · {d.report.api.failures} failed</span></span> : '—'],
            ['Storage', (d) => <span className="flex flex-col"><span>{mb(d.report?.storage?.usageBytes)} of {mb(d.report?.storage?.quotaBytes)}</span><span className="text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>local data {mb(d.report?.storage?.localStorageBytes)}</span></span>],
            ['Offline orders', (d) => { const o = d.report?.outbox; return o ? <Pill tone={o.failed ? 'bad' : o.waiting ? 'warn' : 'ok'}>{o.waiting} waiting{o.failed ? ` · ${o.failed} refused` : ''}</Pill> : '—' }],
            ['', (d) => <button onClick={(e) => { e.stopPropagation(); ping(d) }} className="h-8 px-3 rounded-lg border inline-flex items-center gap-1.5 text-[length:calc(12px*var(--fz))]" style={{ borderColor: 'var(--border)', color: 'var(--text)' }} title={d.pingRequestedAt ? `Last ping ${ago(d.pingRequestedAt)}${d.pingAnsweredAt ? `, answered ${ago(d.pingAnsweredAt)}` : ', not answered yet'}` : 'Ask for a fresh report'}><Radio className="w-3.5 h-3.5" /> Ping</button>],
          ]} />
      </Panel>
    </div>
  )
}

function DeviceReport({ d }) {
  const r = d.report ?? {}
  const kv = [
    ['Device id', d.deviceId], ['Model', r.model], ['Browser', r.browser], ['Screen', r.screen], ['Viewport', r.viewport], ['Language', r.language],
    ['Page', r.page], ['Online', r.online ? 'yes' : 'no'], ['Up for', r.uptimeSec != null ? `${Math.round(r.uptimeSec / 60)} min` : '—'],
    ['Memory', r.memory ? `${mb(r.memory.usedBytes)} of ${mb(r.memory.limitBytes)}` : r.deviceMemoryGb ? `${r.deviceMemoryGb} GB device` : '—'],
    ['Network', r.connection ? `${r.connection.type ?? ''} ${r.connection.downlinkMbps ?? ''} Mbps · rtt ${r.connection.rttMs ?? ''} ms` : '—'],
    ['Battery', r.battery ? `${r.battery.level}%${r.battery.charging ? ' charging' : ''}` : '—'],
    ['First seen', d.firstSeenAt ? new Date(d.firstSeenAt).toLocaleString('en-GB') : '—'], ['Report reason', r.reason],
    ['Oldest offline order', r.outbox?.oldestAt ? new Date(r.outbox.oldestAt).toLocaleString('en-GB') : '—'],
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-2 p-3">
      <div className="space-y-1">
        {kv.map(([k, v]) => <div key={k} className="flex justify-between gap-3 text-[length:calc(12px*var(--fz))] border-b border-dotted py-1" style={{ borderColor: 'var(--border2)' }}><span style={{ color: 'var(--text3)' }}>{k}</span><span className="truncate" style={{ color: 'var(--text)' }} dir="ltr">{v ?? '—'}</span></div>)}
      </div>
      <div className="space-y-3">
        <div>
          <p className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text3)' }}>API by endpoint (since the report before)</p>
          {(r.api?.endpoints ?? []).length === 0 ? <p style={{ color: 'var(--text3)' }}>—</p> : r.api.endpoints.map((e) => (
            <div key={e.endpoint} className="flex justify-between gap-3 text-[length:calc(12px*var(--fz))] py-0.5"><span className="font-mono truncate" dir="ltr">{e.endpoint}</span><span style={{ color: e.errors ? 'var(--danger)' : 'var(--text2)' }}>{e.calls}× · {e.avgMs}/{e.maxMs} ms{e.errors ? ` · ${e.errors} failed` : ''}</span></div>
          ))}
        </div>
        <div>
          <p className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text3)' }}>Recent errors</p>
          {(r.errors ?? []).length === 0 ? <p style={{ color: 'var(--text3)' }}>None</p> : r.errors.map((e, i) => (
            <p key={i} className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--danger)' }}>{new Date(e.at).toLocaleTimeString('en-GB')} · {e.message}{e.where ? ` (${e.where})` : ''}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
