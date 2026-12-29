import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { formatDayMonth, weekdayLabel } from '@/lib/format'
import { freeSlots } from './freeSlots'
import ScheduleTimeline from './ScheduleTimeline'
import type { WorkShift } from './useShifts'
export default function ScheduleBoard({ date, shifts, onSelectShift, onAddShift, onAddPersonal }: {
  date: string; shifts: readonly WorkShift[]
  onSelectShift?: (shift: WorkShift) => void
  onAddShift?: (date: string, start: string, end: string) => void
  onAddPersonal?: (date: string, start: string, end: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const dayShifts = useMemo(() => shifts.filter(shift => shift.date === date), [shifts, date])
  const freeMinutes = useMemo(() => freeSlots(date, shifts).reduce((sum, slot) => sum + slot.end - slot.start, 0), [date, shifts])
  const freeHours = freeMinutes % 60 === 0 ? `${freeMinutes / 60}h` : `${(freeMinutes / 60).toFixed(1)}h`
  const titleDate = `${weekdayLabel(date)}, ${date.slice(8,10)}/${date.slice(5,7)}/${date.slice(0,4)}`
  return <section aria-label="Lịch của bạn" className="vm-schedule-board space-y-3 rounded-[1.7rem] border p-3 sm:p-4">
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-2 py-1 text-left transition hover:bg-white/45">
      <span className="min-w-0"><span className="block font-semibold">Lịch của bạn</span><span className="mt-0.5 block text-xs text-ink-soft">Ca làm và những khoảng có thể nghỉ</span><span className="mt-1 block text-[11px] text-ink-soft">{dayShifts.length} mục lịch · {freeHours} rảnh</span></span>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/70 px-3 py-2 text-xs font-medium text-sage-dark">{expanded ? 'Thu gọn' : 'Mở rộng'} {expanded ? <ChevronUp className="h-4 w-4"/> : <ChevronDown className="h-4 w-4"/>}</span>
    </button>
    {expanded && <ScheduleTimeline date={date} titleDate={titleDate} shifts={shifts} onSelect={onSelectShift} onAddShift={onAddShift} onAddPersonal={onAddPersonal}/>}
  </section>
}
