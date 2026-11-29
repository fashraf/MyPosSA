import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Search, SlidersHorizontal } from 'lucide-react'
import { Button, Input } from './ui'
import SearchSelect from '../superadmin/components/SearchSelect'

/**
 * One table for every tab.
 *
 * Search, sort and paging written once. Four tabs here and four more on the
 * client page would otherwise be eight implementations of the same thing,
 * drifting apart — and the page-size dropdown would work differently on each.
 */
export default function DataTable({
  columns, rows, searchKeys, filters = [], initialSort, pageSize: initial = 25, empty = 'Nothing to show.',
  onRowClick, toolbar,
}) {
  const [q, setQ] = useState('')
  const [adv, setAdv] = useState({})
  const [showAdv, setShowAdv] = useState(false)
  const [sort, setSort] = useState(initialSort ?? { key: columns[0].key, dir: 'asc' })
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(initial)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()

    return rows.filter((r) => {
      for (const f of filters) {
        const want = adv[f.key]
        if (!want) continue
        const have = String(r[f.key] ?? '').toLowerCase()
        if (f.type === 'min' && Number(r[f.key] ?? 0) < Number(want)) return false
        if (f.type !== 'min' && !have.includes(String(want).toLowerCase())) return false
      }
      if (!needle) return true
      return (searchKeys ?? columns.map((c) => c.key))
        .some((k) => String(r[k] ?? '').toLowerCase().includes(needle))
    })
  }, [rows, q, adv, filters, searchKeys, columns])

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort.key)
    const pick = col?.sortValue ?? ((r) => r[sort.key])

    return [...filtered].sort((a, b) => {
      const x = pick(a), y = pick(b)
      /* Numbers compare as numbers; anything else as text. Sorting 9 above 10
         because "9" > "1" is the classic way a total column misleads. */
      const cmp = typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x ?? '').localeCompare(String(y ?? ''))
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [filtered, sort, columns])

  const pages = Math.max(1, Math.ceil(sorted.length / size))
  const safePage = Math.min(page, pages)
  const shown = sorted.slice((safePage - 1) * size, safePage * size)

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  return (
    <div>
      {/* Filters, search, detailed search and page size on ONE line (scrolls sideways on narrow screens). */}
      {/* Wraps instead of scrolling sideways: a scrolling row clips the dropdown menus and hides them behind each other. */}
      <div className="px-3 py-2 flex flex-wrap items-center gap-2 relative z-20"
           style={{ borderBottom: '1px dotted var(--border2)' }}>
        {toolbar}
        <div className="flex items-center gap-2 px-3 h-8 rounded-lg border flex-1 min-w-[200px]"
             style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }}
                 placeholder="Search"
                 className="w-full py-1 bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]"
                 style={{ color: 'var(--text)' }} />
        </div>

        {filters.length > 0 && (
          <span className="shrink-0"><Button className="whitespace-nowrap h-8" onClick={() => setShowAdv(!showAdv)}>
            <SlidersHorizontal className="w-4 h-4" /> Detailed search
          </Button></span>
        )}

        {/* Four options do not need type-ahead, but a control that looks and
            behaves like every other dropdown matters more than saving a few
            lines here. */}
        <div className="shrink-0" style={{ width: 132 }}>
          <SearchSelect value={size} clearable={false}
                        onChange={(v) => { setSize(Number(v ?? size)); setPage(1) }}
                        options={[10, 25, 50, 100].map((n) => ({ value: n, label: `${n} per page` }))} />
        </div>
      </div>

      {showAdv && filters.length > 0 && (
        <div className="p-4 grid gap-2" style={{
          borderBottom: '1px solid var(--border)', background: 'var(--bg2)',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
        }}>
          {filters.map((f) => (
            <Input key={f.key} placeholder={f.label}
                   type={f.type === 'min' ? 'number' : 'text'}
                   value={adv[f.key] ?? ''}
                   onChange={(e) => { setAdv({ ...adv, [f.key]: e.target.value }); setPage(1) }} />
          ))}
          <Button onClick={() => { setAdv({}); setQ('') }}>Clear all</Button>
        </div>
      )}

      {/* Capped and scrollable, with the header pinned — twenty-five rows is
          taller than most screens, and losing the column names halfway down a
          table of numbers makes them meaningless. */}
      <div className="overflow-auto" style={{ maxHeight: '62vh' }}>
        <table className="w-full">
          <thead className="sticky top-0 z-10">
            <tr style={{ background: 'var(--bg2)' }}>
              {columns.map((c) => (
                <th key={c.key}
                    onClick={() => c.sortable !== false && toggleSort(c.key)}
                    className={`px-4 py-3 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest whitespace-nowrap select-none ${c.align === 'right' ? 'text-right' : 'text-left'} ${c.sortable !== false ? 'cursor-pointer' : ''}`}
                    style={{ color: 'var(--text3)', background: 'var(--bg2)',
                             boxShadow: 'inset 0 -1px 0 var(--border)' }}>
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    {sort.key === c.key && (sort.dir === 'asc'
                      ? <ChevronUp className="w-3.5 h-3.5" />
                      : <ChevronDown className="w-3.5 h-3.5" />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.id ?? i}
                  onClick={() => onRowClick?.(r)}
                  className={onRowClick ? 'cursor-pointer' : ''}
                  style={{ borderTop: '1px solid var(--border)' }}>
                {columns.map((c) => (
                  <td key={c.key}
                      className={`px-4 py-3 text-[length:calc(12.5px*var(--fz))] ${c.align === 'right' ? 'text-right font-mono' : ''}`}
                      style={{ color: c.dim ? 'var(--text2)' : 'var(--text)' }}>
                    {c.render ? c.render(r) : String(r[c.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={columns.length} className="px-4 py-12 text-center">
                {/* Two different situations, two different things to do: a
                    filter can be cleared, an empty dataset cannot. */}
                {rows.length > 0 ? (
                  <span className="flex flex-col items-center gap-2">
                    <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                      Nothing matches those filters
                    </span>
                    <button onClick={() => { setQ(''); setAdv({}); setPage(1) }}
                            className="px-3 py-1.5 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                            style={{ background: 'var(--card2)', borderColor: 'var(--border)',
                                     color: 'var(--text)' }}>
                      Clear filters
                    </button>
                  </span>
                ) : (
                  <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{empty}</span>
                )}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-3"
           style={{ borderTop: '1px solid var(--border)' }}>
        <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
          {sorted.length === 0 ? 'No rows' :
            `${(safePage - 1) * size + 1}–${Math.min(safePage * size, sorted.length)} of ${sorted.length}`}
          {filtered.length !== rows.length && ` (filtered from ${rows.length})`}
        </p>

        <div className="flex items-center gap-1.5">
          <Button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="font-mono text-[length:calc(12.5px*var(--fz))] px-2" style={{ color: 'var(--text2)' }}>
            {safePage} / {pages}
          </span>
          <Button onClick={() => setPage(safePage + 1)} disabled={safePage >= pages}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
