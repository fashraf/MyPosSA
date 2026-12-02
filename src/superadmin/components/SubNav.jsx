import { NavLink } from 'react-router-dom'

/**
 * The second level of navigation, inside a section.
 *
 * A route rather than local state, so a sub-page can be linked to, opened in a
 * tab and reached by the back button — which local state cannot do.
 */
export default function SubNav({ items }) {
  return (
    <div className="ayn-tabs bare">
      <div role="tablist" className="ayn-tabs-tray">
        {items.map(({ to, end, label }) => (
          <NavLink key={to} to={to} end={end} role="tab" className={({ isActive }) => `ayn-tab${isActive ? ' active' : ''}`}>
            {label}
          </NavLink>
        ))}
      </div>
    </div>
  )
}
