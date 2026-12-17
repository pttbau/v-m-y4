import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import FreeSlotsPanel from './FreeSlotsPanel'
afterEach(cleanup)
it('shows draft change and toggles week', () => {
  const view = render(<FreeSlotsPanel date="2026-12-31" shifts={[]} draft={{ id: 'draft', date: '2026-12-31', start: '08:00', end: '12:00' }} />)
  expect(screen.getByText('00:00–08:00')).toBeInTheDocument()
  view.rerender(<FreeSlotsPanel date="2026-12-31" shifts={[]} draft={{ id: 'draft', date: '2026-12-31', start: '09:00', end: '13:00' }} />)
  expect(screen.getByText('00:00–09:00')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Tuần' }))
  expect(screen.getByText(/28\/12\/2026/)).toBeInTheDocument()
  expect(screen.getByText(/03\/01\/2027/)).toBeInTheDocument()
})
it('does not claim availability when storage cannot be read', () => {
  render(<FreeSlotsPanel date="2026-12-31" shifts={[]} error="Dữ liệu hỏng" />)
  expect(screen.getByRole('status')).toHaveTextContent('Dữ liệu hỏng')
  expect(screen.queryByText('00:00–24:00')).not.toBeInTheDocument()
})
