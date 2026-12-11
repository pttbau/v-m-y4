import type { LucideIcon } from 'lucide-react'
import { TINTS, type Tint } from '@/lib/tints'

interface StatCardProps { label: string; value: string; hint?: string; icon: LucideIcon; tint: Tint }

export default function StatCard({ label, value, hint, icon: Icon, tint }: StatCardProps) {
  return (
    <div className={`rounded-3xl p-5 ${TINTS[tint].soft}`}>
      <div className={`mb-4 grid h-10 w-10 place-items-center rounded-2xl ${TINTS[tint].icon}`}>
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  )
}
