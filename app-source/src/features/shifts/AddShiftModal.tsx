import { kindLabels, scheduleKind, type ScheduleKind } from './shiftKind'
import FreeSlotsPanel from './FreeSlotsPanel'
import { newShiftDefaults } from './newShiftDefaults'
import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { AlertTriangle, CalendarPlus, Clock3, Pencil, Plus, Trash2, X } from 'lucide-react'
import TimePicker24 from '@/components/common/TimePicker24'
import { Button } from '@/components/ui/button'
import ConfirmModal from '@/features/income/ConfirmModal'
import { useSubmitLock } from '@/hooks/useSubmitLock'
import { formatClockTime } from '@/lib/format'
import { vietnamIsoDate } from '@/lib/vietnamTime'
import { formatMoney } from '@/features/wallet/walletLogic'
import {
  formatMinutes,
  segmentPay,
  segmentWorkedMinutes,
  shiftPay,
  validatePaySegments,
  type PayRateSegment,
} from './shiftPay'
import { clockMinutes, shiftDurationMinutes } from './shiftTime'
import { useShifts, type ShiftInput, type WorkShift } from './useShifts'

interface AddShiftModalProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  /** Có giá trị = chế độ sửa ca này (dùng ở Lịch làm). Không truyền = thêm ca mới như cũ. */
  shift?: WorkShift | undefined
  /** Ngày điền sẵn khi thêm ca từ một ngày trên lịch. */
  defaultDate?: string | undefined
  defaultStart?: string | undefined
  defaultEnd?: string | undefined
  defaultKind?: ScheduleKind | undefined
}

const inputClass =
  'w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm outline-none transition focus:border-sage-dark focus:ring-2 focus:ring-sage/40'

interface SegmentDraft {
  start: string
  end: string
  hourlyRate: string
  breakMinutes: number
}

