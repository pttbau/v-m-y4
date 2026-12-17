import { formatVietnamDate } from '@/lib/vietnamTime'
import DateInput from '@/components/common/DateInput'
import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import { useGoogleCalendar } from '@/features/google-calendar/GoogleCalendarProvider'
import { GOOGLE_CALENDAR_SCOPE } from '@/features/google-calendar/googleCalendarApi'
import { primaryBtn, secondaryBtn, inputClass } from '@/features/wallet/accountMeta'
import Modal from '@/features/wallet/Modal'
import { useGoogleShiftSync } from '@/features/google-calendar/useGoogleShiftSync'
import { vietnamIsoDate } from '@/lib/vietnamTime'

import { useShifts } from '@/features/shifts/useShifts'
import { kindLabels, type ScheduleKind } from '@/features/shifts/shiftKind'
import { useWallet } from '@/features/wallet/useWallet'
import { receiptForShift } from '@/features/income/incomeLogic'
import { financeScopeEpoch } from '@/lib/financeStorage'

export default function GoogleCalendarSettings() {
  const google = useGoogleCalendar()
  const shiftSync = useGoogleShiftSync()
  const { shifts, classifyCalendar, error: shiftsError } = useShifts()
  const wallet = useWallet()
  const [classification, setClassification] = useState<{ id: string; name: string; kind: ScheduleKind; epoch: number } | null>(null)
  const [classifying, setClassifying] = useState(false)
  const affected = shifts.filter((shift) => shift.source?.calendarId === classification?.id)
  const receivedCount = affected.filter((shift) => receiptForShift(wallet.data, shift.id)).length
  const applyClassification = async () => {
    if (!classification || classifying) return
    if (classification.epoch !== financeScopeEpoch()) {
      setClassification(null)
      setRefreshError('Tài khoản đã thay đổi; vui lòng chọn lại lịch.')
      return
    }
    setClassifying(true)
    setRefreshError(null)
    setSuccess(null)
    try {
      const issue = await classifyCalendar(classification.id, classification.kind)
      if (classification.epoch !== financeScopeEpoch()) { setClassification(null); return }
      if (issue) setRefreshError(issue)
      else {
        google.setCalendarKind(classification.id, classification.kind)
        setSuccess(`Đã áp dụng ${kindLabels[classification.kind]} cho các bản ghi đã nhập từ lịch ${classification.name}. Tiền đã nhận được giữ nguyên.`)
        setClassification(null)
      }
    } catch (issue) {
      setRefreshError(issue instanceof Error ? issue.message : 'Không thể phân loại lịch.')
    } finally {
      setClassifying(false)
    }
  }
  const [from, setFrom] = useState(vietnamIsoDate)
  const [to, setTo] = useState(() => {
    const date = new Date(`${vietnamIsoDate()}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + 30)
    return date.toISOString().slice(0, 10)
  })
  const [refreshing, setRefreshing] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [refreshError, setRefreshError] = useState<string | null>(null)

  const connect = async () => {
    setSuccess(null)
    setRefreshError(null)
    const connected = await google.connect()
    if (connected) setSuccess('Đã kết nối và tải danh sách lịch Google.')
  }

  const refresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    setSuccess(null)
    setRefreshError(null)
    try {
      const result = await google.refreshCalendars()
      if (!result.ok) {
        setRefreshError(result.error)
        return
      }
      const changed = result.added + result.updated + result.removed
      setSuccess(changed === 0
        ? `Đã làm mới thành công ${result.total} lịch. Dữ liệu không thay đổi.`
        : `Đã đồng bộ danh sách lịch thành công: ${result.total} lịch; thêm ${result.added}, cập nhật ${result.updated}, xóa khỏi danh sách ${result.removed}.`)
    } catch (issue) {
      setRefreshError(issue instanceof Error ? issue.message : 'Không thể làm mới danh sách lịch Google.')
    } finally {
      setRefreshing(false)
    }
  }

  const disconnect = async () => {
    setDisconnecting(true)
    setSuccess(null)
    setRefreshError(null)
    await google.disconnect()
    setDisconnecting(false)
  }

  const toggleCalendar = (id: string) => {
    google.setSelectedCalendarIds(
      google.selectedCalendarIds.includes(id)
        ? google.selectedCalendarIds.filter((calendarId) => calendarId !== id)
        : [...google.selectedCalendarIds, id],
    )
  }

  const connected = google.status === 'connected'
  const connecting = google.status === 'connecting'

  return (
    <Card>
      <CardHeader
        title="Kết nối Google Calendar"
        action={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              connected ? 'bg-sage/30 text-sage-dark' : 'bg-ink/5 text-ink-soft'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-sage-dark' : 'bg-ink/30'}`} />
            {connected ? 'Đã kết nối' : 'Chưa kết nối'}
          </span>
        }
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-ink/5 bg-sky/15 p-4 sm:flex-row sm:items-center">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-sky-dark shadow-soft">
          <CalendarDays className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Nhập lịch làm từ Google khi bạn cần</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Kết nối chỉ cấp quyền đọc Calendar. Ví Mây không ghi, sửa hoặc xoá sự kiện Google.
          </p>
        </div>
        {!connected && (
          <button type="button" onClick={() => void connect()} disabled={connecting} className={primaryBtn}>
            {connecting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
            {connecting ? 'Đang kết nối…' : 'Kết nối Google Calendar'}
          </button>
        )}
      </div>

      {connected && (
        <div className="mt-5 rounded-2xl border border-ink/5 bg-white/50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Lịch dùng để nhập ca</p>
              <p className="mt-0.5 text-xs text-ink-soft">Có thể chọn một hoặc nhiều lịch. Chỉ loại Công việc được tính lương; Lịch học, Cá nhân và Chưa phân loại không được tính lương.</p>
              <p className="mt-1 text-xs text-ink-soft">Lựa chọn chỉ giữ trong phiên này; lần sau chỉ khôi phục khi tất cả bản ghi của lịch có cùng loại đã lưu. Đổi loại không tự sửa bản ghi cũ.</p>
            </div>
            <span className="text-xs text-ink-soft">{google.selectedCalendarIds.length} lịch đã chọn</span>
          </div>

          {google.calendars.length === 0 ? (
            <p className="mt-4 rounded-xl bg-butter/35 px-3 py-2 text-sm text-butter-dark">
              Tài khoản này chưa có lịch Google khả dụng.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {google.calendars.map((calendar) => {
                const checked = google.selectedCalendarIds.includes(calendar.id)
                return (
                  <li key={calendar.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-ink/5 bg-cream/60 p-3 transition hover:bg-lavender/25">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={shiftSync.running}
                        onChange={() => toggleCalendar(calendar.id)}
                        className="h-4 w-4 rounded border-ink/20 accent-sage-dark"
                      />
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: calendar.backgroundColor || '#7c9a8a' }}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{calendar.summary}</span>
                      {calendar.primary && <span className="text-[11px] text-ink-soft">Chính</span>}
                    </label>
                    <div className="mt-2 space-y-2 px-1">
                      <label className="block text-xs text-ink-soft">
                        Loại lịch cho sự kiện nhập mới
                        <select aria-label={`Loại lịch ${calendar.summary}`} className={`${inputClass} mt-1 w-full`} value={google.calendarKinds[calendar.id] ?? 'unclassified'} disabled={shiftSync.running || classifying} onChange={(event) => google.setCalendarKind(calendar.id, event.target.value as ScheduleKind)}>
                          {(Object.keys(kindLabels) as ScheduleKind[]).map((kind) => <option key={kind} value={kind}>{kindLabels[kind]}</option>)}
                        </select>
                      </label>
                      <button type="button" className={`${secondaryBtn} w-full text-xs`} disabled={shiftSync.running || classifying || !!shiftsError || !!wallet.error || !wallet.ready || !shifts.some((shift) => shift.source?.calendarId === calendar.id)} onClick={() => {
                        setClassification({ id: calendar.id, name: calendar.summary, kind: google.calendarKinds[calendar.id] ?? 'unclassified', epoch: financeScopeEpoch() })
                      }}>Áp dụng cho bản ghi đã nhập ({shifts.filter((shift) => shift.source?.calendarId === calendar.id).length})</button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <fieldset disabled={shiftSync.running || refreshing || disconnecting} className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="min-w-0 text-sm" htmlFor="date-settings-GoogleCalendarSettings-1">Từ ngày<DateInput id="date-settings-GoogleCalendarSettings-1" value={from} onChange={(value) => setFrom(value)} className={`${inputClass} block min-w-0 max-w-full`} /></label>
            <label className="min-w-0 text-sm" htmlFor="date-settings-GoogleCalendarSettings-2">Đến ngày<DateInput id="date-settings-GoogleCalendarSettings-2" value={to} onChange={(value) => setTo(value)} className={`${inputClass} block min-w-0 max-w-full`} /></label>
            <p className="text-sm sm:col-span-2 xl:col-span-1">Ca mới tự tính25k/giờ trước22h,35k/giờ từ22h đến hết ca; nghỉ0. Ca cũ giữ lương.</p>
          </fieldset>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink/5 pt-4">
            <p className="max-w-md text-xs leading-relaxed text-ink-soft">
              Đồng bộ ngay tải sự kiện trong khoảng ngày đã chọn và thêm hoặc cập nhật ca ở Lịch làm.
              Ca đã nhập giữ nguyên lương; ca trùng giờ cần xác nhận. Không tự xóa ca hoặc ghi thu nhập vào ví.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setSuccess(null); setRefreshError(null); void shiftSync.sync(from, to) }} disabled={shiftSync.running || refreshing || disconnecting} aria-busy={shiftSync.running} className={primaryBtn}>
                <RefreshCw className={`h-4 w-4 ${shiftSync.running ? 'animate-spin' : ''}`} />
                {shiftSync.running ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
              </button>
              <button type="button" onClick={() => void refresh()} disabled={shiftSync.running || refreshing || disconnecting} className={secondaryBtn}>
                {refreshing ? 'Đang làm mới…' : 'Làm mới danh sách lịch'}
              </button>
              <button
                type="button"
                onClick={() => void disconnect()}
                disabled={disconnecting || refreshing || shiftSync.running}
                className={`${secondaryBtn} text-blush-dark`}
              >
                {disconnecting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />}
                {disconnecting ? 'Đang ngắt…' : 'Ngắt kết nối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {classification && classification.epoch === financeScopeEpoch() && (
        <Modal title="Áp dụng phân loại lịch" icon={CalendarDays} tint="butter" onClose={() => { if (!classifying) setClassification(null) }} onSubmit={(event) => { event.preventDefault(); void applyClassification() }} footer={<>
          <button type="button" className={secondaryBtn} disabled={classifying} onClick={() => setClassification(null)}>Huỷ</button>
          <button type="submit" className={primaryBtn} disabled={classifying || shiftSync.running || !!shiftsError || !!wallet.error || affected.length === 0}>{classifying ? 'Đang áp dụng…' : `Áp dụng cho ${affected.length} bản ghi`}</button>
        </>}>
          <p>Đổi toàn bộ {affected.length} bản ghi đã nhập từ <b>{classification.name}</b> sang <b>{kindLabels[classification.kind]}</b>, kể cả ngoài khoảng ngày đang chọn.</p>
          <p className="rounded-xl bg-butter/35 p-3">Chỉ thay đổi phân loại. Giữ nguyên giờ, mức lương, liên kết và toàn bộ tiền đã nhận; không tự hoàn tiền hay tạo giao dịch mới. Hiện có {receivedCount} bản ghi đã nhận tiền.</p>
          <p className="text-sm text-ink-soft">Chỉ Công việc được tính vào lương dự kiến. Dữ liệu được kiểm tra và lưu cùng lúc để tránh cập nhật một phần.</p>
          {refreshError && <p role="alert" className="text-blush-dark">{refreshError}</p>}
        </Modal>
      )}
      {shiftSync.conflict && (
        <Modal title="Ca Google trùng giờ" icon={CalendarDays} tint="butter" onClose={() => shiftSync.decide('stop')} onSubmit={(event) => { event.preventDefault(); shiftSync.decide('confirm') }} footer={<>
          <button type="button" className={secondaryBtn} onClick={() => shiftSync.decide('stop')}>Dừng đồng bộ</button>
          <button type="button" className={secondaryBtn} onClick={() => shiftSync.decide('skip')}>Bỏ qua ca</button>
          <button type="submit" className={primaryBtn}>Vẫn lưu ca</button>
        </>}>
          <p>Ca đề xuất: {shiftSync.conflict.input.place} — {formatVietnamDate(shiftSync.conflict.input.date)}, {shiftSync.conflict.input.start}–{shiftSync.conflict.input.end}.</p>
          <p>Hãy kiểm tra để tránh tính trùng giờ và thu nhập. Dữ liệu thay đổi trong lúc chờ sẽ cần xác nhận lại.</p>
          <ul>{shiftSync.conflict.overlaps.map((shift) => <li key={shift.id}>{shift.place} — {formatVietnamDate(shift.date)}, {shift.start}–{shift.end}</li>)}</ul>
        </Modal>
      )}
      {shiftSync.error && <p role="alert" className="mt-4 rounded-xl bg-blush/40 p-3 text-sm">{shiftSync.error} Vui lòng kiểm tra lỗi và thử lại; ca đã lưu sẽ không được thêm trùng.</p>}
      {shiftSync.message && <p role="status" className="mt-4 rounded-xl bg-sage/25 p-3 text-sm">{shiftSync.message}</p>}
      {shiftSync.warnings.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">{shiftSync.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      {(refreshError || google.error) && (
        <p role="alert" className="mt-4 rounded-xl bg-blush/40 px-3 py-2 text-sm text-blush-dark">
          {refreshError || google.error}
          {refreshError && (
            <span className="mt-1 block">
              {connected
                ? /429|quota|rate.?limit/i.test(refreshError)
                  ? 'Google đang giới hạn lượt gọi. Vui lòng đợi một lúc rồi thử Đồng bộ ngay lại.'
                  : 'Vui lòng kiểm tra kết nối mạng và quyền đọc lịch, rồi thử Đồng bộ ngay lại. Nếu Google báo thiếu quyền, hãy ngắt kết nối và kết nối lại.'
                : 'Vui lòng bấm “Kết nối Google Calendar” để cấp lại quyền rồi thử lại.'}
            </span>
          )}
        </p>
      )}
      {success && (
        <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-sage/25 px-3 py-2 text-sm text-sage-dark">
          <CheckCircle2 className="h-4 w-4" />
          {success}
        </p>
      )}

      <div className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-soft">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-dark" />
        <p>
          Access token chỉ được giữ trong bộ nhớ của tab này và không được lưu vào thiết bị. Quyền duy nhất được yêu cầu:
          {' '}<code className="break-all">{GOOGLE_CALENDAR_SCOPE}</code>.
        </p>
      </div>
    </Card>
  )
}
