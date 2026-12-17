import type { ScheduleKind } from './shiftKind'
import { financeScopeEpoch } from '@/lib/financeStorage'
import { financeStorage } from '@/lib/financeStorage'
import { useCallback, useEffect, useState } from 'react'
import {
  SHIFT_CHANGED_EVENT,
  SHIFT_STORAGE_KEY,
  parseShiftsSnapshot,
  readShifts,
  writeShifts,
  type WorkShift,
  type GoogleCalendarShiftSource,
} from './shiftStorage'
import { findOverlappingShifts } from './shiftOverlap'
import type { PayRateSegment } from './shiftPay'
import type { GoogleEventDraft } from '@/features/google-calendar/googleEventMapping'
import { prepareGoogleShift } from '@/features/google-calendar/googleShiftSync'
import {
  STORAGE_CONFLICT_ERROR,
  hasWebLocks,
  rawSnapshot,
  rawSnapshotMatches,
  withDataWriteLock,
} from '@/lib/storageConcurrency'

export type { WorkShift } from './shiftStorage'

export interface ShiftInput {
  kind?: ScheduleKind | undefined
  date: string
  start: string
  end: string
  breakMinutes: number
  place: string
  hourlyRate: number
  segments?: PayRateSegment[] | undefined
  source?: GoogleCalendarShiftSource | undefined
}

export interface ShiftSaveResult {
  saved: boolean
  overlaps: WorkShift[]
  error: string | null
}

export type GoogleShiftSaveResult =
  | { kind: 'created' | 'updated' | 'unchanged' }
  | { kind: 'manual-review' | 'error'; message: string }
  | { kind: 'needs-confirmation'; overlaps: WorkShift[]; proposal: string; input: ShiftInput }

export interface GoogleShiftApproval { overlaps: readonly WorkShift[]; proposal: string }

