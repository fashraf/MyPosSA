import { createContext, Fragment, useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ChevronRight, Inbox, Lock, RefreshCw, SearchX } from 'lucide-react'
import SearchSelect from './SearchSelect'

/*
  The console's building blocks.
 
  The visual language is `_ - |`: thin rules, aligned columns, almost no
  decoration. Anything that draws the eye should be a number or a status, not a
  border.
*/

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

/* Published by the layout, which is the only thing that knows the route. */
export const TrailContext = createContext([])
export const useTrail = () => useContext(TrailContext)

export function ChartCard({ title, subtitle, right, children, className = '' }) {
  return (
    <section className={`rounded-2xl border overflow-hidden ${className}`} style={{ ...CARD, boxShadow: "var(--shadow)" }}>
      <header className="px-5 py-3.5 flex items-start justify-between gap-4"
              style={{ borderBottom: '1px dotted var(--border2)' }}>
        <div>
          <h3 className="ayn-heading"
              style={{ color: 'var(--text)' }}>{title}</h3>
          {subtitle && (
            <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>{subtitle}</p>
          )}
        </div>
        {right}
      </header>
      {children}
    </section>
  )
}

/**
 * The page header, as a 4/8 split.
 *
 * Title and filters on the left, the page's own summary on the right — so the
 * figures sit beside the controls that change them rather than below a band of
 * empty space. Below 1024px it stacks, because two narrow columns are worse
 * than one readable one.
 */
/**
 * The standard header.
 *
 * Title and description left; breadcrumbs and filters right, on the same line.
 * The strip of figures sits directly under it. Nothing is stacked that can sit
 * beside something else, because the top of the page is where the vertical
 * space is worth most.
 */
/* Detail pages and where "back" goes (a page can also pass its own `back`). */
const BACK_ROUTES = [[/^\/superadmin\/clients\/.+/, '/superadmin/clients', 'Clients']]

export function PageHeader({ title, description, actions, filters, strip, icon: Icon, trail, back }) {
  const fromRoute = useTrail()
  const crumbs = trail ?? fromRoute
  const { pathname } = useLocation()
  const go = useNavigate()
  const auto = BACK_ROUTES.find(([re]) => re.test(pathname))
  const backTo = back ?? (auto ? { to: auto[1], label: auto[2] } : null)
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {/* Back, icon and title on one line. */}
        <div className="min-w-0 flex items-center gap-3">
          {backTo && (
            <button onClick={() => (backTo.onClick ? backTo.onClick() : go(backTo.to))} title={`Back to ${backTo.label}`}
                    className="ayn-back shrink-0" data-testid="ayn-back">
              <ArrowLeft className="w-4 h-4" /><span className="hidden sm:inline">{backTo.label}</span>
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-base font-bold flex items-center gap-2 min-w-0" style={{ color: 'var(--text)' }}>
              {Icon && <Icon className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />}
              <span className="min-w-0 truncate">{title}</span>
            </h1>
            {description && (
              <div className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{description}</div>
            )}
          </div>
        </div>

        {/* Breadcrumbs and actions share one row. */}
        <div className="ms-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2 min-w-0">
          {crumbs?.length > 0 && <Breadcrumbs trail={crumbs} />}
          {(filters || actions) && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {filters}{actions}
            </div>
          )}
        </div>
      </div>

      {/* The figures, directly under the heading rather than after a gap. */}
      {strip && <div className="mt-3">{strip}</div>}
    </div>
  )
}

/**
 * When this was read, and a button to read it again.
 *
 * Figures on this console are collected, not live. A page that does not say
 * when it last looked is a page quietly claiming to be current.
 */
export function Freshness({ at, onRefresh, busy }) {
  const [, tick] = useState(0)

  /* Re-rendered every half minute so "2 min ago" does not sit at "just now"
     for an hour. */
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  const ago = at ? Math.round((Date.now() - at) / 60000) : null

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}
            title={at ? new Date(at).toLocaleString() : undefined}>
        {ago == null ? '' : ago < 1 ? 'Read just now' : `Read ${ago} min ago`}
      </span>
      {onRefresh && (
        <button onClick={onRefresh} disabled={busy} title="Read the figures again"
                className="w-8 h-8 rounded-lg border grid place-items-center disabled:opacity-50"
                style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        </button>
      )}
    </span>
  )
}

