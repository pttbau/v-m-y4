import { useState } from 'react'
import { Cloud, Heart, Sparkles } from 'lucide-react'
import { freeSlots, slotTime, weekDates, type ScheduledTime } from './freeSlots'
import { formatMinutes } from './shiftPay'

export default function FreeSlotsPanel({ date, shifts, draft, excludeId, error }: { date: string; shifts: readonly ScheduledTime[]; draft?: ScheduledTime | undefined; excludeId?: string | undefined; error?: string | null | undefined }) {
  const [mode, setMode] = useState<'day' | 'week'>('week')
  let days: { date: string; slots: ReturnType<typeof freeSlots> }[] = [], issue = error
  try { if (!issue) days = (mode === 'day' ? [date] : weekDates(date)).map(day => ({ date: day, slots: freeSlots(day, shifts, draft, excludeId) })) }
  catch (e) { issue = (e as Error).message }

  return <section aria-label="Lịch rảnh" className="free-time-panel relative overflow-hidden rounded-3xl border border-sage-dark/20 bg-white/80 p-4 shadow-sm sm:p-5">
    <div aria-hidden="true" className="pointer-events-none absolute right-4 top-3 flex items-center gap-2 text-lavender-dark/60"><Cloud className="h-6 w-6" /><Heart className="h-4 w-4" /><Sparkles className="h-4 w-4" /></div>
    <div className="flex flex-wrap items-center justify-between gap-3 pr-20">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage-dark">Your little pause</p><h3 className="mt-0.5 flex items-center gap-2 text-lg font-semibold">Lịch rảnh <span aria-hidden="true">☁️</span></h3></div>
      <div className="flex rounded-xl bg-cream p-1">{(['day', 'week'] as const).map(value => <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${mode === value ? 'bg-white text-sage-dark shadow-sm' : 'text-ink-soft hover:text-ink'}`}>{value === 'day' ? 'Ngày' : 'Tuần'}</button>)}</div>
    </div>
    <p className="mt-2 text-xs text-ink-soft">Vùng xanh mint là thời gian chưa xếp lịch trong 00:00–24:00. Thời gian nghỉ trong ca vẫn tính là bận.{draft ? ' Đã tính cả giờ đang nhập, chưa lưu.' : ''}</p>
    {issue ? <p role="status" className="mt-3 rounded-xl bg-blush/30 p-3 text-sm">Chưa thể tính lịch rảnh: {issue}</p> : <>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-sage/60 ring-1 ring-sage-dark/20" /> Giờ rảnh</span><span className="inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded border border-ink/10 bg-cream" /> Đã có lịch / ngoài khoảng rảnh</span></div>
      <div className="mt-3 space-y-3">{days.map(day => {
        const total = day.slots.reduce((n, s) => n + s.end - s.start, 0)
        const label = new Date(day.date + 'T12:00:00').toLocaleDateString('vi-VN', { weekday: 'short' })
        return <div key={day.date} className="rounded-2xl border border-ink/5 bg-cream/55 p-3">
          <div className="mb-2 flex items-baseline justify-between gap-2"><p className="text-sm font-semibold capitalize">{label} <span className="font-normal text-ink-soft">{day.date.slice(8,10)}/{day.date.slice(5,7)}</span></p><p className="text-sm font-semibold tabular-nums text-sage-dark">{formatMinutes(total)} <span className="text-xs font-normal">rảnh</span></p></div>
          <div className="relative h-7 overflow-hidden rounded-lg border border-ink/5 bg-white">
            <div className="absolute inset-0 grid grid-cols-4 divide-x divide-ink/5">{[0,1,2,3].map(n => <span key={n} />)}</div>
            {day.slots.map(slot => <div key={slot.start} title={`${slotTime(slot.start)}–${slotTime(slot.end)}`} className="absolute inset-y-0 rounded-md border border-sage-dark/15 bg-sage/55" style={{ left: `${slot.start / 1440 * 100}%`, width: `${(slot.end - slot.start) / 1440 * 100}%` }} />)}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{day.slots.length ? day.slots.map(slot => <span key={slot.start} className="rounded-full bg-sage/25 px-2.5 py-1 text-xs font-medium tabular-nums text-sage-dark">{slotTime(slot.start)}–{slotTime(slot.end)}</span>) : <span className="text-xs text-ink-soft">Chưa có khoảng rảnh trong ngày này</span>}</div>
        </div>
      })}</div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-lavender/25 px-3 py-2 text-xs text-lavender-dark"><Sparkles className="h-4 w-4 shrink-0" /> Chọn một ngày trên lịch để xem chi tiết các khoảng thời gian.</div>
    </>}
  </section>
}
