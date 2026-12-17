import { newShiftDefaults } from '@/features/shifts/newShiftDefaults'
import type { GoogleEventDraft } from './googleEventMapping'
import { canUpdateImportedShift, googleDraftChanged } from './googleEventMapping'
import { shiftDurationMinutes } from '@/features/shifts/shiftTime'
import type { WorkShift, ShiftInput } from '@/features/shifts/useShifts'

export type GoogleShiftPreparation =
  | { kind: 'ready'; id: string | null; input: ShiftInput; proposal: string }
  | { kind: 'unchanged' | 'manual-review' | 'error'; message: string }

/** Called against freshly read storage while holding the existing data write lock. */
export function prepareGoogleShift(draft: GoogleEventDraft, shifts: WorkShift[]): GoogleShiftPreparation {
  const matches = shifts.filter((shift) => shift.source?.calendarId === draft.calendar.id && shift.source.eventId === draft.event.id)
  if (matches.length > 1) return { kind: 'manual-review', message: 'Có nhiều ca liên kết cùng sự kiện Google. Hãy kiểm tra thủ công.' }
  const existing = matches[0]
  // Calendar defaults only classify new/legacy records. Explicit per-record choices
  // are changed only by the dedicated metadata-only calendar action.
  const kind = existing?.kind ?? draft.kind ?? 'unclassified'
  if (existing) {
    const incomingTime = Date.parse(draft.event.updated ?? '')
    const storedTime = Date.parse(existing.source?.eventUpdatedAt ?? '')
    if (Number.isFinite(storedTime) && (!Number.isFinite(incomingTime) || incomingTime < storedTime)) {
      return { kind: 'manual-review', message: 'Bản sự kiện tải về cũ hơn dữ liệu đã đồng bộ; không ghi đè.' }
    }
    if (!googleDraftChanged(draft, existing) && kind === existing.kind) return { kind: 'unchanged', message: 'Dữ liệu không thay đổi.' }
    if (!canUpdateImportedShift(draft, existing)) return { kind: 'manual-review', message: 'Ca có chia mức lương hoặc thời gian nghỉ không phù hợp; hãy sửa thủ công.' }
  }
  if (shiftDurationMinutes(draft.start, draft.end) <= 0) return { kind: 'manual-review', message: 'Ca phải dài hơn 0 và ngắn hơn 24 giờ.' }
  const input: ShiftInput = {
    kind,
    date: draft.date, start: draft.start, end: draft.end, place: draft.place,
    hourlyRate: existing?.hourlyRate ?? newShiftDefaults(draft.start,draft.end).hourlyRate,
    breakMinutes: existing?.breakMinutes ?? 0,
    segments: existing?.segments,
    ...(!existing ? newShiftDefaults(draft.start,draft.end) : {}),
    source: { type: 'google-calendar', calendarId: draft.calendar.id, eventId: draft.event.id,
      eventUpdatedAt: draft.event.updated ?? '', eventFingerprint: draft.fingerprint },
  }
  const id = existing?.id ?? null
  return { kind: 'ready', id, input, proposal: JSON.stringify({ id, input }) }
}
