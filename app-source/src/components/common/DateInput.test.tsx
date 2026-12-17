import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useState } from 'react'
import DateInput from './DateInput'
afterEach(cleanup)
function Field({ initial = '2026-11-26', min, max, disabled = false }: { initial?: string; min?: string; max?: string; disabled?: boolean }) {
  const [value, setValue] = useState(initial)
  return <form><label htmlFor="date">Ngày</label><DateInput id="date" value={value} onChange={setValue} min={min} max={max} disabled={disabled} required /><output>{value}</output></form>
}
it('displays dd/MM/yyyy, emits ISO and retains invalid and partial drafts', () => {
  render(<Field />)
  const input = screen.getByLabelText('Ngày') as HTMLInputElement
  expect(input).toHaveValue('26/11/2026')
  fireEvent.change(input, { target: { value: '31/02/2026' } })
  expect(input).toHaveValue('31/02/2026'); expect(input.checkValidity()).toBe(false)
  fireEvent.change(input, { target: { value: '05/12/2026' } })
  expect(screen.getByRole('status')).toHaveTextContent('2026-12-05')
  fireEvent.change(input, { target: { value: '05/' } })
  expect(input).toHaveValue('05/'); expect(input.checkValidity()).toBe(false)
})
it('accepts leap years, enforces min/max and required clearing', () => {
  render(<Field min="2024-02-01" max="2024-03-01" initial="2024-02-01" />)
  const input = screen.getByLabelText('Ngày') as HTMLInputElement
  fireEvent.change(input, { target: { value: '29/02/2024' } }); expect(input.checkValidity()).toBe(true)
  fireEvent.change(input, { target: { value: '02/03/2024' } }); expect(input.checkValidity()).toBe(false)
  fireEvent.change(input, { target: { value: '' } }); expect(input.checkValidity()).toBe(false)
})
it('resets when externally cleared and supports disabled field', () => {
  const onChange = vi.fn()
  const { rerender } = render(<DateInput aria-label="Ngày" value="2026-11-26" onChange={onChange} />)
  rerender(<DateInput aria-label="Ngày" value="" onChange={onChange} disabled />)
  expect(screen.getByLabelText('Ngày')).toHaveValue('')
  expect(screen.getByRole('button', { name: 'Mở lịch Ngày' })).toBeDisabled()
})
it('opens Vietnamese calendar, selects ISO date and dismisses with Escape', async () => {
  render(<Field />)
  fireEvent.click(screen.getByRole('button', { name: 'Mở lịch' }))
  expect(await screen.findByText('Tháng 11/2026')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '27/11/2026' }))
  expect(screen.getByLabelText('Ngày')).toHaveValue('27/11/2026')
  expect(screen.getByRole('status')).toHaveTextContent('2026-11-27')
  fireEvent.click(screen.getByRole('button', { name: 'Mở lịch' }))
  fireEvent.keyDown(screen.getByRole('button', { name: '28/11/2026' }), { key: 'Escape' })
  expect(screen.queryByText('Tháng 11/2026')).not.toBeInTheDocument()
})