const moneyValue = (value: string) => Number(value.replace(/[^\d]/g, ''))
const clockAt = (start: string, offset: number) => {
  const minutes = (clockMinutes(start) + offset) % (24 * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export default function AddShiftModal({ open, onClose, onSaved, shift, defaultDate, defaultStart, defaultEnd, defaultKind }: AddShiftModalProps) {
  const today = vietnamIsoDate()
  const editing = shift !== undefined
  const [automaticPay, setAutomaticPay] = useState(!editing)
  const [kind, setKind] = useState<ScheduleKind>(shift ? scheduleKind(shift) : defaultKind ?? 'work')
  const [date, setDate] = useState(shift?.date ?? defaultDate ?? today)
  const [start, setStart] = useState(shift ? shift.start.slice(0, 5) : defaultStart ?? '08:00')
  const [end, setEnd] = useState(shift ? shift.end.slice(0, 5) : defaultEnd ?? '17:00')
  const [breakMinutes, setBreakMinutes] = useState(shift ? shift.breakMinutes : 0)
  const [place, setPlace] = useState(shift?.place ?? '')
  const [hourlyRate, setHourlyRate] = useState(shift ? String(shift.hourlyRate) : '')
  const [splitPay, setSplitPay] = useState(Boolean(shift?.segments?.length))
  const [segments, setSegments] = useState<SegmentDraft[]>(
    shift?.segments?.map((segment) => ({
      ...segment,
      hourlyRate: String(segment.hourlyRate),
    })) ?? [],
  )
  const { addShift, updateShift, shifts: scheduledShifts, error: scheduleError } = useShifts()
  const { submitting: saving, run } = useSubmitLock()
  const [error, setError] = useState<string | null>(null)
  const [overlapWarning, setOverlapWarning] = useState<{
    input: ShiftInput
    shifts: WorkShift[]
  } | null>(null)

  if (!open) return null

  const segmentBreakTotal = segments.reduce((total, segment) => total + (Math.max(0, Math.round(segment.breakMinutes)) || 0), 0)

  const changeStart = (value: string) => {
    setStart(value)
    if (splitPay) setSegments((current) => current.map((segment, index) => index === 0 ? { ...segment, start: value } : segment))
  }

  const changeEnd = (value: string) => {
    setEnd(value)
    if (splitPay) setSegments((current) => current.map((segment, index) => index === current.length - 1 ? { ...segment, end: value } : segment))
  }

  const toggleSplitPay = (enabled: boolean) => {
    setSplitPay(enabled)
    if (enabled && segments.length === 0) {
      setSegments([{
        start,
        end,
        hourlyRate,
        breakMinutes,
      }])
    }
    if (!enabled && segments.length > 0) {
      setHourlyRate(segments[0]!.hourlyRate)
      setBreakMinutes(segmentBreakTotal)
    }
    setError(null)
  }

  const updateSegment = (index: number, patch: Partial<SegmentDraft>) => {
    setSegments((current) => current.map((segment, currentIndex) => {
      if (currentIndex === index) return { ...segment, ...patch }
      if (patch.end !== undefined && currentIndex === index + 1) return { ...segment, start: patch.end }
      return segment
    }))
  }

  const addSegment = () => {
    setSegments((current) => {
      const last = current.at(-1)
      if (!last) return current
      const duration = shiftDurationMinutes(last.start, last.end)
      if (duration < 2) return current
      const boundary = clockAt(last.start, Math.floor(duration / 2))
      return [
        ...current.slice(0, -1),
        { ...last, end: boundary },
        { start: boundary, end: last.end, hourlyRate: last.hourlyRate, breakMinutes: 0 },
      ]
    })
  }

  const removeSegment = (index: number) => {
    setSegments((current) => {
      if (current.length <= 1) return current
      if (index === 0) {
        return [{ ...current[1]!, start: current[0]!.start }, ...current.slice(2)]
      }
      return current
        .filter((_, currentIndex) => currentIndex !== index)
        .map((segment, currentIndex) =>
          currentIndex === index - 1 ? { ...segment, end: current[index]!.end } : segment)
    })
  }

  const save = async (
    input: ShiftInput,
    confirmedOverlaps?: readonly WorkShift[],
  ): Promise<string | null> => {
    let overlaps: WorkShift[] = []
    const result = await run(async () => {
      const mutation = shift
        ? await updateShift(shift.id, input, confirmedOverlaps)
        : await addShift(input, confirmedOverlaps)
      overlaps = mutation.overlaps
      if (mutation.error) return 'Không lưu được lịch: ' + mutation.error
      if (!mutation.saved) return 'overlap'
      return null
    })
    if (!result.started) return null
    if (result.error === 'overlap') {
      setOverlapWarning({ input, shifts: overlaps })
      return confirmedOverlaps
        ? 'Danh sách ca trùng đã thay đổi ở một tab khác. Vui lòng kiểm tra lại trước khi xác nhận.'
        : null
    }
    if (result.error) return result.error
    onSaved()
    onClose()
    return null
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!date) return setError(kind === 'personal' ? 'Vui lòng chọn ngày diễn ra.' : 'Vui lòng chọn ngày làm.')
    const duration = shiftDurationMinutes(start, end)
    if (duration <= 0) return setError('Khoảng thời gian phải có thời lượng lớn hơn 0 phút.')

    const parsedSegments: PayRateSegment[] | undefined = !automaticPay && splitPay
      ? segments.map((segment) => ({
          start: segment.start,
          end: segment.end,
          hourlyRate: moneyValue(segment.hourlyRate),
          breakMinutes: Math.max(0, Math.round(segment.breakMinutes) || 0),
        }))
      : undefined
    const normalizedBreak = automaticPay ? 0 : splitPay ? segmentBreakTotal : Math.max(0, Math.round(breakMinutes) || 0)
    if (kind === 'work' && normalizedBreak >= duration) return setError('Thời gian nghỉ phải ngắn hơn thời gian ca làm.')
    if (kind === 'work' && parsedSegments) {
      const segmentIssue = validatePaySegments({ start, end, breakMinutes: normalizedBreak }, parsedSegments)
      if (segmentIssue) return setError(segmentIssue)
    }

    const rate = automaticPay ? newShiftDefaults(start,end).hourlyRate : parsedSegments?.[0]?.hourlyRate ?? moneyValue(hourlyRate)
    if (kind === 'work' && (!rate || rate <= 0)) return setError('Vui lòng nhập lương theo giờ (số dương).')

    const defaultPay = automaticPay && !editing ? newShiftDefaults(start, end) : null
    const input: ShiftInput = {
      kind,
      date,
      start,
      end,
      breakMinutes: normalizedBreak,
      place: place.trim(),
      hourlyRate: rate,
      segments: parsedSegments,
      ...(defaultPay ?? {}),
      ...(kind !== 'work' ? { hourlyRate: shift?.hourlyRate ?? 1, breakMinutes: shift?.breakMinutes ?? 0, segments: shift?.segments } : {}),
    }
    const saveError = await save(input)
    if (saveError) setError(saveError)
  }

  if (overlapWarning) {
    const firstOverlap = overlapWarning.shifts[0]!
    const dateLabel = firstOverlap.date.split('-').reverse().join('/')
    return (
      <ConfirmModal
        title="Lịch bị trùng giờ"
        icon={AlertTriangle}
        tint="butter"
        confirmLabel="Vẫn lưu lịch"
        cancelLabel="Kiểm tra lại"
        submitting={saving}
        submittingLabel="Đang lưu…"
        onClose={() => setOverlapWarning(null)}
        onConfirm={() => save(overlapWarning.input, overlapWarning.shifts)}
      >
        <div className="space-y-4 text-sm text-ink-soft">
          <div className="rounded-2xl border border-butter-dark/20 bg-butter/35 p-4">
            <p className="font-medium text-ink">Khoảng thời gian này đang trùng với một mục lịch đã được ghi nhận.</p>
            <p className="mt-2 leading-relaxed">
              Hãy kiểm tra lại để tránh ghi nhận trùng lịch.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white/70 p-4">
            <p className="font-semibold text-ink">{firstOverlap.place || 'Lịch chưa đặt tên'}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <span>Ngày {dateLabel}</span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-4 w-4" />
                {formatClockTime(firstOverlap.start)}–{formatClockTime(firstOverlap.end)}
              </span>
            </div>
            {overlapWarning.shifts.length > 1 && (
              <p className="mt-2 text-xs">
                Và {overlapWarning.shifts.length - 1} ca khác cũng trùng thời gian.
              </p>
            )}
          </div>
        </div>
      </ConfirmModal>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button aria-label="Đóng" onClick={onClose} className="absolute inset-0 bg-ink/30 backdrop-blur-sm" />
      <form
        onSubmit={handleSubmit}
        role="dialog" aria-modal="true" aria-label={kind === 'personal' ? 'Thêm việc cá nhân hoặc sự kiện' : 'Thêm ca làm'} className={`relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-3xl border border-blush-dark/15 bg-cream p-4 shadow-soft sm:p-6 ${kind === 'personal' ? 'max-w-3xl' : splitPay ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky text-sky-dark">
              {editing ? <Pencil className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />}
            </span>
            {editing ? (kind === 'personal' ? 'Sửa lịch cá nhân' : 'Sửa ca làm') : (kind === 'personal' ? 'Thêm việc cá nhân / sự kiện' : 'Thêm ca làm')}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-ink-soft transition hover:bg-ink/5 hover:text-ink" aria-label="Đóng biểu mẫu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          {defaultKind !== 'personal' && <label className="block">Loại lịch<select aria-label="Loại lịch" className={inputClass} value={kind} onChange={e => setKind(e.target.value as ScheduleKind)}>{Object.entries(kindLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
          {kind !== 'work' && <p className="rounded-xl bg-sage/20 p-3">Không tính lương. Lịch này vẫn chiếm thời gian bận.</p>}
          <label className="block" htmlFor="date-shifts-AddShiftModal-1">
            <span className="mb-1 block font-medium">{kind === 'personal' ? 'Ngày diễn ra' : 'Ngày làm'}</span>
            <DateInput id="date-shifts-AddShiftModal-1" value={date} onChange={(value) => setDate(value)} className={inputClass} required />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block font-medium">Giờ bắt đầu</span>
              <TimePicker24 label="Giờ bắt đầu" value={start} onChange={changeStart} />
            </label>
            <label className="block">
              <span className="mb-1 block font-medium">Giờ kết thúc</span>
              <TimePicker24 label="Giờ kết thúc" value={end} onChange={changeEnd} />
            </label>
          </div>

          <FreeSlotsPanel
            date={date}
            shifts={scheduledShifts}
            error={scheduleError}
            actionLabel="Chọn khoảng này"
            slotActionLabel={kind === 'personal' ? 'Điền thời gian này' : 'Dùng giờ này'}
            slotHeading={kind === 'personal' ? 'Chọn khoảng rảnh cho việc cá nhân / sự kiện' : 'Chọn khoảng rảnh để thêm ca'}
            onSelectSlot={(slotDate, slotStart, slotEnd) => {
              setDate(slotDate)
              setStart(slotStart)
              setEnd(slotEnd)
              setError(null)
            }}
          />


          {kind === 'work' && !editing && <div className="rounded-2xl border border-sage-dark/20 bg-sage/15 p-3">
            <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={automaticPay} onChange={(event) => {
              const enabled=event.target.checked
              if (!enabled && shiftDurationMinutes(start,end)>0) {
                const pay=newShiftDefaults(start,end)
                setHourlyRate(String(pay.hourlyRate));setBreakMinutes(0)
                setSplitPay(!!pay.segments?.length)
                setSegments(pay.segments?.map(segment=>({...segment,hourlyRate:String(segment.hourlyRate)}))??[])
              }
              setAutomaticPay(enabled)
            }} />Tự chia lương 25k / 35k</label>
            <p className="mt-1 text-xs">Trước22h:25.000đ/giờ; từ22h đến hết ca:35.000đ/giờ. Nghỉ mặc định0. Bỏ chọn để tự chỉnh lương và chia khoảng.</p>
            {automaticPay && shiftDurationMinutes(start,end)>0 && <p role="status" className="mt-2 font-medium">Dự kiến {formatMoney(shiftPay({start,end,...newShiftDefaults(start,end)}))}</p>}
          </div>}
          <fieldset hidden={kind !== 'work'} disabled={kind !== 'work' || automaticPay} className={automaticPay ? 'space-y-3 opacity-50' : 'space-y-3'}>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-ink/5 bg-white/60 p-3">
            <div>
              <p className="font-medium">Chia mức lương trong ca</p>
              <p className="text-xs text-ink-soft">Dùng khi các khoảng giờ có mức lương khác nhau.</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={splitPay ? 'default' : 'outline'}
              role="switch"
              aria-checked={splitPay}
              aria-label="Chia mức lương trong ca"
              onClick={() => toggleSplitPay(!splitPay)}
            >
              {splitPay ? 'Đang bật' : 'Bật'}
            </Button>
          </div>

          {splitPay ? (
            <div className="space-y-3 rounded-2xl border border-sky-dark/15 bg-sky/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">Các khoảng lương</p>
                  <p className="text-xs text-ink-soft">Nghỉ được khai báo đúng tại khoảng phát sinh.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addSegment}>
                  <Plus /> Thêm khoảng
                </Button>
              </div>
              {segments.map((segment, index) => {
                const segmentRate = moneyValue(segment.hourlyRate)
                const parsedSegment = {
                  ...segment,
                  hourlyRate: segmentRate,
                  breakMinutes: Math.max(0, segment.breakMinutes) || 0,
                }
                return (
                  <div key={index} className="space-y-2 rounded-2xl border border-ink/5 bg-white/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">Khoảng {index + 1}</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Xoá khoảng lương ${index + 1}`}
                        disabled={segments.length <= 1}
                        onClick={() => removeSegment(index)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium">Bắt đầu</span>
                        <TimePicker24
                          label={`Khoảng ${index + 1} bắt đầu`}
                          value={segment.start}
                          onChange={() => {}}
                          disabled
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium">Kết thúc</span>
                        <TimePicker24
                          label={`Khoảng ${index + 1} kết thúc`}
                          value={segment.end}
                          onChange={(value) => updateSegment(index, { end: value })}
                          disabled={index === segments.length - 1}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium">Lương/giờ (VND)</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={segment.hourlyRate}
                          onChange={(event) => updateSegment(index, { hourlyRate: event.target.value })}
                          className={inputClass}
                          aria-label={`Khoảng ${index + 1} lương theo giờ`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium">Nghỉ (phút)</span>
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={segment.breakMinutes}
                          onChange={(event) => updateSegment(index, { breakMinutes: Number(event.target.value) })}
                          className={inputClass}
                          aria-label={`Khoảng ${index + 1} nghỉ phút`}
                        />
                      </label>
                    </div>
                    <p className="text-xs text-ink-soft">
                      {formatMinutes(segmentWorkedMinutes(parsedSegment))} · {formatMoney(segmentPay(parsedSegment))}
                    </p>
                  </div>
                )
              })}
              <div className="flex justify-between gap-3 border-t border-sky-dark/10 pt-2 text-sm">
                <span className="text-ink-soft">Tổng nghỉ: {segmentBreakTotal} phút</span>
                <strong>
                  Dự kiến {formatMoney(shiftPay({
                    start,
                    end,
                    breakMinutes: segmentBreakTotal,
                    hourlyRate: moneyValue(segments[0]?.hourlyRate ?? ''),
                    segments: segments.map((segment) => ({
                      ...segment,
                      hourlyRate: moneyValue(segment.hourlyRate),
                    })),
                  }))}
                </strong>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block font-medium">Nghỉ giữa ca (phút)</span>
                <input
                  type="number" min={0} step={5} value={breakMinutes}
                  onChange={(e) => setBreakMinutes(Number(e.target.value))}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium">Lương theo giờ (VND)</span>
                <input
                  type="text" inputMode="numeric" placeholder="25.000" value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className={inputClass} required
                />
              </label>
            </div>
          )}

          </fieldset>
          <label className="block">
            <span className="mb-1 block font-medium">{kind === 'personal' ? 'Tên việc / sự kiện' : 'Nơi làm'} (không bắt buộc)</span>
            <input
              type="text" placeholder={kind === 'personal' ? 'VD: Làm bài tập, đi chơi, hẹn gặp…' : 'VD: Study space'} value={place}
              onChange={(e) => setPlace(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        {error && <p className="mt-3 rounded-xl bg-blush/40 px-3 py-2 text-sm text-blush-dark">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink">
            Huỷ
          </button>
          <button
            type="submit" disabled={saving}
            className="rounded-xl bg-sage-dark px-4 py-2 text-sm font-medium text-cream shadow-soft transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : kind === 'personal' ? 'Lưu sự kiện' : 'Lưu ca làm'}
          </button>
        </div>
      </form>
    </div>
  )
}
