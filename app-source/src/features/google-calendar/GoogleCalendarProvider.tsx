import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  GoogleAccessExpiredError,
  listGoogleCalendars,
  listGoogleEvents,
  requestGoogleAccessToken,
  revokeGoogleAccessToken,
  type GoogleCalendar,
} from './googleCalendarApi'

import { useShifts } from '@/features/shifts/useShifts'
import type { ScheduleKind } from '@/features/shifts/shiftKind'
import { financeScopeEpoch } from '@/lib/financeStorage'
import type { ClassifiedCalendarEventBatch } from './googleEventMapping'

type ConnectionStatus = 'disconnected' | 'connecting' | 'connected'

type CalendarRefreshResult =
  | { ok: true; total: number; added: number; updated: number; removed: number }
  | { ok: false; error: string }

interface GoogleCalendarContextValue {
  status: ConnectionStatus
  calendars: GoogleCalendar[]
  selectedCalendarIds: string[]
  error: string | null
  connect: () => Promise<boolean>
  disconnect: () => Promise<void>
  refreshCalendars: () => Promise<CalendarRefreshResult>
  setSelectedCalendarIds: (ids: string[]) => void
  calendarKinds: Record<string, ScheduleKind>
  setCalendarKind: (calendarId: string, kind: ScheduleKind) => void
  fetchEvents: (from: string, to: string) => Promise<ClassifiedCalendarEventBatch[]>
}

const GoogleCalendarContext = createContext<GoogleCalendarContextValue | null>(null)

