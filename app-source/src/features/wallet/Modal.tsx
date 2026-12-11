import { useEffect, type FormEvent, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { TINTS, type Tint } from '@/lib/tints'

interface ModalProps {
  title: string
  icon: LucideIcon
  tint: Tint
  onClose: () => void
  onSubmit: (e: FormEvent) => void
  children: ReactNode
  footer: ReactNode
}

/** Khung modal cùng kiểu với "Thêm ca làm". */
export default function Modal({ title, icon: Icon, tint, onClose, onSubmit, children, footer }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[data-slot="popover-content"][data-state="open"]') && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" onClick={onClose} className="absolute inset-0 bg-ink/30 backdrop-blur-sm" />
      <form
        onSubmit={onSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-ink/5 bg-cream p-6 shadow-soft"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${TINTS[tint].icon}`}>
              <Icon className="h-4 w-4" />
            </span>
            {title}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-ink-soft transition hover:bg-ink/5 hover:text-ink" aria-label="Đóng biểu mẫu">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 text-sm">{children}</div>
        <div className="mt-5 flex justify-end gap-2">{footer}</div>
      </form>
    </div>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return <p role="alert" className="mt-3 rounded-xl bg-blush/40 px-3 py-2 text-sm text-blush-dark">{message}</p>
}
