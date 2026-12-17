import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { WorkShift } from '@/features/shifts/useShifts'
import { emptyWallet, formatMoney } from '@/features/wallet/walletLogic'
import IncomePage from './IncomePage'

const walletMocks = vi.hoisted(() => ({ applyWithShifts: vi.fn(async () => null) }))

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }))
const shifts: WorkShift[] = [{
  id: 'split-ui-fixture', date: '2026-11-26', start: '19:00', end: '00:00',
  breakMinutes: 0, place: 'Synthetic split shift', hourlyRate: 25000,
  segments: [
    { start: '19:00', end: '22:00', hourlyRate: 25000, breakMinutes: 0 },
    { start: '22:00', end: '00:00', hourlyRate: 35000, breakMinutes: 0 },
  ],
}, {
  id: 'future-shift-fixture', date: '2027-01-05', start: '08:00', end: '17:00',
  breakMinutes: 60, place: 'Synthetic future shift', hourlyRate: 25000,
}]
vi.mock('@/features/shifts/useShifts', () => ({ useShifts: () => ({ shifts }) }))
vi.mock('@/features/wallet/useWallet', () => ({ useWallet: () => ({
  data: emptyWallet(), ready: true, activeAccounts: [{
    id: 'account-1', name: 'MB Bank', type: 'bank', color: 'sky', note: '',
    createdAt: '2026-11-01T00:00:00.000Z', archivedAt: null,
  }], balances: { 'account-1': 0 }, applyWithShifts: walletMocks.applyWithShifts,
}) }))
afterEach(cleanup)

it('renders split-rate shift income with segment count and complete pay rather than one base-rate explanation', async () => {
  render(<IncomePage />)
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả thời gian' }))
  const title = await screen.findByText(/Ca làm 26\/11\/2026 · Synthetic split shift/)
  const row = title.closest('li')!
  expect(row).not.toBeNull()
  expect(within(row).getByText('19:00–00:00 · 5 giờ · 2 mức lương')).toBeInTheDocument()
  expect(within(row).getByText(formatMoney(145000))).toBeInTheDocument()
  expect(within(row).queryByText(/\/giờ/)).not.toBeInTheDocument()
  expect(within(row).getByText('Chưa nhận')).toBeInTheDocument()
})

it('opens a confirmation for bulk receipt and submits through the existing atomic wallet operation', async () => {
  walletMocks.applyWithShifts.mockClear()
  render(<IncomePage />)
  const button = await screen.findByRole('button', { name: /Nhận tiền tất cả ca chưa nhận/ })
  fireEvent.click(button)

  const dialog = await screen.findByRole('dialog', { name: 'Nhận tiền tất cả ca' })
  expect(within(dialog).getByText('2 ca chưa nhận')).toBeInTheDocument()
  expect(within(dialog).getByText(/345\.000đ/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận nhận tiền' }))

  expect(walletMocks.applyWithShifts).toHaveBeenCalledOnce()
  expect(walletMocks.applyWithShifts).toHaveBeenCalledWith(expect.any(Function), { retryOnConflict: true })
})
