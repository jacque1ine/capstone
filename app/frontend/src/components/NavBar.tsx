import { NavLink } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { ROUTES } from '../state/navigation'
import { log } from '../lib/log'

const TABS: { to: string; label: string; icon: IconName; id: string }[] = [
  { to: ROUTES.map, label: 'Map', icon: 'mapping', id: 'nav-map' },
  { to: ROUTES.drive, label: 'Drive', icon: 'drive', id: 'nav-drive' },
]

export function NavBar() {
  return (
    <nav
      className="flex shrink-0 gap-gap"
      aria-label="Screens"
    >
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            `flex h-critical min-w-nav-tab flex-col items-center justify-center gap-1.5 rounded-button text-label font-bold no-underline ${
              isActive
                ? 'bg-floor-selected-bg text-floor-selected-text'
                : 'bg-surface-muted text-text-secondary'
            }`
          }
          onClick={() => log('tap', { control: tab.id })}
        >
          <Icon name={tab.icon} size={30} />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