export function Breadcrumbs({ trail }) {
  return (
    <nav className="flex items-center gap-1.5 flex-wrap" aria-label="Breadcrumb">
      {trail.map((c, i) => (
        <Fragment key={c.label}>
          {i > 0 && <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text3)' }} />}
          {c.to && i < trail.length - 1 ? (
            <Link to={c.to} className="text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text3)' }}>
              {c.label}
            </Link>
          ) : (
            <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{c.label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}

/**
 * A platform figure, its comparison, and where it leads.
 *
 * `invert` is for measures where a rise is bad — suspended clients, open
 * issues. Colouring every increase green would congratulate you on a growing
 * problem.
 */
/**
 * A compact figure, for the header's right column.
 *
 * Label above, value below, change beside it — no padding to spare, because
 * twelve of these have to fit next to the heading without pushing the page
 * down.
 */
export function MiniKpi({ label, value, previous, format = (v) => v, invert = false, to, tone, hint }) {
  const change = previous == null || !previous
    ? null : ((Number(value) - Number(previous)) / Number(previous)) * 100

  const flat = change != null && Math.abs(change) < 0.5
  const good = change == null ? null : invert ? change < 0 : change > 0

  const body = (
    <>
      <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }} title={label}>{label}</p>
      <div className="flex items-baseline gap-1.5">
        <p className="font-mono font-bold text-[length:calc(15px*var(--fz))] truncate" style={{ color: tone ?? 'var(--text)' }}>
          {format(value)}
        </p>
        {change != null && (
          <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0"
                style={{ color: flat ? 'var(--text3)' : good ? 'var(--success)' : 'var(--danger)' }}>
            {flat ? '±0' : `${change > 0 ? '+' : ''}${change.toFixed(0)}%`}
          </span>
        )}
      </div>
      {hint && <p className="text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{hint}</p>}
    </>
  )

  const style = { ...CARD, borderInlineStart: `2px solid ${tone ?? 'var(--primary)'}` }

  return to
    ? <Link to={to} title={hint ?? label}
            className="rounded-lg border px-2.5 py-2 block transition-colors hover:brightness-[.98]"
            style={style}>{body}</Link>
    : <div className="rounded-lg border px-2.5 py-2" style={style} title={hint ?? label}>{body}</div>
}

export function KpiCard({
  label, value, previous, format = (v) => v, invert = false, to, hint, tone,
}) {
  const change = previous == null || !previous
    ? null
    : ((Number(value) - Number(previous)) / Number(previous)) * 100

  const flat = change != null && Math.abs(change) < 0.5
  const good = change == null ? null : invert ? change < 0 : change > 0

  /* Solvix-style card: eyebrow label, large figure, change in a footer strip. */
  const body = (
    <>
      <div className="px-4 pt-3.5 pb-3">
        <p className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text3)' }}>{label}</p>
        <p className="text-2xl font-semibold tracking-tight mt-2 tabular-nums" style={{ color: tone ?? 'var(--text)' }}>{format(value)}</p>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-t min-h-[33px]"
           style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
        <span className="text-[length:calc(12px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{hint}</span>
        {change != null && (
          <span className="text-[length:calc(12px*var(--fz))] font-semibold tabular-nums shrink-0"
                style={{ color: flat ? 'var(--text3)' : good ? 'var(--success)' : 'var(--danger)' }}>
            {flat ? '±0%' : `${change > 0 ? '↑ +' : '↓ '}${change.toFixed(1)}%`}
          </span>
        )}
      </div>
    </>
  )

  const style = { ...CARD }

  return to
    ? <Link to={to} className="rounded-2xl border block overflow-hidden transition-shadow hover:shadow-md" style={style}>{body}</Link>
    : <div className="rounded-2xl border overflow-hidden" style={style}>{body}</div>
}

const STATUS = {
  operational: ['var(--success)', 'Operational'],
  degraded:    ['var(--warning)', 'Degraded'],
  down:        ['var(--danger)',  'Down'],
  active:      ['var(--success)', 'Active'],
  trial:       ['var(--cyan)',    'Trial'],
  suspended:   ['var(--danger)',  'Suspended'],
  healthy:     ['var(--success)', 'Healthy'],
  attention:   ['var(--warning)', 'Needs attention'],
  critical:    ['var(--danger)',  'Critical'],
  inactive:    ['var(--text3)',   'Inactive'],
  high:        ['var(--danger)',  'High'],
  medium:      ['var(--warning)', 'Medium'],
  low:         ['var(--text3)',   'Low'],
}

/** A dot and a word. The dot alone would carry meaning by colour only. */
export function StatusBadge({ status, label }) {
  const [colour, fallback] = STATUS[status] ?? ['var(--text3)', status]

  return (
    <span className="inline-flex items-center gap-1.5 text-[length:calc(12.5px*var(--fz))] whitespace-nowrap"
          style={{ color: 'var(--text2)' }}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: colour }} />
      {label ?? fallback}
    </span>
  )
}

export function FilterBar({ children }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto">{children}</div>
  )
}

/**
 * A labelled dropdown, searchable underneath.
 *
 * Kept as `Select` so every existing call site gains type-ahead without being
 * rewritten — and so nothing in the app is a plain <select> that behaves
 * differently from the rest.
 */
export function Select({ value, onChange, options, label, icon, width = 150, clearable = false }) {
  return (
    <div className="flex items-center gap-2">
      {label && (
        <span className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{label}</span>
      )}
      <div style={{ width }}>
        <SearchSelect value={value} onChange={(v) => onChange(v ?? options[0]?.value)}
                      options={options} icon={icon} clearable={clearable}
                      placeholder={options[0]?.label ?? 'Select'} />
      </div>
    </div>
  )
}

/*──────────────────────────────────── the three states every panel needs ──*/

export function LoadingState({ label = 'Loading' }) {
  return (
    <div className="py-12 flex flex-col items-center gap-2">
      <RefreshCw className="w-4 h-4 animate-spin" style={{ color: 'var(--text3)' }} />
      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{label}…</p>
    </div>
  )
}

export function EmptyState({ title = 'Nothing to show', body, icon: Icon = Inbox }) {
  return (
    <div className="py-12 flex flex-col items-center gap-2 text-center px-6">
      <Icon className="w-5 h-5" style={{ color: 'var(--text3)' }} />
      <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>{title}</p>
      {body && <p className="text-[length:calc(12.5px*var(--fz))] max-w-sm" style={{ color: 'var(--text3)' }}>{body}</p>}
    </div>
  )
}

/**
 * A failure, with a way out of it.
 *
 * An error message with no retry leaves reloading the page as the only option,
 * which is the thing the console is supposed to avoid.
 */
export function ErrorState({ error, onRetry }) {
  return (
    <div className="py-12 flex flex-col items-center gap-3 text-center px-6">
      <AlertTriangle className="w-5 h-5" style={{ color: 'var(--danger)' }} />
      <div>
        <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text)' }}>
          That did not load.
        </p>
        <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5 max-w-md" style={{ color: 'var(--text3)' }}>
          {String(error?.message ?? error)}
        </p>
      </div>
      {onRetry && (
        <button onClick={onRetry}
                className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
          <RefreshCw className="w-3.5 h-3.5" /> Try again
        </button>
      )}
    </div>
  )
}

/** Whichever of the three applies, or the content. One place decides. */
export function Async({
  loading, error, empty, noResults, denied, permission, onRetry, onClear,
  skeleton, children, emptyProps,
}) {
  /* Order matters: a permission failure is not a loading state, and no-results
     is not the same as empty. Each is answered by a different next action. */
  if (denied) return <NoPermission permission={permission} />
  if (loading) return skeleton ?? <LoadingState />
  if (error) return <ErrorState error={error} onRetry={onRetry} />
  if (noResults) return <NoResults onClear={onClear} />
  if (empty) return <EmptyState {...emptyProps} />
  return children
}

/*───────────────────────────────────────────────── the remaining states ──*/

/**
 * A skeleton shaped like what is coming.
 *
 * A spinner says "wait"; a skeleton says "a table of six rows is arriving",
 * so the layout does not jump when it does.
 */
export function Skeleton({ rows = 5, columns = 0, height = 14 }) {
  const bar = (w) => (
    <span className="block rounded animate-pulse"
          style={{ background: 'var(--bg3)', height, width: w }} />
  )

  if (columns > 0) {
    return (
      <div className="p-4 space-y-3" aria-hidden>
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex gap-4">
            {Array.from({ length: columns }).map((_, c) => (
              <div key={c} className="flex-1">{bar(c === 0 ? '70%' : '45%')}</div>
            ))}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="p-4 space-y-3" aria-hidden>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r}>{bar(`${90 - r * 8}%`)}</div>
      ))}
    </div>
  )
}

