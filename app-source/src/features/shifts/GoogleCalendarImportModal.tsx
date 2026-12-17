import { newShiftDefaults } from './newShiftDefaults'
import { kindLabels } from './shiftKind'
import DateInput from '@/components/common/DateInput'
import { useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarSearch,
  CheckCircle2,
  CheckSquare2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { useGoogleCalendar } from '@/features/google-calendar/GoogleCalendarProvider'
import {
  buildGoogleEventPreview,
  canUpdateImportedShift,
  googleDraftChanged,
  importedShiftFor,
  type GoogleEventDraft,
} from '@/features/google-calendar/googleEventMapping'
import Modal from '@/features/wallet/Modal'
import { formatDate, ghostBtn, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { formatClockTime } from '@/lib/format'
import { vietnamIsoDate } from '@/lib/vietnamTime'
import { useShifts, type ShiftInput, type WorkShift } from './useShifts'

type Step = 'range' | 'preview' | 'done'

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}


export default function GoogleCalendarImportModal({ onClose }: { onClose: () => void }) {
  const google = useGoogleCalendar()
  const { shifts, addShift, updateShift } = useShifts()
  const today = vietnamIsoDate()
  const [step, setStep] = useState<Step>('range')
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(addDays(today, 30))
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [batches, setBatches] = useState<Awaited<ReturnType<typeof google.fetchEvents>>>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [savedCount, setSavedCount] = useState(0)

  const preview = useMemo(
    () => buildGoogleEventPreview(batches, shifts, from, to),
    [batches, from, shifts, to],
  )

  const statusFor = (draft: GoogleEventDraft) => {
    const existing = importedShiftFor(draft, shifts)
    if (!existing) return { kind: 'new' as const, existing: null, selectable: true }
    if (!googleDraftChanged(draft, existing)) {
      return { kind: 'duplicate' as const, existing, selectable: false }
    }
    return {
      kind: 'changed' as const,
      existing,
      selectable: canUpdateImportedShift(draft, existing),
    }
  }

  const loadPreview = async (event: FormEvent) => {
    event.preventDefault()
    if (step !== 'range') return
    if (!from || !to) return setError('Vui lòng chọn đầy đủ khoảng thời gian.')
    if (from > to) return setError('Ngày kết thúc phải từ ngày bắt đầu trở đi.')
    if (google.status !== 'connected') return setError('Vui lòng kết nối Google Calendar trước.')
    if (google.selectedCalendarIds.length === 0) return setError('Vui lòng chọn ít nhất một lịch Google.')
    setLoading(true)
    setError(null)
    try {
      const result = await google.fetchEvents(from, to)
      const nextPreview = buildGoogleEventPreview(result, shifts, from, to)
      setBatches(result)
      setSelected(
        new Set(
          nextPreview.drafts
            .filter((draft) => {
              const existing = importedShiftFor(draft, shifts)
              return !existing || (googleDraftChanged(draft, existing) && canUpdateImportedShift(draft, existing))
            })
            .map((draft) => draft.key),
        ),
      )
      setStep('preview')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Không thể tải sự kiện Google Calendar.')
    } finally {
      setLoading(false)
    }
  }

  const toggle = (key: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const selectedDrafts = preview.drafts.filter((draft) => selected.has(draft.key))
  const selectedNewCount = selectedDrafts.filter((draft) => !importedShiftFor(draft, shifts)).length

  const saveWithOverlap = async (
    mode: 'add' | 'update',
    input: ShiftInput,
    existing?: WorkShift,
  ) => {
    const first = mode === 'add'
      ? await addShift(input)
      : await updateShift(existing!.id, input)
    if (first.error) throw new Error(first.error)
    if (first.saved) return
    const confirmed = mode === 'add'
      ? await addShift(input, first.overlaps)
      : await updateShift(existing!.id, input, first.overlaps)
    if (confirmed.error || !confirmed.saved) {
      throw new Error(confirmed.error || 'Danh sách ca trùng đã thay đổi. Vui lòng thử lại.')
    }
  }

  const importSelected = async () => {
    if (selectedDrafts.length === 0) return
    setSaving(true)
    setError(null)
    let completed = 0
    try {
      for (const draft of selectedDrafts) {
        const existing = importedShiftFor(draft, shifts)
        const source = {
          type: 'google-calendar' as const,
          eventId: draft.event.id,
          calendarId: draft.calendar.id,
          eventUpdatedAt: draft.event.updated ?? '',
          eventFingerprint: draft.fingerprint,
        }
        if (existing) {
          if (!canUpdateImportedShift(draft, existing)) {
            throw new Error(`Ca “${draft.place}” có chia mức lương hoặc thời gian nghỉ không còn phù hợp; hãy sửa thủ công.`)
          }
          await saveWithOverlap('update', {
            kind: existing.kind ?? draft.kind ?? 'unclassified',
            date: draft.date,
            start: draft.start,
            end: draft.end,
            breakMinutes: existing.breakMinutes,
            place: draft.place,
            hourlyRate: existing.hourlyRate,
            segments: existing.segments,
            source,
          }, existing)
        } else {
          await saveWithOverlap('add', {
            kind: draft.kind ?? 'unclassified',
            date: draft.date,
            start: draft.start,
            end: draft.end,
            place: draft.place,
            ...newShiftDefaults(draft.start,draft.end),
            source,
          })
        }
        completed += 1
      }
      setSavedCount(completed)
      setStep('done')
    } catch (issue) {
      setError(
        `${completed > 0 ? `Đã lưu ${completed} ca trước khi gặp lỗi. ` : ''}${
          issue instanceof Error ? issue.message : 'Không thể nhập sự kiện.'
        }`,
      )
    } finally {
      setSaving(false)
    }
  }

  const connect = async () => {
    setLoading(true)
    setError(null)
    const connected = await google.connect()
    if (!connected) setError(google.error || 'Không thể kết nối Google Calendar.')
    setLoading(false)
  }

  return (
    <Modal
      title={
        step === 'range'
          ? 'Nhập từ Google Calendar'
          : step === 'preview'
            ? 'Xem trước sự kiện'
            : 'Đã nhập sự kiện'
      }
      icon={step === 'range' ? CalendarSearch : step === 'preview' ? CheckSquare2 : CheckCircle2}
      tint={step === 'done' ? 'sage' : 'lavender'}
      onClose={onClose}
      onSubmit={loadPreview}
      footer={
        step === 'range' ? (
          <>
            <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
            {google.status === 'connected' ? (
              <button type="submit" disabled={loading} className={primaryBtn}>
                {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CalendarSearch className="h-4 w-4" />}
                {loading ? 'Đang tải…' : 'Xem trước sự kiện'}
              </button>
            ) : (
              <button type="button" onClick={() => void connect()} disabled={loading} className={primaryBtn}>
                {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CalendarSearch className="h-4 w-4" />}
                {loading ? 'Đang kết nối…' : 'Kết nối Google'}
              </button>
            )}
          </>
        ) : step === 'preview' ? (
          <>
            <button type="button" onClick={() => setStep('range')} disabled={saving} className={ghostBtn}>
              <ArrowLeft className="mr-1 inline h-4 w-4" /> Chọn lại
            </button>
            <button
              type="button"
              onClick={() => void importSelected()}
              disabled={saving || selectedDrafts.length === 0}
              className={primaryBtn}
            >
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckSquare2 className="h-4 w-4" />}
              {saving ? 'Đang nhập…' : `Xác nhận ${selectedDrafts.length} sự kiện`}
            </button>
          </>
        ) : (
          <button type="button" onClick={onClose} className={primaryBtn}>Đóng</button>
        )
      }
    >
      {step === 'range' && (
        <>
          <p className="leading-relaxed text-ink-soft">
            Chọn khoảng thời gian cần lấy. Bạn sẽ xem và chọn từng sự kiện trước khi dữ liệu được ghi.
          </p>
          {google.status === 'connected' ? (
            <div className="rounded-2xl bg-sage/20 px-4 py-3 text-sage-dark">
              <p className="font-medium">Đã kết nối Google Calendar</p>
              <p className="mt-0.5 text-xs">
                Sẽ đọc {google.selectedCalendarIds.length} lịch đã chọn trong Cài đặt.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-butter/40 px-4 py-3 text-butter-dark">
              <p className="font-medium">Chưa kết nối Google Calendar</p>
              <p className="mt-0.5 text-xs">Kết nối để tải sự kiện thật từ tài khoản Google của bạn.</p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block" htmlFor="date-shifts-GoogleCalendarImportModal-1">
              <span className="mb-1 block font-medium">Từ ngày</span>
              <DateInput id="date-shifts-GoogleCalendarImportModal-1" value={from} onChange={(value) => setFrom(value)} className={inputClass} required />
            </label>
            <label className="block" htmlFor="date-shifts-GoogleCalendarImportModal-2">
              <span className="mb-1 block font-medium">Đến ngày</span>
              <DateInput id="date-shifts-GoogleCalendarImportModal-2" value={to} onChange={(value) => setTo(value)} className={inputClass} required />
            </label>
          </div>
        </>
      )}

      {step === 'preview' && (
        <>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-ink/5 bg-white/60 px-3 py-2">
            <label className="flex items-center gap-2 text-ink-soft">
              <input
                type="checkbox"
                checked={
                  preview.drafts.some((draft) => statusFor(draft).selectable) &&
                  preview.drafts.filter((draft) => statusFor(draft).selectable).every((draft) => selected.has(draft.key))
                }
                onChange={(event) => {
                  const selectable = preview.drafts.filter((draft) => statusFor(draft).selectable)
                  setSelected(event.target.checked ? new Set(selectable.map((draft) => draft.key)) : new Set())
                }}
                className="h-4 w-4 rounded border-ink/20 accent-sage-dark"
              />
              Chọn tất cả có thể nhập
            </label>
            <span className="text-xs text-ink-soft">Đã chọn {selectedDrafts.length}</span>
          </div>

          <p className="rounded-xl bg-cream/80 p-3 text-sm text-ink-soft">Chỉ sự kiện loại Công việc được tính lương. Sự kiện chưa phân loại, Lịch học và Cá nhân không tạo lương dự kiến. Có thể chọn loại theo lịch trong Cài đặt; cập nhật giữ phân loại đã lưu của từng bản ghi.</p>
          {selectedNewCount > 0 && <p className="rounded-xl bg-butter/25 p-3">Ca mới:25.000đ/giờ trước22h,35.000đ/giờ từ22h đến hết ca,nghỉ0. Có thể chỉnh chia mức thủ công sau khi nhập.</p>}

          {preview.drafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink/10 px-5 py-8 text-center">
              <CalendarSearch className="mx-auto h-6 w-6 text-ink-soft" />
              <p className="mt-2 font-medium">Không có sự kiện có giờ trong khoảng đã chọn</p>
              <p className="mt-1 text-xs text-ink-soft">Không có ca nào được tạo.</p>
            </div>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {preview.drafts.map((draft) => {
                const status = statusFor(draft)
                const checked = selected.has(draft.key)
                return (
                  <li key={draft.key}>
                    <label
                      className={`flex gap-3 rounded-2xl border p-3 ${
                        status.selectable
                          ? 'cursor-pointer border-ink/5 bg-white/70'
                          : 'cursor-not-allowed border-ink/5 bg-ink/[0.025] opacity-70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!status.selectable}
                        onChange={() => toggle(draft.key)}
                        className="mt-1 h-4 w-4 rounded border-ink/20 accent-sage-dark"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{draft.event.summary || 'Sự kiện không tên'}</span>
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
                          <span>{formatDate(draft.date)}</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="h-3 w-3" />
                            {formatClockTime(draft.start)}–{formatClockTime(draft.end)}
                          </span>
                          <span>{draft.calendar.summary}</span>
                          <span>{kindLabels[status.existing?.kind ?? draft.kind ?? 'unclassified']}</span>
                        </span>
                        <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          status.kind === 'new'
                            ? 'bg-sky text-sky-dark'
                            : status.kind === 'changed'
                              ? 'bg-butter/60 text-butter-dark'
                              : 'bg-sage/25 text-sage-dark'
                        }`}>
                          {status.kind === 'new'
                            ? 'Sự kiện mới'
                            : status.kind === 'changed'
                              ? status.selectable
                                ? 'Google đã thay đổi · chọn để cập nhật'
                                : 'Đã thay đổi · cần sửa thủ công'
                              : 'Đã nhập · không thay đổi'}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}

          {preview.deleted.length > 0 && (
            <div className="rounded-2xl border border-blush-dark/15 bg-blush/25 p-3">
              <p className="flex items-center gap-2 font-medium text-blush-dark">
                <ShieldAlert className="h-4 w-4" />
                {preview.deleted.length} sự kiện đã bị xoá hoặc không còn trong Google
              </p>
              <ul className="mt-2 space-y-1 text-xs text-ink-soft">
                {preview.deleted.slice(0, 5).map(({ shift, calendarName }) => (
                  <li key={shift.id}>
                    {formatDate(shift.date)} · {formatClockTime(shift.start)}–{formatClockTime(shift.end)}
                    {' '}· {calendarName}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs font-medium text-blush-dark">
                Các ca trong Ví Mây được giữ nguyên. Bạn có thể xem và xoá thủ công nếu muốn.
              </p>
            </div>
          )}

          {preview.unsupported.length > 0 && (
            <div className="rounded-2xl bg-butter/35 p-3">
              <p className="flex items-center gap-2 font-medium text-butter-dark">
                <AlertTriangle className="h-4 w-4" />
                {preview.unsupported.length} sự kiện không thể nhập
              </p>
              <ul className="mt-2 space-y-1 text-xs text-ink-soft">
                {preview.unsupported.slice(0, 5).map((item) => (
                  <li key={item.key}>{item.title} · {item.reason}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-soft">
            <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Cập nhật giữ nguyên mã ca, mức lương, thời gian nghỉ và liên kết thu nhập. Không sự kiện Google nào bị chỉnh sửa.
          </p>
        </>
      )}

      {step === 'done' && (
        <div className="flex flex-col items-center py-5 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-sage/30 text-sage-dark">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <p className="mt-3 text-lg font-semibold">Đã lưu {savedCount} ca vào Ví Mây</p>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
            Ca được lưu trong hệ thống hiện tại và chưa tạo giao dịch thu nhập. Bạn vẫn có thể sửa hoặc xoá từng ca.
          </p>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-blush/40 px-3 py-2 text-blush-dark">{error}</p>}
    </Modal>
  )
}
