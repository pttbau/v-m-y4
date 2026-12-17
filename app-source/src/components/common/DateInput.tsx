import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type InputHTMLAttributes } from 'react'
import { CalendarDays } from 'lucide-react'
import { vi } from 'date-fns/locale'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { inputClass } from '@/features/wallet/accountMeta'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> & {
  value: string; onChange: (iso: string) => void; min?: string | undefined; max?: string | undefined
}
const display = (iso: string) => iso ? iso.split('-').reverse().join('/') : ''
const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(0); date.setHours(12, 0, 0, 0); date.setFullYear(y!, m! - 1, d!)
  return date
}
const toIso = (date: Date) => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export function parseDateInput(text: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return ''
  const iso = `${match[3]}-${match[2]}-${match[1]}`
  return match[3] !== '0000' && toIso(toDate(iso)) === iso ? iso : ''
}

/** Browser-independent dd/MM/yyyy input. State and API values remain ISO date-only. */
const DateInput = forwardRef<HTMLInputElement, Props>(function DateInput({ value, onChange, min, max, disabled, className, ...props }, ref) {
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => input.current!)
  const [text, setText] = useState(() => display(value))
  const emitted = useRef<string | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const closeCalendar = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault(); event.stopImmediatePropagation(); setOpen(false); input.current?.focus()
    }
    window.addEventListener('keydown', closeCalendar, true)
    return () => window.removeEventListener('keydown', closeCalendar, true)
  }, [open])
  const [month, setMonth] = useState(() => value ? toDate(value) : new Date())
  useEffect(() => {
    if (emitted.current === value) { emitted.current = null; return }
    setText(display(value))
    if (value) setMonth(toDate(value))
  }, [value])
  const parsed = parseDateInput(text)
  const invalid = text !== '' && (!parsed || !!(min && parsed < min) || !!(max && parsed > max))
  useEffect(() => { input.current?.setCustomValidity(invalid ? 'Vui lòng nhập ngày hợp lệ theo dd/mm/yyyy trong khoảng cho phép.' : '') }, [invalid])
  useEffect(() => {
    const form = input.current?.form
    const reset = () => { setText(display(value)); setOpen(false) }
    form?.addEventListener('reset', reset)
    return () => form?.removeEventListener('reset', reset)
  }, [value])
  const commit = (next: string) => { emitted.current = next; onChange(next) }
  return <span className="relative block w-full min-w-0">
    <input {...props} ref={input} type="text" inputMode="numeric" placeholder="dd/mm/yyyy" maxLength={10}
      disabled={disabled} value={text} aria-invalid={invalid || undefined}
      onChange={(event) => {
        const next = event.target.value; setText(next)
        const iso = parseDateInput(next)
        commit(iso && (!min || iso >= min) && (!max || iso <= max) ? iso : '')
        if (iso) setMonth(toDate(iso))
      }} className={`${inputClass} block min-w-0 max-w-full pr-11 ${className ?? ''}`} />
    <Popover open={open} onOpenChange={(next) => { if (!input.current?.matches(':disabled')) { setOpen(next); if (next && value) setMonth(toDate(value)) } }}>
      <PopoverTrigger asChild><button type="button" disabled={disabled} aria-label={`Mở lịch${props['aria-label'] ? ` ${props['aria-label']}` : ''}`}
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-soft hover:bg-sage/20 disabled:opacity-40"><CalendarDays className="h-4 w-4" /></button></PopoverTrigger>
      <PopoverContent align="end" side="bottom" collisionPadding={16} style={{ backgroundColor: '#fffdf8', animation: 'none' }} className="z-[60] w-auto max-w-[calc(100vw-2rem)] p-0" onEscapeKeyDown={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(false); input.current?.focus() }}>
        <Calendar mode="single" locale={vi} weekStartsOn={1} month={month} onMonthChange={setMonth}
          selected={value ? toDate(value) : undefined}
          disabled={(date) => !!disabled || !!(min && toIso(date) < min) || !!(max && toIso(date) > max)}
          formatters={{ formatMonthDropdown: (date) => `Tháng ${date.getMonth() + 1}`, formatCaption: (date) => `Tháng ${date.getMonth() + 1}/${date.getFullYear()}` }}
          labels={{ labelDayButton: (date) => display(toIso(date)), labelNext: () => 'Tháng sau', labelPrevious: () => 'Tháng trước' }}
          onSelect={(date) => { if (date) { const iso = toIso(date); setText(display(iso)); commit(iso); setOpen(false); input.current?.focus() } }} />
      </PopoverContent>
    </Popover>
  </span>
})
export default DateInput