const overlapFingerprint = (shifts: readonly WorkShift[]) =>
  JSON.stringify(
    shifts
      .map(({ id, date, start, end, place }) => ({ id, date, start, end, place }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  )

/**
 * Lưu trữ ca làm bằng financeStorage: dữ liệu còn sau khi refresh hoặc đóng mở trình duyệt.
 */
export function useShifts() {
  // Đọc sau khi trang hiển thị (máy chủ không có financeStorage), tránh lệch dữ liệu khi tải trang.
  const [shifts, setShifts] = useState<WorkShift[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const sync = () => {
      const stored = readShifts()
      setShifts(stored.data)
      setError(stored.error)
    }
    sync()
    window.addEventListener(SHIFT_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SHIFT_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const saveShift = useCallback(async (
    id: string | null,
    input: ShiftInput,
    confirmedOverlaps?: readonly WorkShift[],
  ): Promise<ShiftSaveResult> => {
    const protectedByLock = hasWebLocks()
    const maxAttempts = !protectedByLock && id === null ? 3 : 1
    try {
      return await withDataWriteLock(() => {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          const before = rawSnapshot(financeStorage, [SHIFT_STORAGE_KEY])
          const stored = readShifts()
          if (stored.error) {
            setError(stored.error)
            return { saved: false, overlaps: [], error: stored.error }
          }
          // A modal import racing Settings must not insert a second Google source.
          if (id === null && input.source) {
            const matches = stored.data.filter((shift) => shift.source?.calendarId === input.source!.calendarId && shift.source.eventId === input.source!.eventId)
            if (matches.length > 0) {
              if (matches.length === 1 && matches[0]!.source?.eventFingerprint === input.source.eventFingerprint) {
                return { saved: true, overlaps: [], error: null }
              }
              return { saved: false, overlaps: [], error: 'Sự kiện Google đã được nhập ở nơi khác. Vui lòng tải lại bản xem trước.' }
            }
          }
          if (id !== null && !stored.data.some((shift) => shift.id === id)) {
            return { saved: false, overlaps: [], error: 'Không tìm thấy ca làm.' }
          }

          const overlaps = findOverlappingShifts(stored.data, input, id ?? undefined)
          if (
            overlaps.length > 0 &&
            (
              confirmedOverlaps === undefined ||
              overlapFingerprint(overlaps) !== overlapFingerprint(confirmedOverlaps)
            )
          ) {
            return { saved: false, overlaps, error: null }
          }

          const nextId = id ?? (
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(16).slice(2)}`
          )
          const next: WorkShift = {
            id: nextId,
            kind: id !== null && input.source
              ? stored.data.find(s => s.id === id)?.kind ?? input.kind
              : input.kind ?? (id === null ? undefined : stored.data.find(s => s.id === id)?.kind),
            date: input.date,
            start: input.start,
            end: input.end,
            breakMinutes: Math.max(0, Math.round(input.breakMinutes) || 0),
            place: input.place.trim(),
            hourlyRate: input.hourlyRate,
            segments: input.segments,
            source: input.source ?? (id === null ? undefined : stored.data.find((shift) => shift.id === id)?.source),
          }
          const updated = (
            id === null
              ? [next, ...stored.data]
              : stored.data.map((current) => current.id === id ? { ...current, ...next } : current)
          ).sort((a, b) => b.date.localeCompare(a.date))
          let validated: WorkShift[]
          try {
            validated = parseShiftsSnapshot(updated, { mode: 'backup' })
          } catch (issue) {
            return {
              saved: false,
              overlaps: [],
              error: issue instanceof Error ? issue.message : 'Dữ liệu ca làm sau thay đổi không hợp lệ.',
            }
          }
          if (!protectedByLock && !rawSnapshotMatches(financeStorage, [SHIFT_STORAGE_KEY], before)) {
            if (attempt + 1 < maxAttempts) continue
            setError(STORAGE_CONFLICT_ERROR)
            return { saved: false, overlaps: [], error: STORAGE_CONFLICT_ERROR }
          }
          const writeError = writeShifts(validated)
          if (writeError) {
            setError(writeError)
            return { saved: false, overlaps: [], error: writeError }
          }
          setError(null)
          setShifts(validated)
          window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT))
          return { saved: true, overlaps: [], error: null }
        }
        setError(STORAGE_CONFLICT_ERROR)
        return { saved: false, overlaps: [], error: STORAGE_CONFLICT_ERROR }
      })
    } catch (issue) {
      const message = `Không thể khóa dữ liệu để lưu ca an toàn: ${
        issue instanceof Error ? issue.message : 'Lỗi không xác định.'
      }`
      setError(message)
      return { saved: false, overlaps: [], error: message }
    }
  }, [])

  const addShift = useCallback((
    input: ShiftInput,
    confirmedOverlaps?: readonly WorkShift[],
  ) => saveShift(null, input, confirmedOverlaps), [saveShift])

  const updateShift = useCallback((
    id: string,
    input: ShiftInput,
    confirmedOverlaps?: readonly WorkShift[],
  ) => saveShift(id, input, confirmedOverlaps), [saveShift])

  const upsertGoogleShift = useCallback(async (
    draft: GoogleEventDraft, approval?: GoogleShiftApproval,
  ): Promise<GoogleShiftSaveResult> => {
    try {
      return await withDataWriteLock(() => {
        const before = rawSnapshot(financeStorage, [SHIFT_STORAGE_KEY])
        const stored = readShifts()
        if (stored.error) return { kind: 'error', message: stored.error }
        const prepared = prepareGoogleShift(draft, stored.data)
        if (prepared.kind !== 'ready') return prepared
        const { input, id, proposal } = prepared
        const overlaps = findOverlappingShifts(stored.data, input, id ?? undefined)
        if ((overlaps.length > 0 || approval) && (!approval || approval.proposal !== proposal || overlapFingerprint(overlaps) !== overlapFingerprint(approval.overlaps))) {
          return { kind: 'needs-confirmation', overlaps, proposal, input }
        }
        const next: WorkShift = { ...input, id: id ?? crypto.randomUUID() }
        const updated = (id === null ? [next, ...stored.data] : stored.data.map((shift) => shift.id === id ? { ...shift, ...next } : shift))
          .sort((a, b) => b.date.localeCompare(a.date))
        let validated: WorkShift[]
        try { validated = parseShiftsSnapshot(updated, { mode: 'backup' }) }
        catch (issue) { return { kind: 'error', message: issue instanceof Error ? issue.message : 'Dữ liệu ca không hợp lệ.' } }
        if (!hasWebLocks() && !rawSnapshotMatches(financeStorage, [SHIFT_STORAGE_KEY], before)) return { kind: 'error', message: STORAGE_CONFLICT_ERROR }
        const writeError = writeShifts(validated)
        if (writeError) return { kind: 'error', message: writeError }
        setError(null)
        setShifts(validated)
        window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT))
        return { kind: id === null ? 'created' : 'updated' }
      })
    } catch (issue) {
      return { kind: 'error', message: issue instanceof Error ? issue.message : 'Không thể lưu ca Google.' }
    }
  }, [])

  const deleteShift = useCallback(async (id: string): Promise<string | null> => {
    try {
      return await withDataWriteLock(() => {
        const before = rawSnapshot(financeStorage, [SHIFT_STORAGE_KEY])
        const stored = readShifts()
        if (stored.error) {
          setError(stored.error)
          return stored.error
        }
        const updated = stored.data.filter((shift) => shift.id !== id)
        if (updated.length === stored.data.length) return 'Không tìm thấy ca làm.'
        if (!hasWebLocks() && !rawSnapshotMatches(financeStorage, [SHIFT_STORAGE_KEY], before)) {
          setError(STORAGE_CONFLICT_ERROR)
          return STORAGE_CONFLICT_ERROR
        }
        const writeError = writeShifts(updated)
        if (writeError) {
          setError(writeError)
          return writeError
        }
        setError(null)
        setShifts(updated)
        window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT))
        return null
      })
    } catch (issue) {
      const message = `Không thể khóa dữ liệu để xoá ca an toàn: ${
        issue instanceof Error ? issue.message : 'Lỗi không xác định.'
      }`
      setError(message)
      return message
    }
  }, [])

  const classifyCalendar = useCallback(async (calendarId: string, kind: ScheduleKind): Promise<string | null> => {
    const epoch = financeScopeEpoch()
    try { return await withDataWriteLock(() => {
      if (epoch !== financeScopeEpoch()) return 'Tài khoản đã thay đổi; vui lòng thử lại.'
      const stored = readShifts()
      if (stored.error) return stored.error
      const before = rawSnapshot(financeStorage, [SHIFT_STORAGE_KEY])
      const next = parseShiftsSnapshot(stored.data.map(s => s.source?.calendarId === calendarId ? { ...s, kind } : s), { mode: 'backup' })
      if (!hasWebLocks() && !rawSnapshotMatches(financeStorage, [SHIFT_STORAGE_KEY], before)) return STORAGE_CONFLICT_ERROR
      const issue = writeShifts(next)
      if (issue) return issue
      setShifts(next); window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT)); return null
    }) } catch (issue) { return issue instanceof Error ? issue.message : 'Không thể phân loại lịch.' }
  }, [])
  return { classifyCalendar, shifts, error, addShift, updateShift, deleteShift, upsertGoogleShift }
}
