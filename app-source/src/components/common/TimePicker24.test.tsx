import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TimePicker24 from './TimePicker24'

describe('TimePicker24', () => {
  it.each(['06:00', '12:00', '13:00', '18:30', '23:00'])(
    'shows %s without a day-period label',
    (value) => {
      const { unmount } = render(<TimePicker24 label="Giờ bắt đầu" value={value} onChange={() => {}} />)
      const [hour, minute] = value.split(':')
      expect(screen.getByLabelText('Giờ bắt đầu - giờ')).toHaveValue(hour)
      expect(screen.getByLabelText('Giờ bắt đầu - phút')).toHaveValue(minute)
      expect(document.body.textContent).not.toMatch(/\b(?:AM|PM|SA|CH)\b/i)
      unmount()
    },
  )

  it('returns a canonical HH:mm value when either part changes', () => {
    const onChange = vi.fn()
    render(<TimePicker24 label="Giờ kết thúc" value="13:30" onChange={onChange} />)

    fireEvent.change(screen.getByLabelText('Giờ kết thúc - giờ'), { target: { value: '18' } })
    expect(onChange).toHaveBeenLastCalledWith('18:30')

    fireEvent.change(screen.getByLabelText('Giờ kết thúc - phút'), { target: { value: '05' } })
    expect(onChange).toHaveBeenLastCalledWith('13:05')
  })
})
