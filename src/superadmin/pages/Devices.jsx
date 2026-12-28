import { useMemo, useState } from 'react'
import {
  ArrowRight, Check, Cpu, HardDrive, History, Package, Pencil, Plus, ShieldCheck, X,
} from 'lucide-react'
import { clientService, deviceService } from '../services'
import { LIFECYCLE, canMove, requiresClient } from '../services/devices'
import { Async, PageHeader, Skeleton } from '../components'
import SearchSelect from '../components/SearchSelect'
import SubNav from '../components/SubNav'
import Copyable from '../components/Copyable'
import { MAINT_NAV } from './Features'
import { ago, num, onDate, usePanel, when } from '../lib'
import { useToast } from '../toast'
import DataTable from '../../lib/DataTable'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const TYPES = ['Handheld', 'Countertop', 'Card terminal', 'Printer', 'Label printer']
const MAKERS = ['SUNMI', 'PAX', 'Ingenico', 'Epson', 'Zebra', 'Verifone']

/** The hardware register. */
export default function Devices() {
  const toast = useToast()
  const devices = usePanel(() => deviceService.list(), [])
  const clients = usePanel(() => clientService.list(), [])

  const [status, setStatus] = useState('all')
  const [open, setOpen] = useState(null)     // the device being inspected
  const [draft, setDraft] = useState(null)   // the device being edited
  const [moving, setMoving] = useState(null) // a lifecycle change awaiting confirmation
  /* What the server answers is kept until the list reloads, so a change shows at once. */
  const [local, setLocal] = useState(null)

  /* The API leaves out empty fields: fill them so every input stays a controlled field. */
  const all = (local ?? devices.data ?? []).map((d) => ({ macAddress: '', imei: null, notes: '', clientId: null, clientName: null,
    branchId: null, branchName: null, terminalId: null, installedOn: null, lastOnlineAt: null, ...d }))

  const counts = useMemo(() => {
    const c = { all: all.length, warranty: 0 }
    for (const k of Object.keys(LIFECYCLE)) c[k] = all.filter((d) => d.status === k).length
    c.warranty = all.filter((d) => d.status !== 'retired' &&
      new Date(d.warrantyEndsOn) - Date.now() < 90 * 864e5).length
    return c
  }, [all])

  const rows = all.filter((d) => {
    if (status === 'all') return true
    if (status === 'warranty') {
      return d.status !== 'retired' && new Date(d.warrantyEndsOn) - Date.now() < 90 * 864e5
    }
    return d.status === status
  })

  const put = (saved) => {
    setLocal(all.some((x) => x.id === saved.id) ? all.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...all])
  }

  /* Saved on the server (with the device's history and the audit log); a refusal says why. */
  const save = async (d) => {
    try {
      const isNew = !all.some((x) => x.id === d.id)
      const saved = await deviceService.save(isNew ? { ...d, id: null } : d)
      put(saved); setDraft(null)
      toast.success(isNew ? `${saved.name} added` : `${saved.name} updated`, saved.status === 'assigned' && d.status === 'available' ? 'Assigned to the client.' : undefined)
    } catch (e) {
      const fields = e.body?.errors
      toast.error('Could not save', fields ? Object.values(fields).flat().join(' ') : e.message)
    }
  }

  const move = async (device, to, reason) => {
    try {
      const saved = await deviceService.move(device.id, to, reason)
      put(saved); setMoving(null)
      toast.success(`${device.name} is now ${LIFECYCLE[to].label.toLowerCase()}`)
    } catch (e) {
      const fields = e.body?.errors
      toast.error('Could not change it', fields ? Object.values(fields).flat().join(' ') : e.message)
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader
        icon={Cpu} title="Maintenance"
        description="Every piece of hardware, where it is and what state it is in."
        actions={
          <button onClick={() => setDraft(blank())} title="Add a device to the register"
                  className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5"
                  style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Plus className="w-4 h-4" /> Add device
          </button>
        }
        strip={
          <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))' }}>
            {[
              ['all', 'All devices', counts.all, 'var(--primary)'],
              ['available', 'Available', counts.available, LIFECYCLE.available.tone],
              ['assigned', 'Assigned', counts.assigned, LIFECYCLE.assigned.tone],
              ['active', 'Active', counts.active, LIFECYCLE.active.tone],
              ['suspended', 'Suspended', counts.suspended, LIFECYCLE.suspended.tone],
              ['retired', 'Retired', counts.retired, LIFECYCLE.retired.tone],
              /* Warranty is not a lifecycle state, but it is the other thing
                 worth filtering by — a fault is cheaper inside it. */
              ['warranty', 'Warranty < 90d', counts.warranty, 'var(--warning)'],
            ].map(([key, label, value, tone]) => {
              const on = status === key
              return (
                <button key={key} onClick={() => setStatus(key)} title={`Show ${label.toLowerCase()}`}
                        className="rounded-xl border px-3 py-2 text-start transition-all"
                        style={{ background: on ? 'var(--bg2)' : 'var(--card)',
                                 borderColor: on ? tone : 'var(--border)',
                                 borderInlineStart: `2px solid ${tone}`,
                                 boxShadow: on ? `0 0 0 1px ${tone}` : undefined }}>
                  <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}</span>
                  <span className="block font-mono font-bold text-[length:calc(15px*var(--fz))]"
                        style={{ color: 'var(--text)' }}>{num(value)}</span>
                </button>
              )
            })}
          </div>
        }
      />

      <Async loading={devices.loading} error={devices.error} onRetry={devices.retry}
             skeleton={<div className="rounded-xl border" style={CARD}><Skeleton rows={10} columns={7} /></div>}
             noResults={!devices.loading && rows.length === 0 && all.length > 0}
             onClear={() => setStatus('all')}>
        <div className="rounded-xl border" style={CARD}>
          <DataTable rows={rows} pageSize={25}
            onRowClick={(d) => setOpen(d)}
            initialSort={{ key: 'id', dir: 'asc' }}
            searchKeys={['id', 'serial', 'name', 'manufacturer', 'model', 'clientName',
                         'branchName', 'macAddress', 'imei']}
            filters={[{ key: 'manufacturer', label: 'Manufacturer' }, { key: 'type', label: 'Type' },
                      { key: 'clientName', label: 'Client' }, { key: 'os', label: 'OS' }]}
            columns={[
              { key: 'serial', label: 'Serial', render: (d) => <Copyable value={d.serial} /> },
              { key: 'name', label: 'Device', render: (d) => (
                <div>
                  <p style={{ color: 'var(--text)' }}>{d.manufacturer} {d.model}</p>
                  <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{d.type} · {d.os}</p>
                </div>) },
              { key: 'clientName', label: 'Assigned to', render: (d) => (
                d.clientName
                  ? <div>
                      <p style={{ color: 'var(--text)' }}>{d.clientName}</p>
                      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{d.branchName}</p>
                    </div>
                  : <span style={{ color: 'var(--text3)' }}>unassigned</span>) },
              { key: 'status', label: 'Status', render: (d) => (
                <span className="inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))]"
                      style={{ color: 'var(--text2)' }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: LIFECYCLE[d.status].tone }} />
                  {LIFECYCLE[d.status].label}
                </span>) },
              { key: 'lastOnlineAt', label: 'Last online', dim: true,
                render: (d) => (d.lastOnlineAt ? ago(d.lastOnlineAt) : '—') },
              { key: 'warrantyEndsOn', label: 'Warranty', render: (d) => {
                const left = Math.round((new Date(d.warrantyEndsOn) - Date.now()) / 864e5)
                return (
                  <span style={{ color: left < 0 ? 'var(--text3)'
                                      : left < 90 ? 'var(--warning)' : 'var(--text2)' }}
                        title={d.warrantyEndsOn}>
                    {left < 0 ? 'expired' : `${left} d`}
                  </span>
                ) } },
            ]} />
        </div>
      </Async>

      {open && (
        <DeviceSheet device={open} onClose={() => setOpen(null)}
                     onEdit={() => { setDraft(open); setOpen(null) }}
                     onMove={(to) => { setMoving({ device: open, to }); setOpen(null) }} />
      )}

      {draft && (
        <EditSheet draft={draft} clients={clients.data ?? []} onClose={() => setDraft(null)}
                   onSave={save} />
      )}

      {moving && (
        <MoveSheet {...moving} onClose={() => setMoving(null)}
                   onConfirm={(reason) => move(moving.device, moving.to, reason)} />
      )}
    </div>
  )
}