export function KpiSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(190px, 1fr))` }}
         aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border p-4" style={{ ...CARD, borderLeft: '2px solid var(--border)' }}>
          <span className="block rounded animate-pulse" style={{ background: 'var(--bg3)', height: 10, width: '55%' }} />
          <span className="block rounded animate-pulse mt-3" style={{ background: 'var(--bg3)', height: 22, width: '40%' }} />
          <span className="block rounded animate-pulse mt-3" style={{ background: 'var(--bg3)', height: 10, width: '30%' }} />
        </div>
      ))}
    </div>
  )
}

/**
 * Not allowed, as distinct from not found.
 *
 * "No results" invites you to search again; this one tells you the door is
 * shut, which is a different thing to do next.
 */
export function NoPermission({ permission }) {
  return (
    <div className="py-12 flex flex-col items-center gap-2 text-center px-6">
      <Lock className="w-5 h-5" style={{ color: 'var(--text3)' }} />
      <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>
        You do not have access to this section
      </p>
      <p className="text-[length:calc(12.5px*var(--fz))] max-w-sm" style={{ color: 'var(--text3)' }}>
        It needs the <span className="font-mono">{permission}</span> permission.
        Ask a platform owner to grant it.
      </p>
    </div>
  )
}

/**
 * A search or filter that matched nothing, which is not the same as having
 * nothing. One offers to clear the filters; the other cannot.
 */
export function NoResults({ onClear }) {
  return (
    <div className="py-12 flex flex-col items-center gap-3 text-center px-6">
      <SearchX className="w-5 h-5" style={{ color: 'var(--text3)' }} />
      <div>
        <p className="text-[length:calc(12.5px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>
          Nothing matches those filters
        </p>
        <p className="text-[length:calc(12.5px*var(--fz))] mt-0.5" style={{ color: 'var(--text3)' }}>
          There is data here — the filters are just excluding all of it.
        </p>
      </div>
      {onClear && (
        <button onClick={onClear}
                className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))]"
                style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
          Clear filters
        </button>
      )}
    </div>
  )
}
