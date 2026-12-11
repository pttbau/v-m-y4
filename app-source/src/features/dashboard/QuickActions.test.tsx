import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SHIFT_STORAGE_KEY } from '@/features/shifts/shiftStorage'
import { useShifts } from '@/features/shifts/useShifts'
import QuickActions from './QuickActions'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
}))

function ShiftCount({ label }: { label: string }) {
  const { shifts } = useShifts()
  return <output aria-label={label}>{shifts.length}</output>
}

describe('Dashboard shift quick action', () => {
  beforeEach(() => localStorage.clear())

  it('adds three consecutive shifts with a fresh form and syncs every observer', async () => {
    render(
      <>
        <QuickActions />
        <ShiftCount label="Dashboard shifts" />
        <ShiftCount label="Calendar shifts" />
      </>,
    )

    for (const [index, date] of ['2026-11-23', '2026-11-24', '2026-11-25'].entries()) {
      fireEvent.click(screen.getByRole('button', { name: 'Thêm ca' }))
      expect(screen.getByLabelText('Nghỉ giữa ca (phút)')).toHaveValue(0)
      expect(screen.getByLabelText('Lương theo giờ (VND)')).toHaveValue('')

      fireEvent.change(screen.getByLabelText('Ngày làm'), { target: { value: date.split('-').reverse().join('/') } })
      fireEvent.change(screen.getByLabelText('Lương theo giờ (VND)'), { target: { value: '30000' } })
      fireEvent.click(screen.getByRole('button', { name: 'Lưu ca làm' }))

      await waitFor(() => {
        expect(screen.getByLabelText('Dashboard shifts')).toHaveTextContent(String(index + 1))
        expect(screen.getByLabelText('Calendar shifts')).toHaveTextContent(String(index + 1))
      })
      expect(screen.queryByRole('heading', { name: 'Thêm ca làm' })).not.toBeInTheDocument()
    }

    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(3)
  })
})