const blank = () => ({
  id: `new-${Date.now()}`,
  serial: '', name: '', manufacturer: 'SUNMI', model: '', type: 'Countertop', os: '',
  macAddress: '', imei: null,
  purchasedOn: new Date().toISOString().slice(0, 10),
  warrantyEndsOn: new Date(Date.now() + 730 * 864e5).toISOString().slice(0, 10),
  status: 'available', clientId: null, clientName: null, branchId: null, branchName: null,
  terminalId: null, installedOn: null, lastOnlineAt: null, notes: '',
})

/** Everything known about one device, and where it has been. */
function DeviceSheet({ device, onClose, onEdit, onMove }) {
  const history = usePanel(() => deviceService.history(device.id), [device.id])
  const left = Math.round((new Date(device.warrantyEndsOn) - Date.now()) / 864e5)

  return (
    <Sheet title={device.name} icon={HardDrive} onClose={onClose} wide>
      <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(0,7fr) minmax(0,5fr)' }}>
        <div className="space-y-4">
          <div className="grid gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Facts title="Hardware" rows={[
              ['Device ID', device.id], ['Serial', device.serial],
              ['Manufacturer', device.manufacturer], ['Model', device.model],
              ['Type', device.type], ['OS', device.os],
              ['MAC', device.macAddress],
              /* Only cellular devices have one, and an empty cell is honest. */
              ['IMEI', device.imei ?? 'not applicable']]} />

            <Facts title="Placement" rows={[
              ['Status', LIFECYCLE[device.status].label],
              ['Client', device.clientName ?? 'unassigned'],
              ['Branch', device.branchName ?? '—'],
              ['Terminal', device.terminalId ?? '—'],
              ['Installed', onDate(device.installedOn)],
              ['Last online', device.lastOnlineAt ? ago(device.lastOnlineAt) : 'never'],
              ['Purchased', onDate(device.purchasedOn)],
              ['Warranty', left < 0 ? `expired ${onDate(device.warrantyEndsOn)}`
                                    : `${left} days · ${onDate(device.warrantyEndsOn)}`]]} />
          </div>

          {device.notes && (
            <div className="rounded-xl border px-3 py-2" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Notes</p>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{device.notes}</p>
            </div>
          )}

          {/* Only the moves this state permits. Activating a device nobody owns
              is not offered rather than refused after the click. */}
          <div>
            <p className="ayn-heading">Move it to</p>
            <div className="flex flex-wrap gap-2">
              {LIFECYCLE[device.status].next.map((to) => {
                const blocked = requiresClient(to) && !device.clientId
                return (
                  <button key={to} onClick={() => onMove(to)} disabled={blocked}
                          title={blocked ? 'Assign it to a client first' : `Move to ${LIFECYCLE[to].label}`}
                          className="px-3 py-1.5 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 disabled:opacity-40"
                          style={{ background: 'var(--card2)', borderColor: LIFECYCLE[to].tone,
                                   color: LIFECYCLE[to].tone }}>
                    <ArrowRight className="w-3.5 h-3.5" /> {LIFECYCLE[to].label}
                  </button>
                )
              })}
              {LIFECYCLE[device.status].next.length === 0 && (
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                  Retired is the end of the line — nothing moves out of it.
                </p>
              )}

              <button onClick={onEdit} title="Edit this device"
                      className="px-3 py-1.5 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5 ms-auto"
                      style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
            </div>
          </div>
        </div>

        <div>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5"
             style={{ color: 'var(--text3)' }}><History className="w-3.5 h-3.5" /> History</p>

          <Async loading={history.loading} error={history.error} onRetry={history.retry}
                 skeleton={<Skeleton rows={4} />}>
            <ol className="space-y-2">
              {(history.data ?? []).map((h, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="flex flex-col items-center shrink-0">
                    <span className="w-2 h-2 rounded-full mt-1.5"
                          style={{ background: i === 0 ? 'var(--primary)' : 'var(--border)' }} />
                    {i < (history.data.length - 1) && (
                      <span className="flex-1 w-px my-1" style={{ background: 'var(--border)' }} />
                    )}
                  </span>
                  <span className="pb-1">
                    <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{h.event}</span>
                    <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{h.detail}</span>
                    <span className="block text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                      {when(h.at)} · {h.by}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </Async>
        </div>
      </div>
    </Sheet>
  )
}

function EditSheet({ draft, clients, onClose, onSave }) {
  const [d, setD] = useState(draft)
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })

  const errors = {}
  if (!d.serial.trim()) errors.serial = 'A serial number is required.'
  if (!d.model.trim()) errors.model = 'A model is required.'
  if (d.macAddress && !/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(d.macAddress)) {
    errors.macAddress = 'Six pairs of hex, separated by colons.'
  }
  if (d.warrantyEndsOn < d.purchasedOn) errors.warrantyEndsOn = 'Warranty ends before it was bought.'

  const name = `${d.manufacturer} ${d.model}`.trim()

  return (
    <Sheet title={draft.serial ? `Edit ${draft.name}` : 'New device'} icon={Package} onClose={onClose} wide>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <Field label="Serial number" required error={errors.serial}>
          <Input value={d.serial} onChange={set('serial')} placeholder="SU8A2F19C4B7" />
        </Field>
        <Field label="Manufacturer">
          <SearchSelect value={d.manufacturer} clearable={false}
                        onChange={(v) => setD({ ...d, manufacturer: v })}
                        options={MAKERS.map((m) => ({ value: m, label: m }))} />
        </Field>
        <Field label="Model" required error={errors.model}>
          <Input value={d.model} onChange={set('model')} placeholder="V2 Pro" />
        </Field>
        <Field label="Device type">
          <SearchSelect value={d.type} clearable={false} onChange={(v) => setD({ ...d, type: v })}
                        options={TYPES.map((t) => ({ value: t, label: t }))} />
        </Field>
        <Field label="OS / version"><Input value={d.os} onChange={set('os')} placeholder="Android 13" /></Field>
        <Field label="MAC address" error={errors.macAddress}>
          <Input value={d.macAddress} onChange={set('macAddress')} placeholder="A4:B2:19:C4:7E:01" />
        </Field>
        <Field label="IMEI" hint="Cellular devices only.">
          <Input value={d.imei ?? ''} onChange={(e) => setD({ ...d, imei: e.target.value || null })}
                 placeholder="356000000000123" />
        </Field>
        <Field label="Purchased"><Input type="date" value={d.purchasedOn} onChange={set('purchasedOn')} /></Field>
        <Field label="Warranty ends" error={errors.warrantyEndsOn}>
          <Input type="date" value={d.warrantyEndsOn} onChange={set('warrantyEndsOn')} />
        </Field>

        <Field label="Assigned client" hint="Leave empty to keep it in stock.">
          <SearchSelect value={d.clientId}
                        onChange={(v) => setD({ ...d, clientId: v,
                          clientName: clients.find((c) => c.id === v)?.name ?? null,
                          /* Changing client invalidates the branch, so it is
                             cleared rather than left pointing elsewhere. */
                          branchId: null, branchName: null,
                          status: v ? (d.status === 'available' ? 'assigned' : d.status) : 'available' })}
                        placeholder="Unassigned"
                        options={clients.map((c) => ({ value: c.id, label: c.name, sub: c.id }))} />
        </Field>
        <Field label="Branch">
          <Input value={d.branchName ?? ''} onChange={(e) => setD({ ...d, branchName: e.target.value })}
                 placeholder="Main Branch" />
        </Field>
      </div>

      <Field label="Notes" className="mt-3">
        <textarea value={d.notes} onChange={set('notes')} rows={2}
                  className="w-full px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
                  style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
      </Field>

      <div className="flex items-center justify-between gap-3 mt-4">
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: Object.keys(errors).length ? 'var(--danger)' : 'var(--text3)' }}>
          {Object.keys(errors).length
            ? Object.values(errors).join(' ')
            : `Will be saved as ${name || 'a new device'}.`}
        </p>
        <span className="flex gap-2 shrink-0">
          <button onClick={onClose} className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            Cancel
          </button>
          <button onClick={() => onSave({ ...d, name })} disabled={Object.keys(errors).length > 0}
                  className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Check className="w-3.5 h-3.5" /> Save
          </button>
        </span>
      </div>
    </Sheet>
  )
}

