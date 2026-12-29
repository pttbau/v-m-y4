import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Cat, Clock3, Sparkles } from 'lucide-react'
import { freeSlots, slotTime, weekDates } from '@/features/shifts/freeSlots'
import { kindLabels, scheduleKind, scheduleStyle } from '@/features/shifts/shiftKind'
import type { WorkShift } from '@/features/shifts/useShifts'
import { formatClockTime, weekdayLabel } from '@/lib/format'
import { formatMinutes } from '@/features/shifts/shiftPay'
import ScheduleBoard from '@/features/shifts/ScheduleBoard'

type Filter = 'all' | 'shifts' | 'free'
type View = 'week' | 'month'

export default function DashboardCalendar({ month, today, shifts, onAddShift }: {
  month: string
  today: string
  shifts: readonly WorkShift[]
  onAddShift: (date: string, start?: string, end?: string) => void
}) {
  const [selected, setSelected] = useState(today)
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<View>('week')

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

  // Availability is a read-only view-model calculated from shifts. It has no write path
  // and can never replace or mutate the source shift records.
  const availability = useMemo(() => {
    const map = new Map<string, ReturnType<typeof freeSlots>>()
    for (const day of days) if (day) {
      try { map.set(day, freeSlots(day, shifts)) } catch { map.set(day, []) }
    }
    return map
  }, [days, shifts])

  const selectedShifts = shiftsByDate.get(selected) ?? []
  const selectedFree = availability.get(selected) ?? (() => {
    try { return freeSlots(selected, shifts) } catch { return [] }
  })()
  const totalFree = selectedFree.reduce((sum, slot) => sum + slot.end - slot.start, 0)

  return (
    <section aria-label="Lịch làm và lịch rảnh" className="cat-calendar rounded-3xl border border-ink/10 bg-white/85 p-3 shadow-soft backdrop-blur sm:p-5">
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
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-ink/5 bg-cream/80 p-1" aria-label="Lọc lịch">
          {([
            ['all', 'Tất cả'], ['shifts', 'Ca làm'], ['free', 'Rảnh'],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${filter === value ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        <span className="text-xs text-ink-soft">Chọn một ngày để xem chi tiết</span>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-soft sm:gap-2">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(day => <span key={day} className="py-1">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.map((day, index) => {
          if (!day) return <span key={`empty-${index}`} />
          const dayShifts = shiftsByDate.get(day) ?? []
          const free = availability.get(day) ?? []
          const isSelected = selected === day
          const hasMarkers = (filter !== 'free' && dayShifts.length > 0) || (filter !== 'shifts' && free.length > 0)
          return (
            <button key={day} type="button" onClick={() => setSelected(day)} aria-pressed={isSelected} aria-label={`${weekdayLabel(day)} ${day}, ${dayShifts.length} ca, ${free.length} khoảng rảnh`} className={`min-h-[58px] rounded-xl border p-1.5 text-center transition sm:min-h-[68px] sm:p-2 ${isSelected ? 'border-sage-dark bg-sage/20 ring-1 ring-sage/30' : 'border-ink/5 bg-white/70 hover:bg-lavender/20'} ${day === today ? 'font-semibold' : ''}`}>
              <span className="block text-sm tabular-nums">{Number(day.slice(-2))}</span>
              {hasMarkers && <span className="mt-1 flex min-h-2 items-center justify-center gap-1">
                {filter !== 'free' && dayShifts.slice(0, 3).map(s => <i key={s.id} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: scheduleStyle(s).borderLeft.split(' ').at(-1) }} />)}
                
              </span>}
            </button>
          )
        })}
      </div>

      <div className="mt-4 rounded-2xl border border-ink/5 bg-cream/60 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">{weekdayLabel(selected)}, {selected.slice(8, 10)}/{selected.slice(5, 7)}</p>
            <p className="mt-0.5 text-xs text-ink-soft">{filter === 'shifts' ? `${selectedShifts.length} ca làm` : filter === 'free' ? `${formatMinutes(totalFree)} có thể sắp xếp` : `${selectedShifts.length} ca làm · ${formatMinutes(totalFree)} có thể sắp xếp`}</p>
          </div>
          <button type="button" onClick={() => onAddShift(selected)} className="inline-flex items-center gap-1 rounded-xl bg-sage/30 px-3 py-2 text-xs font-semibold text-sage-dark hover:bg-sage/45">+ Ca làm</button>
        </div>

        {filter !== 'free' && (
          <div className="mt-3 space-y-2">
            {selectedShifts.length ? selectedShifts.map(shift => (
              <div key={shift.id} style={scheduleStyle(shift)} className="flex items-center gap-3 rounded-xl border border-ink/5 p-3">
                <Clock3 className="h-4 w-4 shrink-0 text-ink-soft" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{kindLabels[scheduleKind(shift)]}</p>
                  <p className="text-xs text-ink-soft">{formatClockTime(shift.start)} – {formatClockTime(shift.end)}{shift.place ? ` · ${shift.place}` : ''}</p>
                </div>
              </div>
            )) : <p className="rounded-xl bg-white/70 p-3 text-xs text-ink-soft">Chưa có ca làm trong ngày này.</p>}
          </div>
        )}

        {filter !== 'shifts' && (
          <div className="mt-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-sage-dark"><Sparkles className="h-3.5 w-3.5" /> Khoảng thời gian rảnh</div>
            {selectedFree.length ? <div className="flex flex-wrap gap-1.5">{selectedFree.map(slot => <span key={slot.start} className="rounded-full bg-sage/25 px-2.5 py-1.5 text-xs font-medium tabular-nums text-sage-dark">{slotTime(slot.start)}–{slotTime(slot.end)}</span>)}</div> : <p className="text-xs text-ink-soft">Không có khoảng rảnh được tính cho ngày này.</p>}
          </div>
        )}
      </div>
      <div className="mt-4"><ScheduleBoard date={selected} shifts={shifts} onSelectSlot={(date, start, end) => onAddShift(date, start, end)} /></div>
      <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ink-soft"><Cat className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lavender-dark" /> Lịch rảnh được tính riêng từ các ca làm đã lưu; chỉ dùng để hiển thị, không ghi đè hay thay đổi ca làm.</p>
    </section>
  )
}
