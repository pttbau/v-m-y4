import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CalendarPlus, Clock3, Sparkles } from 'lucide-react'
import { weekDates } from '@/features/shifts/freeSlots'
import { scheduleStyle } from '@/features/shifts/shiftKind'
import type { WorkShift } from '@/features/shifts/useShifts'
import { weekdayLabel } from '@/lib/format'
import ScheduleBoard from '@/features/shifts/ScheduleBoard'
import FreeSlotsPanel from '@/features/shifts/FreeSlotsPanel'

type View = 'week' | 'month'

export default function DashboardCalendar({ month, today, shifts, onAddShift, onAddPersonal }: {
  month: string
  today: string
  shifts: readonly WorkShift[]
  onAddShift: (date: string, start?: string, end?: string) => void
  onAddPersonal: (date: string, start?: string, end?: string) => void
}) {
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState<View>('week')
  const [showFreeTime, setShowFreeTime] = useState(false)

  useEffect(() => {
    if (!selected.startsWith(month)) setSelected(today.startsWith(month) ? today : `${month}-01`)
  }, [month, today, selected])

  const days = useMemo(() => {
    if (view === 'week') return weekDates(selected)
    const [year, monthNumber] = month.split('-').map(Number) as [number, number]
    const offset = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7
    const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
    return [...Array.from({ length: offset }, () => ''), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  }, [month, selected, view])

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, WorkShift[]>()
    for (const shift of shifts) map.set(shift.date, [...(map.get(shift.date) ?? []), shift])
    for (const list of map.values()) list.sort((a, b) => a.start.localeCompare(b.start))
    return map
  }, [shifts])

  return (
    <section aria-label="Lịch làm và lịch cá nhân" className="cat-calendar rounded-3xl border border-ink/10 bg-white/85 p-3 shadow-soft backdrop-blur sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lavender/50 text-lavender-dark"><CalendarDays className="h-5 w-5" /></span>
          <div>
            <h2 className="text-lg font-semibold">Lịch của bạn</h2>
            <p className="text-xs text-ink-soft">Ca làm và những khoảng có thể nghỉ</p>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-cream p-1" aria-label="Kiểu hiển thị lịch">
          <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${view === 'week' ? 'bg-white text-sage-dark shadow-sm' : 'text-ink-soft'}`}>Tuần</button>
          <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${view === 'month' ? 'bg-white text-sage-dark shadow-sm' : 'text-ink-soft'}`}>Tháng</button>
        </div>
        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={() => onAddShift(selected)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sage/30 px-2.5 py-2 text-[11px] font-semibold text-sage-dark transition hover:bg-sage/45 sm:px-3.5 sm:text-xs"><CalendarPlus className="h-3.5 w-3.5"/>+ Ca làm</button>
          <button type="button" aria-expanded={showFreeTime} aria-controls="dashboard-free-time-panel" onClick={() => setShowFreeTime(value => !value)} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-blush-dark/15 px-2.5 py-2 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs ${showFreeTime?'bg-blush/60 text-blush-dark':'bg-blush/35 text-blush-dark hover:bg-blush/55'}`}><Sparkles className="h-3.5 w-3.5"/><span className="hidden sm:inline">Khoảng thời gian rảnh</span><span className="sm:hidden">Khoảng rảnh</span></button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-soft sm:gap-2">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(day => <span key={day} className="py-1">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.map((day, index) => {
          if (!day) return <span key={`empty-${index}`} />
          const dayShifts = shiftsByDate.get(day) ?? []
          const isSelected = selected === day
          const hasMarkers = dayShifts.length > 0
          return (
            <button key={day} type="button" onClick={() => setSelected(day)} aria-pressed={isSelected} aria-label={`${weekdayLabel(day)} ${day}, ${dayShifts.length} mục lịch`} className={`min-h-[58px] rounded-xl border p-1.5 text-center transition sm:min-h-[68px] sm:p-2 ${isSelected ? 'border-sage-dark/25 bg-sage/20 ring-1 ring-sage/20' : 'border-transparent bg-white/55 hover:bg-lavender/20'} ${day === today ? 'font-semibold' : ''}`}>
              <span className="block text-sm tabular-nums">{Number(day.slice(-2))}</span>
              {hasMarkers && <span className="mt-1 flex min-h-2 items-center justify-center gap-1">
                {dayShifts.slice(0, 3).map(s => <i key={s.id} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: scheduleStyle(s).borderLeft.split(' ').at(-1) }} />)}
              </span>}
            </button>
          )
        })}
      </div>

      {showFreeTime && <div id="dashboard-free-time-panel" className="mt-4 scroll-mt-4"><FreeSlotsPanel date={selected} shifts={shifts} slotActionLabel="Thêm lịch cá nhân" onSelectSlot={(date,start,end)=>onAddPersonal(date,start,end)}/></div>}
      <div className="mt-4"><ScheduleBoard date={selected} shifts={shifts} onAddShift={onAddShift} onAddPersonal={onAddPersonal}/></div>
    </section>
  )
}
