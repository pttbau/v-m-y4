import { Link } from '@tanstack/react-router'
import { Clock3 } from 'lucide-react'
import { formatClockTime } from '@/lib/format'
import { kindLabels, scheduleKind, scheduleStyle } from './shiftKind'
import type { WorkShift } from './useShifts'

const HOUR_HEIGHT = 56
const totalHeight = 24 * HOUR_HEIGHT
const minutes = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`

export default function ScheduleTimeline({ date, shifts, onSelect }: {
  date: string
  shifts: readonly WorkShift[]
  onSelect?: (shift: WorkShift) => void
}) {
  const items = shifts.filter(s => s.date === date && (scheduleKind(s) === 'work' || scheduleKind(s) === 'personal'))
    .slice().sort((a, b) => a.start.localeCompare(b.start))
  const lanes: number[] = []
  const placed = items.map(shift => {
    const start = minutes(shift.start)
    const end = minutes(shift.end)
    const duration = end > start ? end - start : 1440 - start + end
    const visibleDuration = Math.min(duration, 1440 - start)
    let lane = lanes.findIndex(laneEnd => laneEnd <= start)
    if (lane < 0) lane = lanes.length
    lanes[lane] = start + visibleDuration
    return { shift, start, duration, visibleDuration, lane }
  })
  const laneCount = Math.max(1, lanes.length)

  return (
    <section aria-label="Lưới lịch trong ngày" className="vm-timeline-shell overflow-hidden rounded-[1.5rem] border p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div><p className="text-sm font-semibold">Lịch trong ngày</p><p className="text-xs text-ink-soft">Công việc và lịch cá nhân · theo thời lượng thực tế</p></div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-xs text-ink-soft"><Clock3 className="h-3.5 w-3.5" /> 24 giờ</span>
      </div>
      <div className="vm-timeline-scroll overflow-x-auto">
        <div className="relative min-w-[300px]" style={{ height: totalHeight }}>
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: '3.25rem minmax(0, 1fr)' }}>
            <div className="relative">
              {Array.from({ length: 24 }, (_, hour) => <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-ink-soft" style={{ top: hour * HOUR_HEIGHT }}>{hourLabel(hour)}</span>)}
            </div>
            <div className="relative border-l border-ink/10">
              {Array.from({ length: 25 }, (_, hour) => <span key={hour} className="absolute inset-x-0 border-t border-dashed border-ink/[0.09]" style={{ top: hour * HOUR_HEIGHT }} />)}
              {placed.map(({ shift, start, duration, visibleDuration, lane }) => {
                const top = start / 60 * HOUR_HEIGHT
                const height = Math.max(38, visibleDuration / 60 * HOUR_HEIGHT)
                const left = `calc(${lane * 100 / laneCount}% + 4px)`
                const width = `calc(${100 / laneCount}% - 8px)`
                const inner = <div className="h-full overflow-hidden rounded-xl border border-white/75 px-2.5 py-2 text-xs text-ink shadow-[0_7px_20px_-15px_rgba(50,45,50,.5)] backdrop-blur-sm" style={scheduleStyle(shift)}>
                  <p className="truncate font-semibold">{kindLabels[scheduleKind(shift)]}{shift.place ? ` · ${shift.place}` : ''}</p>
                  <p className="mt-0.5 tabular-nums">{formatClockTime(shift.start)}–{formatClockTime(shift.end)}{duration > visibleDuration ? ' · qua ngày' : ''}</p>
                </div>
                return onSelect ? <button key={shift.id} type="button" onClick={() => onSelect(shift)} aria-label={`Mở ${kindLabels[scheduleKind(shift)]} ${shift.start}–${shift.end}`} className="absolute z-10 text-left transition hover:brightness-[.98]" style={{ top, height, left, width }}>{inner}</button>
                  : <Link key={shift.id} to="/lich-lam" search={{ shift: shift.id }} className="absolute z-10 text-left transition hover:brightness-[.98]" style={{ top, height, left, width }}>{inner}</Link>
              })}
            </div>
          </div>
          {placed.length === 0 && <p className="absolute left-16 top-5 text-xs text-ink-soft">Chưa có công việc hoặc lịch cá nhân trong ngày này.</p>}
        </div>
      </div>
    </section>
  )
}