/** A lifecycle change, with what it does spelled out. */
function MoveSheet({ device, to, onClose, onConfirm }) {
  const [reason, setReason] = useState('')

  const effects = {
    assigned: ['It belongs to this client but is not yet switched on',
               'It stops counting as available stock'],
    active: ['It starts taking payments and reporting in',
             'It counts against the client’s device limit'],
    suspended: ['It stops taking payments immediately',
                'It stays with the client and keeps its history'],
    available: ['It is unassigned from the client and branch',
                'Its last-online time is cleared',
                'It returns to stock and can be sent out again'],
    retired: ['It is unassigned and taken out of service permanently',
              'Its history is kept',
              'Nothing moves out of retired — this cannot be undone here'],
  }[to] ?? []

  return (
    <Sheet title={`Move to ${LIFECYCLE[to].label}`} icon={ShieldCheck}
           danger={to === 'retired'} onClose={onClose}>
      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
        {device.name} · <span className="font-mono">{device.serial}</span>
        {device.clientName ? ` · ${device.clientName}` : ''}
      </p>

      <ul className="mt-3 space-y-1">
        {effects.map((e) => (
          <li key={e} className="text-[length:calc(12.5px*var(--fz))] flex items-start gap-2" style={{ color: 'var(--text2)' }}>
            <ArrowRight className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: LIFECYCLE[to].tone }} />
            {e}
          </li>
        ))}
      </ul>

      <label className="block mt-3">
        <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
          Note {to === 'retired' && <span style={{ color: 'var(--danger)' }}>*</span>}
        </span>
        <input value={reason} onChange={(e) => setReason(e.target.value)}
               placeholder={to === 'retired' ? 'Why is it being retired?' : 'Optional'}
               className="w-full mt-1 px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
               style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
      </label>

      <div className="flex justify-end gap-2 mt-4">
        <button onClick={onClose} className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))]"
                style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
          Cancel
        </button>
        <button onClick={() => onConfirm(reason)} disabled={to === 'retired' && !reason.trim()}
                className="px-3.5 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                style={{ background: LIFECYCLE[to].tone, borderColor: LIFECYCLE[to].tone, color: '#fff' }}>
          {LIFECYCLE[to].label}
        </button>
      </div>
    </Sheet>
  )
}

