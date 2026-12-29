import { Link } from '@tanstack/react-router'
import { Cloud } from 'lucide-react'
import { APP_NAME, NAV_ITEMS } from '@/app/navigation'

export default function Sidebar({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  return (
    <div className="vm-sidebar-content flex h-full flex-col gap-8 p-5">
      <div className="flex items-center gap-3 px-2">
        <span className="vm-brand-mark grid h-10 w-10 place-items-center rounded-2xl bg-sage/50 text-sage-dark">
          <Cloud className="h-5 w-5" />
        </span>
        <span className="text-lg font-semibold">{APP_NAME}</span>
      </div>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => (
          <Link
            key={path}
            to={path}
            activeOptions={{ exact: path === '/' }}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors"
            activeProps={{ className: 'bg-sage/30 text-sage-dark' }}
            inactiveProps={{ className: 'text-ink-soft hover:bg-lavender/40' }}
          >
            <Icon className="h-5 w-5" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
