import { useEffect, useRef, useState } from 'react'
import { useGoogleCalendar } from './GoogleCalendarProvider'
import { buildGoogleEventPreview } from './googleEventMapping'
import { useShifts, type GoogleShiftSaveResult } from '@/features/shifts/useShifts'
import { readShifts } from '@/features/shifts/shiftStorage'

type Conflict = Extract<GoogleShiftSaveResult, { kind: 'needs-confirmation' }>
type Decision = 'confirm' | 'skip' | 'stop'
export function useGoogleShiftSync() {
  const google = useGoogleCalendar()
  const { upsertGoogleShift } = useShifts()
  const busy = useRef(false)
  const active = useRef(true)
  const answer = useRef<((decision: Decision) => void) | null>(null)
  const [running, setRunning] = useState(false)
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  useEffect(() => {
    active.current = true
    return () => { active.current = false; answer.current?.('stop') }
  }, [])
  const decide = (decision: Decision) => { answer.current?.(decision); answer.current = null; setConflict(null) }
  const sync = async (from: string, to: string) => {
    if (busy.current) return
    setMessage(null); setError(null); setWarnings([])
    const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
    if (!validDate(from) || !validDate(to) || from > to) { setError('Vui lòng chọn khoảng ngày hợp lệ.'); return }
    if (google.status !== 'connected') { setError('Vui lòng kết nối Google Calendar trước.'); return }
    if (!google.selectedCalendarIds.length) { setError('Vui lòng chọn ít nhất một lịch Google.'); return }
    busy.current = true; setRunning(true)
    let created = 0, updated = 0, unchanged = 0, skipped = 0, remaining = 0
    const notes: string[] = []
    try {
      const batches = await google.fetchEvents(from, to)
      if (!active.current) return
      const stored = readShifts()
      if (stored.error) throw new Error(stored.error)
      const preview = buildGoogleEventPreview(batches, stored.data, from, to)
      notes.push(...preview.unsupported.map((item) => `${item.title}: ${item.reason}`))
      notes.push(...preview.deleted.map((item) => `${item.shift.place}: sự kiện đã hủy hoặc không còn trong kết quả; giữ nguyên ca.`))
      const unique = new Map<string, (typeof preview.drafts)[number]>()
      for (const draft of preview.drafts) {
        if (draft.date < from || draft.date > to) continue
        const key = JSON.stringify([draft.calendar.id, draft.event.id])
        const previous = unique.get(key)
        if (!previous || Date.parse(draft.event.updated ?? '') > Date.parse(previous.event.updated ?? '')) unique.set(key, draft)
      }
      const drafts = [...unique.values()]
      remaining = drafts.length
      skipped = preview.unsupported.length
      for (const draft of drafts) {
        if (!active.current) break
        let result = await upsertGoogleShift(draft)
        let stopped = false
        while (result.kind === 'needs-confirmation') {
          if (!active.current) return
          const pending = result
          setConflict(pending)
          const decision = await new Promise<Decision>((resolve) => { answer.current = resolve })
          if (decision === 'stop') { stopped = true; notes.push('Đã dừng đồng bộ; các ca đã lưu trước đó được giữ lại.'); break }
          if (decision === 'skip') { skipped++; remaining--; break }
          result = await upsertGoogleShift(draft, { overlaps: pending.overlaps, proposal: pending.proposal })
        }
        if (result.kind === 'needs-confirmation') {
          // skip continues the queue; stop leaves all remaining candidates unprocessed.
          if (stopped) break
          continue
        }
        if (result.kind === 'error') throw new Error(result.message)
        remaining--
        if (result.kind === 'created') created++
        else if (result.kind === 'updated') updated++
        else if (result.kind === 'unchanged') unchanged++
        else if (result.kind === 'manual-review') { skipped++; notes.push(`${draft.place}: ${result.message}`) }
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Không thể đồng bộ ca Google.')
    } finally {
      if (active.current) {
        setMessage(`Đã lưu: ${created} ca mới, ${updated} ca cập nhật; ${unchanged} ca không thay đổi; ${skipped} ca bỏ qua; ${remaining} ca chưa xử lý.`)
        setWarnings(notes); setRunning(false); setConflict(null)
      }
      busy.current = false
    }
  }
  return { sync, running, conflict, decide, message, error, warnings }
}
