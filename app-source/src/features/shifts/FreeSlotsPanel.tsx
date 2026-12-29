import { useMemo, useState } from 'react'
import { Clock3, Sparkles } from 'lucide-react'
import { freeSlots, slotTime, weekDates, type ScheduledTime } from './freeSlots'
import { formatMinutes } from './shiftPay'

type Slot = ReturnType<typeof freeSlots>[number]
interface FreeSlotsPanelProps {
  date: string
  shifts: readonly ScheduledTime[]
  draft?: ScheduledTime | undefined
  excludeId?: string | undefined
  error?: string | null | undefined
  onSelectSlot?: (date: string, start: string, end: string) => void
}
const minutesLabel = (minutes: number) => {
  const hours = minutes / 60
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`
}
const dayLabel = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`)
  return new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'UTC' }).format(day)
}
const dateLabel = (date: string) => date.split('-').reverse().slice(0, 2).join('/')

export default function FreeSlotsPanel({ date, shifts, draft, excludeId, error, onSelectSlot }: FreeSlotsPanelProps) {
  const [mode, setMode] = useState<'day' | 'week'>('day')
  const [selectedDay, setSelectedDay] = useState(date)
  const days = useMemo(() => {
    try {
      return (mode === 'day' ? [date] : weekDates(date)).map(day => ({
        date: day,
        slots: freeSlots(day, shifts, draft, excludeId),
      }))
    } catch {
      return []
    }
  }, [date, shifts, draft, excludeId, mode])
  const issue = error || (days.length === 0 ? 'Dữ liệu lịch chưa hợp lệ; chưa thể tính thời gian rảnh.' : null)
  const current = days.find(day => day.date === (mode === 'day' ? date : selectedDay)) ?? days[0]
  const total = current?.slots.reduce((sum, slot) => sum + slot.end - slot.start, 0) ?? 0
  const longest = current?.slots.reduce((max, slot) => Math.max(max, slot.end - slot.start), 0) ?? 0
  const busy = 1440 - total
  const pct = Math.round((total / 1440) * 100)

  return (
    <section aria-label="Lịch rảnh" className="vm-scrapbook-panel relative overflow-hidden rounded-[1.6rem] border p-4 sm:p-5">
      <div className="pointer-events-none absolute -right-5 -top-7 h-24 w-24 rounded-full bg-blush/35 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-8 -left-5 h-24 w-24 rounded-full bg-sage/30 blur-2xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-ink"><Sparkles className="h-4 w-4 text-blush-dark" /> Khoảng thời gian rảnh</p>
            <p className="mt-1 text-xs text-ink-soft">Tự tính từ lịch đã lưu · không thay đổi dữ liệu ca</p>
          </div>
          <div className="vm-glass-pill flex rounded-full p-1">
            {(['day', 'week'] as const).map(value => (
              <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${mode === value ? 'vm-active-sticker' : 'text-ink-soft hover:bg-white/60'}`}>
                {value === 'day' ? 'Ngày' : 'Tuần'}
              </button>
            ))}
          </div>
        </div>

        {issue ? <p role="status" className="mt-4 rounded-xl bg-blush/30 px-3 py-2 text-sm text-blush-dark">{issue}</p> : <>
          {mode === 'week' && (
            <div className="-mx-1 mt-4 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
              {days.map(day => {
                const hours = day.slots.reduce((sum, slot) => sum + slot.end - slot.start, 0)
                const active = day.date === (current?.date ?? selectedDay)
                return <button key={day.date} type="button" onClick={() => setSelectedDay(day.date)} aria-pressed={active}
                  className={`vm-glass-pill min-w-[5.2rem] shrink-0 snap-start rounded-2xl px-3 py-2 text-left transition ${active ? 'vm-active-sticker' : ''}`}>
                  <span className="block text-xs text-ink-soft">{dayLabel(day.date)}</span>
                  <span className="mt-0.5 block text-sm font-semibold tabular-nums">{minutesLabel(hours)}</span>
                  <span className="block text-[10px] text-ink-soft">{dateLabel(day.date)}</span>
                </button>
              })}
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="vm-summary-tile rounded-2xl p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-soft">Tổng giờ rảnh</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-sage-dark">{minutesLabel(total)}</p>
            </div>
            <div className="vm-summary-tile rounded-2xl p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-soft">Khoảng dài nhất</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-blush-dark">{minutesLabel(longest)}</p>
            </div>
            <div className="vm-summary-tile col-span-2 rounded-2xl p-3 sm:col-span-1">
              <div className="flex justify-between text-[11px] text-ink-soft"><span>Bận</span><span>Rảnh</span></div>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-white/80">
                <span className="bg-lavender-dark/65" style={{ width: `${Math.round((busy / 1440) * 100)}%` }} />
                <span className="bg-sage-dark" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-ink-soft">{pct}% thời gian trong ngày</p>
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">{mode === 'week' ? `Các khoảng rảnh · ${dayLabel(current?.date ?? date)} ${dateLabel(current?.date ?? date)}` : 'Chạm vào khoảng rảnh để thêm ca'}</p>
            {current?.slots.length ? <div className="flex flex-wrap gap-2">
              {current.slots.map((slot: Slot) => {
                const duration = slot.end - slot.start
                const start = slotTime(slot.start), end = slotTime(slot.end)
                return <button key={`${slot.start}-${slot.end}`} type="button"
                  disabled={!onSelectSlot}
                  onClick={() => onSelectSlot?.(current.date, start, end)}
                  className="vm-free-slot inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-left text-sm transition hover:-translate-y-0.5 disabled:cursor-default disabled:hover:translate-y-0">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/75 text-sage-dark"><Clock3 className="h-4 w-4" /></span>
                  <span><span className="block font-semibold tabular-nums">{start}–{end}</span><span className="block text-[11px] text-ink-soft">Rảnh · {minutesLabel(duration)}{onSelectSlot ? ' · + Ca làm' : ''}</span></span>
                </button>
              })
            </div> : <p className="rounded-xl bg-white/55 px-3 py-4 text-center text-sm text-ink-soft">Ngày này chưa có khoảng trống.</p>}
          </div>
          {draft && <p className="mt-3 text-[11px] text-ink-soft">Đang tính cả khung giờ bạn nhập, chưa lưu.</p>}
        </>}
      </div>
    </section>
  )
}
