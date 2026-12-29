import { useState, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import Sidebar from './Sidebar'
import { APP_NAME } from '@/app/navigation'
import StorageWarning from '@/components/common/StorageWarning'

export default function AppLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="vm-app-shell min-h-screen">
      {/* Desktop sidebar */}
      <aside className="vm-glass-nav fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-ink/5 md:block">
        <Sidebar />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="vm-mobile-bar sticky top-0 z-20 flex items-center justify-between border-b border-ink/5 px-4 py-3 backdrop-blur md:hidden">
        <span className="font-semibold">{APP_NAME}</span>
        <button aria-label="Mở menu" onClick={() => setOpen(true)} className="rounded-xl p-2 hover:bg-lavender/40">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-30 md:hidden">
          <div className="absolute inset-0 bg-ink/20" onClick={() => setOpen(false)} />
          <aside className="vm-mobile-drawer absolute inset-y-0 left-0 w-64 shadow-soft">
            <button aria-label="Đóng menu" onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-xl p-2 hover:bg-lavender/40">
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="md:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
          <StorageWarning />
          {children}
        </div>
      </main>
    </div>
  )
}
