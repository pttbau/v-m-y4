import { useState } from 'react'
import { CalendarDays, Clock3, Layers3 } from 'lucide-react'
import FreeSlotsPanel from './FreeSlotsPanel'
import ScheduleTimeline from './ScheduleTimeline'
import type { ScheduledTime } from './freeSlots'
import type { WorkShift } from './useShifts'

type View = 'all' | 'work' | 'free'
export default function ScheduleBoard({ date, shifts, error, onSelectSlot, onSelectShift }: {
  date: string
  shifts: readonly WorkShift[]
  error?: string | null
  onSelectSlot?: (date: string, start: string, end: string) => void
  onSelectShift?: (shift: WorkShift) => void
}) {
  const [view, setView] = useState<View>('all')
  const tabs: { id: View; label: string; Icon: typeof Layers3 }[] = [
    { id: 'all', label: 'Tất cả', Icon: Layers3 },
    { id: 'work', label: 'Ca làm', Icon: CalendarDays },
    { id: 'free', label: 'Rảnh', Icon: Clock3 },
  ]
  const times: ScheduledTime[] = shifts
  return (
    <section aria-label="Lịch của bạn" className="vm-schedule-board space-y-3 rounded-[1.7rem] border p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-semibold">Lịch của bạn</p><p className="text-xs text-ink-soft">Hai lớp riêng biệt · lịch bận và thời gian rảnh</p></div>
        <div role="tablist" aria-label="Chế độ lịch" className="vm-glass-pill flex rounded-full p-1">
          {tabs.map(({ id, label, Icon }) => <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition ${view === id ? 'vm-active-sticker' : 'text-ink-soft hover:bg-white/60'}`}>
            <Icon className="h-3.5 w-3.5" />{label}
          </button>)}
        </div>
      </div>
      {(view === 'all' || view === 'free') && <FreeSlotsPanel date={date} shifts={times} error={error} onSelectSlot={onSelectSlot} />}
      {(view === 'all' || view === 'work') && <ScheduleTimeline date={date} shifts={shifts} onSelect={onSelectShift} />}
    </section>
  )
}
