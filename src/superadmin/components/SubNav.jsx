import { NavLink } from 'react-router-dom'

/**
 * The second level of navigation, inside a section.
 *
 * A route rather than local state, so a sub-page can be linked to, opened in a
 * tab and reached by the back button — which local state cannot do.
 */
export default function SubNav({ items }) {
  return (
    <div className="flex overflow-x-auto" style={{ borderBottom: '1px solid var(--border)' }}>
      {items.map(({ to, end, label }) => (
        <NavLink key={to} to={to} end={end}
                 className="px-4 py-2.5 text-[length:calc(12.5px*var(--fz))] font-medium whitespace-nowrap"
                 style={({ isActive }) => isActive
                   ? { color: 'var(--primary)', borderBottom: '2px solid var(--primary)' }
                   : { color: 'var(--text3)' }}>
          {label}
        </NavLink>
      ))}
    </div>
  )
}
