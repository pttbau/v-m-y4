import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AddShiftModal from './AddShiftModal'
import { SHIFT_STORAGE_KEY, type WorkShift } from './shiftStorage'

const existing: WorkShift = {
  id: 'shift-1',
  date: '2026-11-23',
  start: '08:00',
  end: '12:00',
  breakMinutes: 0,
  place: 'Quán Mây',
  hourlyRate: 30_000,
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([existing]))
})

const changeTime = (label: string, value: string) => {
  const [hour, minute] = value.split(':')
  fireEvent.change(screen.getByLabelText(`${label} - giờ`), { target: { value: hour } })
  fireEvent.change(screen.getByLabelText(`${label} - phút`), { target: { value: minute } })
}

describe('AddShiftModal overlap confirmation', () => {
  it('only stores an overlapping shift after active confirmation', async () => {
    const onClose = vi.fn()
    const onSaved = vi.fn()
    render(<AddShiftModal open onClose={onClose} onSaved={onSaved} />)
    fireEvent.click(screen.getByLabelText('Tự chia lương 25k / 35k'))

    fireEvent.change(screen.getByLabelText('Ngày làm'), { target: { value: existing.date.split('-').reverse().join('/') } })
    changeTime('Giờ bắt đầu', '10:00')
    changeTime('Giờ kết thúc', '14:00')
    fireEvent.change(screen.getByLabelText('Nghỉ giữa ca (phút)'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Lương theo giờ (VND)'), { target: { value: '40000' } })
    fireEvent.change(screen.getByLabelText('Nơi làm (không bắt buộc)'), { target: { value: 'Tiệm Mây' } })

    fireEvent.click(screen.getByRole('button', { name: 'Lưu ca làm' }))
    expect(await screen.findByText('Ca làm bị trùng giờ')).toBeInTheDocument()
    expect(screen.getByText('Quán Mây')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }))
    expect(screen.getByRole('button', { name: 'Lưu ca làm' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Lưu ca làm' }))
    const confirmButton = await screen.findByRole('button', { name: 'Vẫn lưu ca' })
    const confirmForm = confirmButton.closest('form')
    expect(confirmForm).not.toBeNull()
    for (let index = 0; index < 10; index += 1) {
      fireEvent.submit(confirmForm!)
    }

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(2)
    })
    expect(onSaved).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('does not compare an edited shift with itself', async () => {
    const onClose = vi.fn()
    const onSaved = vi.fn()
    render(<AddShiftModal open shift={existing} onClose={onClose} onSaved={onSaved} />)

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    expect(screen.queryByText('Ca làm bị trùng giờ')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(1)
  })

  it('stores one non-overlapping shift for repeated direct form submits', async () => {
    const onClose = vi.fn()
    const onSaved = vi.fn()
    render(<AddShiftModal open onClose={onClose} onSaved={onSaved} defaultDate="2026-11-24" />)
    fireEvent.click(screen.getByLabelText('Tự chia lương 25k / 35k'))

    fireEvent.change(screen.getByLabelText('Lương theo giờ (VND)'), { target: { value: '30000' } })
    const submitButton = screen.getByRole('button', { name: 'Lưu ca làm' })
    const form = submitButton.closest('form')
    expect(form).not.toBeNull()
    for (let index = 0; index < 10; index += 1) {
      fireEvent.submit(form!)
    }

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(2)
    })
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it('stores the selected 24-hour values without changing their representation', async () => {
    render(<AddShiftModal open onClose={() => {}} onSaved={() => {}} defaultDate="2026-11-24" />)
    fireEvent.click(screen.getByLabelText('Tự chia lương 25k / 35k'))
    changeTime('Giờ bắt đầu', '18:30')
    changeTime('Giờ kết thúc', '23:00')
    fireEvent.change(screen.getByLabelText('Lương theo giờ (VND)'), { target: { value: '30000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ca làm' }))

    await waitFor(() => {
      const shifts = JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]') as WorkShift[]
      expect(shifts).toEqual(expect.arrayContaining([
        expect.objectContaining({ start: '18:30', end: '23:00' }),
      ]))
    })
  })

  it('updates an existing shift with exact 24-hour values', async () => {
    render(<AddShiftModal open shift={existing} onClose={() => {}} onSaved={() => {}} />)
    changeTime('Giờ bắt đầu', '06:00')
    changeTime('Giờ kết thúc', '13:30')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => {
      const [updated] = JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]') as WorkShift[]
      expect(updated).toMatchObject({ id: existing.id, start: '06:00', end: '13:30' })
    })
  })
})

it('automatically splits a NEW overnight shift and retains manual split controls', async()=>{
 localStorage.clear()
 render(<AddShiftModal open onClose={()=>{}} onSaved={()=>{}} defaultDate="2026-12-03" />)
 expect(screen.getByLabelText('Tự chia lương 25k / 35k')).toBeChecked()
 changeTime('Giờ bắt đầu','19:00');changeTime('Giờ kết thúc','02:00')
 fireEvent.click(screen.getByRole('button',{name:'Lưu ca làm'}))
 await waitFor(()=>expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY)??'[]')).toHaveLength(1))
 const saved=JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY)!)[0]
 expect(saved.segments).toEqual([{start:'19:00',end:'22:00',hourlyRate:25000,breakMinutes:0},{start:'22:00',end:'02:00',hourlyRate:35000,breakMinutes:0}])
})

it('saves study as non-salary without altering original schedule', async () => {
  render(<AddShiftModal open onClose={() => {}} onSaved={() => {}} defaultDate="2026-11-25" />)
  fireEvent.change(screen.getByLabelText('Loại lịch'), { target: { value: 'study' } })
  expect(screen.getByText(/Không tính lương. Lịch này/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Lưu ca làm/ }))
  await waitFor(() => expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY)!).some((s: WorkShift) => s.kind === 'study')).toBe(true))
})
