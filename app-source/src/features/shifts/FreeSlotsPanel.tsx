import { useState } from 'react'
import { freeSlots, slotTime, weekDates, type ScheduledTime } from './freeSlots'
import { formatMinutes } from './shiftPay'
export default function FreeSlotsPanel({ date, shifts, draft, excludeId, error }: { date: string; shifts: readonly ScheduledTime[]; draft?: ScheduledTime | undefined; excludeId?: string | undefined; error?: string | null | undefined }) {
  const [mode, setMode] = useState<'day' | 'week'>('day')
  let days: { date: string; slots: ReturnType<typeof freeSlots> }[] = [], issue = error
  try { if (!issue) days = (mode === 'day' ? [date] : weekDates(date)).map(day => ({ date: day, slots: freeSlots(day, shifts, draft, excludeId) })) }
  catch (e) { issue = (e as Error).message }
  return <section aria-label="Lịch rảnh" className="rounded-2xl border border-sage-dark/20 bg-white/60 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Lịch rảnh</h3><div className="flex gap-1">{(['day', 'week'] as const).map(value => <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`rounded-lg px-3 py-1 text-sm ${mode === value ? 'bg-sage/40' : 'bg-white'}`}>{value === 'day' ? 'Ngày' : 'Tuần'}</button>)}</div></div>
    <p className="mt-2 text-xs text-ink-soft">Khoảng chưa xếp ca trong 00:00–24:00. Thời gian nghỉ trong ca vẫn tính là bận.{draft ? ' Đã tính cả giờ đang nhập, chưa lưu.' : ''}</p>
    {issue ? <p role="status" className="mt-3 text-sm">Chưa thể tính lịch rảnh: {issue}</p> : <ul className="mt-3 space-y-3">{days.map(day => <li key={day.date}><p className="mb-1 text-sm font-medium">{day.date.split('-').reverse().join('/')} · {formatMinutes(day.slots.reduce((n, s) => n + s.end - s.start, 0))} rảnh</p><div className="flex flex-wrap gap-2">{day.slots.length ? day.slots.map(s => <span key={s.start} className="rounded-lg bg-sage/25 px-2 py-1 text-sm tabular-nums">{slotTime(s.start)}–{slotTime(s.end)}</span>) : <span className="text-sm text-ink-soft">Kín lịch</span>}</div></li>)}</ul>}
  </section>
}
