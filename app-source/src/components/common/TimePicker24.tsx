const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))

interface TimePicker24Props {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/** Bộ chọn giờ/phút do ứng dụng kiểm soát, luôn dùng 00–23 và không phụ thuộc locale thiết bị. */
export default function TimePicker24({ label, value, onChange, disabled = false }: TimePicker24Props) {
  const [hour = '00', minute = '00'] = value.split(':')
  const selectClass =
    'min-w-0 cursor-pointer rounded-lg bg-transparent px-2 py-1 text-center text-sm font-medium text-ink outline-none focus:bg-sage/15'

  return (
    <span className="grid min-h-10 w-full grid-cols-[1fr_auto_1fr] items-center rounded-xl border border-ink/10 bg-white px-1 text-sm transition focus-within:border-sage-dark focus-within:ring-2 focus-within:ring-sage/40">
      <select
        aria-label={`${label} - giờ`}
        value={hour}
        disabled={disabled}
        onChange={(event) => onChange(`${event.target.value}:${minute}`)}
        className={selectClass}
      >
        {HOURS.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <span aria-hidden="true" className="font-semibold text-ink-soft">:</span>
      <select
        aria-label={`${label} - phút`}
        value={minute}
        disabled={disabled}
        onChange={(event) => onChange(`${hour}:${event.target.value}`)}
        className={selectClass}
      >
        {MINUTES.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </span>
  )
}
