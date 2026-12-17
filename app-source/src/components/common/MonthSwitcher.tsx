import { ChevronLeft, ChevronRight } from 'lucide-react'

/** "2026-11" ± n tháng */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export const monthLabel = (month: string) => {
  const [y, m] = month.split('-')
  return `Tháng ${Number(m)}/${y}`
}

export default function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-2xl border border-ink/5 bg-white/80 p-1 shadow-soft">
      <button type="button" aria-label="Tháng trước" onClick={() => onChange(shiftMonth(month, -1))} className="rounded-xl p-2 text-ink-soft transition hover:bg-lavender/40 hover:text-ink">
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-28 px-2 text-center text-sm font-medium">{monthLabel(month)}</span>
      <button type="button" aria-label="Tháng sau" onClick={() => onChange(shiftMonth(month, 1))} className="rounded-xl p-2 text-ink-soft transition hover:bg-lavender/40 hover:text-ink">
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}
