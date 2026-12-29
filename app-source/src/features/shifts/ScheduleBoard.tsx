import { useState } from 'react'
import { ChevronDown, ChevronUp, CalendarDays, Layers3 } from 'lucide-react'
import ScheduleTimeline from './ScheduleTimeline'
import type { WorkShift } from './useShifts'
export default function ScheduleBoard({ date, shifts, error, onSelectSlot, onSelectShift }: {
  date: string; shifts: readonly WorkShift[]; error?: string | null
  onSelectSlot?: (date: string, start: string, end: string) => void
  onSelectShift?: (shift: WorkShift) => void
}) {
  const [expanded, setExpanded] = useState(false)
  return <section aria-label="Lịch của bạn" className="vm-schedule-board space-y-3 rounded-[1.7rem] border p-3 sm:p-4">
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-2 py-1 text-left transition hover:bg-white/45">
      <span><span className="block font-semibold">Lịch của bạn</span><span className="mt-0.5 block text-xs text-ink-soft">Ca làm và lịch cá nhân trong ngày đã chọn</span></span>
      <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-2 text-xs font-medium text-sage-dark">{expanded ? 'Thu gọn' : 'Mở rộng'} {expanded ? <ChevronUp className="h-4 w-4"/> : <ChevronDown className="h-4 w-4"/>}</span>
    </button>
    {expanded && <ScheduleTimeline date={date} shifts={shifts} onSelect={onSelectShift}/>}
  </section>
}