export function GoogleCalendarProvider({ children }: { children: ReactNode }) {
  const { shifts } = useShifts()
  const [, setScope] = useState(financeScopeEpoch)
  const [kindChoices, setKindChoices] = useState<{ epoch: number; kinds: Record<string, ScheduleKind> }>(() => ({ epoch: financeScopeEpoch(), kinds: {} }))
  const inferenceScope = useRef({ epoch: financeScopeEpoch(), staleShifts: null as typeof shifts | null })
  const previousShifts = useRef(shifts)
  const epoch = financeScopeEpoch()
  if (inferenceScope.current.epoch !== epoch) {
    inferenceScope.current = { epoch, staleShifts: previousShifts.current }
  }
  previousShifts.current = shifts
  useEffect(() => {
    const timer = window.setInterval(() => setScope(financeScopeEpoch()), 250)
    return () => window.clearInterval(timer)
  }, [])
  const calendarKinds = useMemo(() => {
    const kinds: Record<string, ScheduleKind> = Object.create(null)
    if (inferenceScope.current.staleShifts !== shifts) {
      const groups = new Map<string, typeof shifts>()
      for (const shift of shifts) {
        if (!shift.source) continue
        const id = shift.source.calendarId
        groups.set(id, [...(groups.get(id) ?? []), shift])
      }
      for (const [id, records] of groups) {
        const kind = records[0]?.kind
        if (kind && records.every((record) => record.kind === kind)) kinds[id] = kind
      }
    }
    if (kindChoices.epoch === epoch) Object.assign(kinds, kindChoices.kinds)
    return kinds
  }, [shifts, kindChoices, epoch])
  const setCalendarKind = useCallback((calendarId: string, kind: ScheduleKind) => {
    const currentEpoch = financeScopeEpoch()
    setKindChoices((current) => ({ epoch: currentEpoch, kinds: {
      ...(current.epoch === currentEpoch ? current.kinds : {}), [calendarId]: kind,
    } }))
  }, [])
  const tokenRef = useRef<string | null>(null)
  const expiryTimer = useRef<number | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([])
  const [selectedCalendarIds, setSelectedCalendarIdsState] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const clearConnection = useCallback((message: string | null = null) => {
    tokenRef.current = null
    if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current)
    expiryTimer.current = null
    setStatus('disconnected')
    setCalendars([])
    setSelectedCalendarIdsState([])
    setError(message)
  }, [])

  useEffect(() => () => {
    if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current)
  }, [])

  const handleApiError = useCallback((issue: unknown) => {
    const message = issue instanceof Error ? issue.message : 'Không thể kết nối Google Calendar.'
    if (issue instanceof GoogleAccessExpiredError) clearConnection(message)
    else setError(message)
    return message
  }, [clearConnection])

  const loadCalendars = useCallback(async (token: string) => {
    const next = await listGoogleCalendars(token)
    setCalendars(next)
    setSelectedCalendarIdsState((current) => {
      const stillAvailable = current.filter((id) => next.some((calendar) => calendar.id === id))
      if (stillAvailable.length > 0) return stillAvailable
      const primary = next.find((calendar) => calendar.primary)
      return primary ? [primary.id] : next[0] ? [next[0].id] : []
    })
    return next
  }, [])

  const connect = useCallback(async () => {
    setStatus('connecting')
    setError(null)
    try {
      const { token, expiresIn } = await requestGoogleAccessToken()
      tokenRef.current = token
      await loadCalendars(token)
      setStatus('connected')
      const safeLifetime = Math.max(1, expiresIn - 60) * 1000
      expiryTimer.current = window.setTimeout(
        () => clearConnection('Phiên kết nối Google đã hết hạn. Vui lòng kết nối lại.'),
        safeLifetime,
      )
      return true
    } catch (issue) {
      clearConnection(issue instanceof Error ? issue.message : 'Không thể kết nối Google Calendar.')
      return false
    }
  }, [clearConnection, loadCalendars])

  const disconnect = useCallback(async () => {
    const token = tokenRef.current
    clearConnection()
    if (!token) return
    try {
      await revokeGoogleAccessToken(token)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Không thể thu hồi quyền Google.')
    }
  }, [clearConnection])

  const refreshCalendars = useCallback(async (): Promise<CalendarRefreshResult> => {
    const token = tokenRef.current
    if (!token) {
      const message = 'Vui lòng kết nối Google Calendar trước.'
      setError(message)
      return { ok: false, error: message }
    }
    setError(null)
    try {
      const next = await loadCalendars(token)
      const previousById = new Map(calendars.map((calendar) => [calendar.id, calendar]))
      const nextIds = new Set(next.map((calendar) => calendar.id))
      const added = next.filter((calendar) => !previousById.has(calendar.id)).length
      const updated = next.filter((calendar) => {
        const previous = previousById.get(calendar.id)
        return previous && (
          previous.summary !== calendar.summary || previous.primary !== calendar.primary ||
          previous.accessRole !== calendar.accessRole || previous.backgroundColor !== calendar.backgroundColor
        )
      }).length
      const removed = calendars.filter((calendar) => !nextIds.has(calendar.id)).length
      return { ok: true, total: next.length, added, updated, removed }
    } catch (issue) {
      return { ok: false, error: handleApiError(issue) }
    }
  }, [calendars, handleApiError, loadCalendars])

  const fetchEvents = useCallback(async (from: string, to: string) => {
    if (epoch !== financeScopeEpoch()) throw new Error('Tài khoản đã thay đổi; vui lòng tải lại sự kiện.')
    const token = tokenRef.current
    if (!token) throw new Error('Vui lòng kết nối Google Calendar trước.')
    const selected = calendars.filter((calendar) => selectedCalendarIds.includes(calendar.id))
    if (selected.length === 0) throw new Error('Vui lòng chọn ít nhất một lịch Google.')
    setError(null)
    try {
      const requestEpoch = financeScopeEpoch()
      const batches = await listGoogleEvents(token, selected, from, to)
      if (requestEpoch !== financeScopeEpoch()) throw new Error('Tài khoản đã thay đổi; vui lòng tải lại sự kiện.')
      return batches.map((batch) => ({ ...batch, calendar: {
        ...batch.calendar, kind: calendarKinds[batch.calendar.id] ?? 'unclassified' as const,
      } }))
    } catch (issue) {
      handleApiError(issue)
      throw issue
    }
  }, [calendarKinds, calendars, epoch, handleApiError, selectedCalendarIds])

  const setSelectedCalendarIds = useCallback((ids: string[]) => {
    setSelectedCalendarIdsState([...new Set(ids)])
  }, [])

  const value = useMemo<GoogleCalendarContextValue>(() => ({
    status,
    calendars,
    selectedCalendarIds,
    error,
    connect,
    disconnect,
    refreshCalendars,
    setSelectedCalendarIds,
    fetchEvents,
    calendarKinds,
    setCalendarKind,
  }), [
    calendarKinds,
    setCalendarKind,
    calendars,
    connect,
    disconnect,
    error,
    fetchEvents,
    refreshCalendars,
    selectedCalendarIds,
    setSelectedCalendarIds,
    status,
  ])

  return <GoogleCalendarContext.Provider value={value}>{children}</GoogleCalendarContext.Provider>
}

// Provider và hook đi cùng nhau để giữ một nguồn token in-memory duy nhất.
// eslint-disable-next-line react-refresh/only-export-components
export function useGoogleCalendar() {
  const value = useContext(GoogleCalendarContext)
  if (!value) throw new Error('useGoogleCalendar phải được dùng trong GoogleCalendarProvider.')
  return value
}
