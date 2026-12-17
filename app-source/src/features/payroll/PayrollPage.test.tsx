import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { emptyWallet } from '@/features/wallet/walletLogic'
import PayrollPage from './PayrollPage'
const mocks = vi.hoisted(() => ({ user: 'one', blocked: false, error: null as string | null, write: vi.fn() }))
vi.mock('@/features/settings/CloudAccountProvider', () => ({ useCloudAccount: () => ({ user: { id: mocks.user }, blocked: mocks.blocked }) }))
vi.mock('@/features/shifts/useShifts', () => ({ useShifts: () => ({ error: mocks.error, shifts: [{ id: 'a', date: '2026-11-01', start: '08:00', end: '09:00', breakMinutes: 0, hourlyRate: 25000, place: 'Quán thử' }] }) }))
vi.mock('@/features/wallet/useWallet', () => ({ useWallet: () => ({ ready: true, data: emptyWallet(), activeAccounts: [], apply: mocks.write }) }))
afterEach(() => { cleanup(); mocks.user = 'one'; mocks.blocked = false; mocks.error = null; vi.restoreAllMocks() })
async function open() {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const view = render(<PayrollPage />)
  const month = await screen.findByLabelText('Tháng đối soát')
  fireEvent.change(month, { target: { value: '2026-11' } })
  return view
}
it('records draft correction history without any wallet write', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Sửa lương ca 2026-11-01' }))
  fireEvent.change(screen.getByLabelText('Lương thay thế (VND)'), { target: { value: '30000' } })
  fireEvent.change(screen.getByLabelText('Lý do bắt buộc'), { target: { value: 'Thỏa thuận mới' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ghi vào bản nháp' }))
  expect(screen.getByText('Lý do: Thỏa thuận mới')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Chốt lương — chưa khả dụng' })).toBeDisabled()
  expect(mocks.write).not.toHaveBeenCalled()
})
it('clears financial input on account change and month change', async () => {
  const view = await open()
  fireEvent.change(screen.getByLabelText('Tiền thực nhận (VND)'), { target: { value: '30000' } })
  mocks.user = 'two'; view.rerender(<PayrollPage />)
  expect(screen.getByLabelText('Tiền thực nhận (VND)')).toHaveValue('0')
  fireEvent.change(screen.getByLabelText('Tiền thực nhận (VND)'), { target: { value: '10' } })
  fireEvent.change(screen.getByLabelText('Tháng đối soát'), { target: { value: '2026-10' } })
  expect(screen.getByLabelText('Tiền thực nhận (VND)')).toHaveValue('0')
})
it('blocks preview on storage error', async () => {
  mocks.error = 'Dữ liệu hỏng'
  await open()
  expect(screen.getByRole('alert')).toHaveTextContent('Dữ liệu hỏng')
  expect(screen.queryByLabelText('Tiền thực nhận (VND)')).not.toBeInTheDocument()
})
