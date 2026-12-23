import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Cloud, Cpu, Database, HardDrive, Info, MemoryStick, Layers, Server } from 'lucide-react'

/**
 * "This server": who hosts it and what it is, in a few clean tiles. Every tile has a large tooltip (hover or tap)
 * that explains the value in plain words. Data from GET /api/sa/server/details.
 */
const gb = (b) => (b == null ? null : b >= 1e12 ? `${(b / 1e12).toFixed(1)} TB` : `${(b / 1e9).toFixed(b >= 1e11 ? 0 : 1)} GB`)
const days = (s) => {
  if (s == null) return null
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600)
  return d ? `${d} day${d === 1 ? '' : 's'} ${h} h` : `${h} h ${Math.floor((s % 3600) / 60)} min`
}

function BigTip({ title, lines, children }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  /* Shown in a portal at a fixed place so the panel's rounded clipping never cuts it off. */
  const show = () => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const w = Math.min(360, window.innerWidth * 0.85)
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8))
    const below = r.bottom + 8 + 200 < window.innerHeight
    setPos({ left, width: w, ...(below ? { top: r.bottom + 8 } : { bottom: window.innerHeight - r.top + 8 }) })
  }
  const open = pos != null
  const setOpen = (v) => (v ? show() : setPos(null))
  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
         onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen(!open)} tabIndex={0}
         data-testid="server-tile">
      {children}
      {open && createPortal(
        <div role="tooltip" className="fixed z-[90] rounded-xl border p-3.5 shadow-xl pointer-events-none"
             style={{ ...pos, background: 'var(--card, #fff)', borderColor: 'var(--border2)' }}>
          <p className="font-semibold mb-1.5 text-[length:calc(13.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{title}</p>
          <ul className="space-y-1 text-[length:calc(12.5px*var(--fz))] leading-relaxed" style={{ color: 'var(--text2)' }}>
            {lines.filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </div>, document.body
      )}
    </div>
  )
}

function Tile({ icon: Icon, label, value, sub, tip }) {
  return (
    <BigTip title={tip.title} lines={tip.lines}>
      <div className="rounded-xl border px-3 py-2.5 h-full cursor-help hover:bg-black/[.02]" style={{ borderColor: 'var(--border2)' }}>
        <div className="flex items-center gap-1.5 text-[length:calc(11px*var(--fz))] uppercase tracking-wide" style={{ color: 'var(--text3)' }}>
          <Icon className="w-3.5 h-3.5" /> {label} <Info className="w-3 h-3 ms-auto opacity-60" />
        </div>
        <p className="mt-1 font-semibold truncate text-[length:calc(14px*var(--fz))]" style={{ color: 'var(--text)' }}>{value ?? '—'}</p>
        {sub && <p className="truncate text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{sub}</p>}
      </div>
    </BigTip>
  )
}

export default function ServerDetails({ data }) {
  if (!data) return <p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>Reading server details…</p>
  const p = data.provider ?? {}, m = data.machine ?? {}, s = data.software ?? {}, a = data.addresses ?? {}
  const diskUsed = m.diskTotalBytes != null && m.diskFreeBytes != null ? m.diskTotalBytes - m.diskFreeBytes : null
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 mt-3" data-testid="server-details">
      <Tile icon={Cloud} label="Hosted by" value={p.name ?? 'Unknown provider'} sub={[p.location, p.zone].filter(Boolean).join(' · ') || null}
        tip={{ title: 'Who runs this machine', lines: [
          p.name ? `Provider: ${p.name}.` : 'The provider did not answer its metadata address; set Server__Provider on the API to name it.',
          p.region && `Region: ${p.region}${p.zone ? `, zone ${p.zone}` : ''}. Data stays in this region.`,
          p.fromMetadata ? 'Read live from the provider\u2019s own metadata service.' : null,
        ] }} />
      <Tile icon={Server} label="Instance" value={p.instanceType ?? data.name} sub={p.instanceId ?? data.name}
        tip={{ title: 'The virtual machine', lines: [
          p.instanceType && `Type ${p.instanceType}: the size you pay for (CPU and memory are fixed by it).`,
          p.instanceId && `Instance ID ${p.instanceId}: quote it to the provider\u2019s support.`,
          `Server name: ${data.name}.`, data.environment && `Environment: ${data.environment}.`,
          m.uptimeSeconds != null && `Running for ${days(m.uptimeSeconds)} since the last restart.`,
        ] }} />
      <Tile icon={Cpu} label="Processor" value={m.cpuCores != null ? `${m.cpuCores} vCPU` : null} sub={m.cpuModel}
        tip={{ title: 'CPU', lines: [
          `${m.cpuCores ?? '?'} virtual cores${m.cpuModel ? ` (${m.cpuModel})` : ''}.`,
          'The CPU gauge above is how busy they are now. Long stretches over 70% mean it is time for a bigger instance.',
        ] }} />
      <Tile icon={MemoryStick} label="Memory" value={gb(m.memoryTotalBytes)} sub={m.swapTotalBytes ? `+ ${gb(m.swapTotalBytes)} swap` : null}
        tip={{ title: 'Memory (RAM)', lines: [
          `${gb(m.memoryTotalBytes) ?? '?'} in total, shared by the database, the API and the web apps.`,
          m.swapTotalBytes ? `${gb(m.swapTotalBytes)} of disk acts as overflow (swap): slower, a safety net only.` : 'No swap: if memory runs out, a program is stopped.',
          'The Memory gauge above turns amber at 75% and red at 90%.',
        ] }} />
      <Tile icon={HardDrive} label="Disk" value={gb(m.diskTotalBytes)} sub={m.diskFreeBytes != null ? `${gb(m.diskFreeBytes)} free` : null}
        tip={{ title: 'Disk', lines: [
          `${gb(m.diskTotalBytes) ?? '?'} in total, ${gb(diskUsed) ?? '?'} used, ${gb(m.diskFreeBytes) ?? '?'} free.`,
          'Holds the databases, local backups and logs. Off-site copies are under Settings → Backups.',
        ] }} />
      <Tile icon={Layers} label="Software" value={m.os} sub={[s.database, s.api && `API ${s.api}`].filter(Boolean).join(' · ')}
        tip={{ title: 'What runs on it', lines: [
          m.os && `Operating system: ${m.os}${m.kernel ? ` (kernel ${m.kernel})` : ''}, ${m.architecture ?? ''}.`,
          s.database && `Database: ${s.database}, on this same server, closed to the internet.`,
          s.api && `API version ${s.api} on ${s.dotnet ?? '.NET'}.`,
          m.inContainer ? 'The apps run in Docker containers.' : null,
          a.pos && `POS: ${a.pos}`, a.ayn && `Ayn: ${a.ayn}`,
        ] }} />
      <p className="col-span-full flex items-center gap-1 text-[length:calc(11px*var(--fz))]" style={{ color: 'var(--text3)' }}>
        <Database className="w-3 h-3" /> Hover or tap a tile for details. Read every 10 minutes.
      </p>
    </div>
  )
}
