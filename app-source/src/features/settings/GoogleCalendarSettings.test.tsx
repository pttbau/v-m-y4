import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GoogleCalendarProvider } from '@/features/google-calendar/GoogleCalendarProvider'
import { listGoogleCalendars, listGoogleEvents, requestGoogleAccessToken, type GoogleCalendarEvent } from '@/features/google-calendar/googleCalendarApi'
import { readShifts, SHIFT_STORAGE_KEY } from '@/features/shifts/shiftStorage'
import GoogleCalendarSettings from './GoogleCalendarSettings'

vi.mock('@/features/google-calendar/googleCalendarApi', async (original) => ({
  ...await original<typeof import('@/features/google-calendar/googleCalendarApi')>(),
  requestGoogleAccessToken: vi.fn(), listGoogleCalendars: vi.fn(), listGoogleEvents: vi.fn(),
}))
const calendar = { id: 'primary', summary: 'Lịch làm', primary: true, accessRole: 'owner' }
const event: GoogleCalendarEvent = { id: 'event-1', summary: 'Ca Google', updated: '2026-11-01T00:00:00Z', start: { dateTime: '2026-11-26T08:00:00+07:00' }, end: { dateTime: '2026-11-26T12:00:00+07:00' } }
const events = vi.mocked(listGoogleEvents)
async function setup() {
  render(<GoogleCalendarProvider><GoogleCalendarSettings /></GoogleCalendarProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Kết nối Google Calendar' }))
  await screen.findByRole('button', { name: 'Đồng bộ ngay' })
  expect(screen.getByLabelText('Từ ngày')).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Đến ngày')).toHaveAttribute('type', 'text')
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '01/11/2026' } })
  fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '30/11/2026' } })
}
async function sync() {
  fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đồng bộ ngay' })).toBeEnabled())
}
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear()
  vi.mocked(requestGoogleAccessToken).mockResolvedValue({ token: 'test-token', expiresIn: 3600 })
  vi.mocked(listGoogleCalendars).mockResolvedValue([calendar])
  events.mockResolvedValue([{ calendar, events: [event] }])
})
afterEach(cleanup)

describe('Settings event-to-shift sync', () => {
  it('imports actual shifts, reruns without duplicates, updates while preserving rate and ID', async () => {
    await setup(); await sync()
    expect(events).toHaveBeenCalledWith('test-token', [calendar], '2026-11-01', '2026-11-30')
    expect(listGoogleCalendars).toHaveBeenCalledTimes(1)
    const first = readShifts().data[0]!
    expect(first.hourlyRate).toBe(25000)
    expect(screen.getByRole('status')).toHaveTextContent('1 ca mới')
    await sync()
    expect(readShifts().data).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('1 ca không thay đổi')
    events.mockResolvedValue([{ calendar, events: [{ ...event, summary: 'Đổi tên', updated: '2026-11-02T00:00:00Z' }] }])
    await sync()
    expect(readShifts().data[0]).toMatchObject({ id: first.id, hourlyRate: 25000, place: 'Đổi tên' })
    expect(screen.getByRole('status')).toHaveTextContent('1 ca cập nhật')
  })
  it('validates date without writing and reports real fetch failure', async () => {
    await setup()
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '01/12/2026' } })
    await sync(); expect(screen.getByRole('alert')).toHaveTextContent('khoảng ngày hợp lệ')
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '01/11/2026' } })
    events.mockRejectedValueOnce(new Error('Google quota exceeded'))
    await sync(); expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Google quota exceeded')
    expect(readShifts().data).toHaveLength(0)
  })
  it('shows loading and does not submit twice', async () => {
    await setup()
    let resolve!: (value: Awaited<ReturnType<typeof listGoogleEvents>>) => void
    events.mockReturnValueOnce(new Promise((done) => { resolve = done }))
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }))
    const loading = screen.getByRole('button', { name: 'Đang đồng bộ…' })
    expect(loading).toBeDisabled(); expect(loading).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(loading); expect(events).toHaveBeenCalledTimes(1)
    resolve([{ calendar, events: [] }])
    await screen.findByRole('button', { name: 'Đồng bộ ngay' })
    expect(screen.getByRole('status')).toHaveTextContent('0 ca mới')
  })
  it('deduplicates a batch and requires explicit overlap confirmation', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ id: 'manual', date: '2026-11-26', start: '09:00', end: '10:00', place: 'Ca thủ công', breakMinutes: 0, hourlyRate: 30000 }]))
    events.mockResolvedValue([{ calendar, events: [event, event] }])
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }))
    await screen.findByRole('dialog', { name: 'Ca Google trùng giờ' })
    expect(readShifts().data).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Vẫn lưu ca' }))
    await screen.findByRole('button', { name: 'Đồng bộ ngay' })
    expect(readShifts().data).toHaveLength(2)
    expect(screen.getByRole('status')).toHaveTextContent('1 ca mới')
  })
  it('stops remaining sync on request without accepting overlap', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ id: 'manual', date: '2026-11-26', start: '09:00', end: '10:00', place: 'Manual', breakMinutes: 0, hourlyRate: 30000 }]))
    await setup(); fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }))
    await screen.findByRole('dialog'); fireEvent.click(screen.getByRole('button', { name: 'Dừng đồng bộ' }))
    await screen.findByRole('button', { name: 'Đồng bộ ngay' })
    expect(readShifts().data).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('1 ca chưa xử lý')
  })
  it('reports unsupported and missing events without deleting existing shifts', async () => {
    await setup(); await sync()
    events.mockResolvedValue([{ calendar, events: [{ id: 'all-day', summary: 'All day', start: { date: '2026-11-26' }, end: { date: '2026-11-27' } }] }])
    await sync()
    expect(readShifts().data).toHaveLength(1)
    expect(screen.getByText(/sự kiện đã hủy hoặc không còn/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 ca bỏ qua')
  })
  it('reports storage failures truthfully and does not claim a saved shift', async () => {
    await setup()
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage full') })
    try {
      await sync()
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
      expect(readShifts().data).toHaveLength(0)
      expect(screen.getByRole('status')).toHaveTextContent('0 ca mới')
      expect(screen.getByRole('status')).toHaveTextContent('1 ca chưa xử lý')
    } finally { write.mockRestore() }
  })
  it('allows skipping overlap without inserting a shift', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ id: 'manual', date: '2026-11-26', start: '09:00', end: '10:00', place: 'Manual', breakMinutes: 0, hourlyRate: 30000 }]))
    await setup(); fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }))
    await screen.findByRole('dialog'); fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua ca' }))
    await screen.findByRole('button', { name: 'Đồng bộ ngay' })
    expect(readShifts().data).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('1 ca bỏ qua')
  })
})