/*──────────────────────────────────────────────────────────────── bits ──*/

function Sheet({ title, icon: Icon, danger, wide, onClose, children }) {
  const accent = danger ? 'var(--danger)' : 'var(--primary)'

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4"
         style={{ background: 'rgba(15,23,42,.5)' }} onClick={onClose}>
      <div className="rounded-2xl border w-full overflow-hidden"
           onClick={(e) => e.stopPropagation()}
           style={{ ...CARD, boxShadow: 'var(--shadow-md)',
                    maxWidth: wide ? 940 : 520, maxHeight: '86vh' }}>
        <div className="px-4 py-3 flex items-center justify-between"
             style={{ background: 'var(--bg2)', borderBottom: `2px solid ${accent}` }}>
          <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest flex items-center gap-1.5"
             style={{ color: accent }}>
            {Icon && <Icon className="w-3.5 h-3.5" />} {title}
          </p>
          <button onClick={onClose} style={{ color: 'var(--text3)' }} title="Close" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 py-3.5 overflow-y-auto" style={{ maxHeight: 'calc(86vh - 50px)' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function Facts({ title, rows }) {
  return (
    <div>
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1.5"
         style={{ color: 'var(--text3)' }}>{title}</p>
      <dl className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0 truncate"
                style={{ color: 'var(--text)', maxWidth: 150 }} title={String(v ?? '')}>{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Field({ label, required, hint, error, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
        {label}{required && <span style={{ color: 'var(--danger)' }}> *</span>}
      </span>
      <div className="mt-1">{children}</div>
      {error ? <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--danger)' }}>{error}</p>
             : hint ? <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{hint}</p> : null}
    </label>
  )
}

const Input = (props) => (
  <input {...props} className="w-full px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
         style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
)
