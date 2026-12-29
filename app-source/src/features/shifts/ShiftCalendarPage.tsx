import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarPlus, CalendarSearch, CheckCircle2, CircleDashed, Clock, Coins, Eye, MapPin, Pencil, Trash2, X } from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import MonthSwitcher from '@/components/common/MonthSwitcher'
import StatCard from '@/components/common/StatCard'
import { receiptForShift } from '@/features/income/incomeLogic'
import ConfirmModal from '@/features/income/ConfirmModal'
import { formatDate, primaryBtn, secondaryBtn } from '@/features/wallet/accountMeta'
import { useWallet } from '@/features/wallet/useWallet'
import { formatMoney, todayIso } from '@/features/wallet/walletLogic'
import { formatClockTime, weekdayLabel } from '@/lib/format'
import { isPaidWork, kindLabels, scheduleKind, kindColors, scheduleStyle } from './shiftKind'
import FreeSlotsPanel from './FreeSlotsPanel'
import ScheduleTimeline from './ScheduleTimeline'
import AddShiftModal from './AddShiftModal'
import GoogleCalendarImportModal from './GoogleCalendarImportModal'
import { formatMinutes, segmentPay, segmentWorkedMinutes, shiftPay, shiftWorkedMinutes } from './shiftPay'
import { useShifts, type WorkShift } from './useShifts'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const pad = (n: number) => String(n).padStart(2, '0')
const time = (t: string) => formatClockTime(t)
const byStart = (a: WorkShift, b: WorkShift) => a.start.localeCompare(b.start)

type Dialog =
  | { kind: 'add'; date: string; start?: string; end?: string }
  | { kind: 'edit'; shift: WorkShift }
  | { kind: 'view'; shift: WorkShift }
  | { kind: 'delete'; shift: WorkShift }
  | { kind: 'google-import' }
  | null

/** Lịch làm: đọc chung nguồn dữ liệu ca làm (useShifts) — thêm/sửa/xoá ở đây đồng bộ khắp ứng dụng. */
export default function ShiftCalendarPage({ focusShiftId }: { focusShiftId?: string | undefined } = {}) {
  const { shifts, deleteShift, error } = useShifts()
  const navigate = useNavigate()
  const wallet = useWallet()
  const [today, setToday] = useState<string | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)

  useEffect(() => {
    const t = todayIso()
    setToday(t)
    setMonth(t.slice(0, 7))
    setSelected(t)
  }, [])

  // Mở thẳng chi tiết một ca khi đến từ Tổng quan (?shift=<id>), rồi bỏ tham số khỏi địa chỉ.
  const focused = useRef<string | null>(null)
  useEffect(() => {
    if (!focusShiftId || focused.current === focusShiftId) return
    const target = shifts.find((s) => s.id === focusShiftId)
    if (!target) return
    focused.current = focusShiftId
    setMonth(target.date.slice(0, 7))
    setSelected(target.date)
    setDialog({ kind: 'view', shift: target })
    void navigate({ to: '/lich-lam', search: {}, replace: true })
  }, [focusShiftId, shifts, navigate])

  const byDate = useMemo(() => {
    const map = new Map<string, WorkShift[]>()
    for (const s of shifts) map.set(s.date, [...(map.get(s.date) ?? []), s])
    for (const list of map.values()) list.sort(byStart)
    return map
  }, [shifts])

  const monthShifts = month ? shifts.filter((s) => s.date.startsWith(month)) : []
  const monthMinutes = monthShifts.reduce((sum, s) => sum + shiftWorkedMinutes(s), 0)
  const monthPay = monthShifts.reduce((sum, s) => sum + shiftPay(s), 0)
  const dayShifts = selected ? byDate.get(selected) ?? [] : []

  // Luôn lấy bản mới nhất của ca đang mở (sau khi sửa).
  const live = (s: WorkShift) => shifts.find((x) => x.id === s.id) ?? s

  const cells = useMemo(() => {
    if (!month) return []
    const [y, m] = month.split('-').map(Number) as [number, number]
    const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`),
    ]
  }, [month])

  const changeMonth = (m: string) => {
    setMonth(m)
    setSelected(today && today.startsWith(m) ? today : `${m}-01`)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Lịch làm</h1>
          <p className="mt-1 text-sm text-ink-soft">Ca làm của bạn theo từng ngày, kèm tiền công dự kiến.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDialog({ kind: 'google-import' })} className={secondaryBtn}>
            <CalendarSearch className="h-4 w-4" /> Nhập từ Google Calendar
          </button>
          <button type="button" onClick={() => setDialog({ kind: 'add', date: selected ?? todayIso() })} className={primaryBtn}>
            <CalendarPlus className="h-4 w-4" /> Thêm ca
          </button>
        </div>
      </div>

      {selected && <FreeSlotsPanel date={selected} shifts={shifts} error={error} onSelectSlot={(date, start, end) => setDialog({ kind: 'add', date, start, end })} />}

      {selected && <ScheduleTimeline date={selected} shifts={shifts} onSelect={(shift) => setDialog({ kind: 'view', shift })} />}\n\n      {error && <p className="rounded-xl bg-blush/40 px-3 py-2 text-sm text-blush-dark">Không lưu được dữ liệu: {error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Số ca trong tháng" value={String(monthShifts.length)} icon={CalendarPlus} tint="sky" />
        <StatCard label="Giờ làm tính lương" value={formatMinutes(monthMinutes)} hint="Đã trừ thời gian nghỉ" icon={Clock} tint="lavender" />
        <StatCard label="Tiền công dự kiến" value={formatMoney(monthPay)} icon={Coins} tint="butter" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            {month && <MonthSwitcher month={month} onChange={changeMonth} />}
            {today && (
              <button type="button" onClick={() => changeMonth(today.slice(0, 7))} className="rounded-xl px-3 py-1.5 text-sm font-medium text-sage-dark transition hover:bg-sage/20">
                Hôm nay
              </button>
            )}
          </div>
          <ul aria-label="Màu loại lịch" className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink">
            {Object.entries(kindLabels).map(([key, label]) => <li key={key} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: kindColors[key as keyof typeof kindColors].accent }} />{label}</li>)}
          </ul>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-ink-soft">
            {WEEKDAYS.map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((iso, i) => {
              if (!iso) return <div key={`b${i}`} />
              const list = byDate.get(iso) ?? []
              const isSel = iso === selected
              const isToday = iso === today
              return (
                <button
                  key={iso} type="button" onClick={() => setSelected(iso)} aria-pressed={isSel}
                  aria-label={`${formatDate(iso)}${list.length ? `, ${list.length} ca` : ''}`}
                  className={`flex min-h-14 flex-col items-stretch gap-1 rounded-xl border p-1 text-left transition sm:min-h-20 sm:p-1.5 ${
                    isSel ? 'border-sage-dark bg-sage/20' : 'border-ink/5 bg-white/60 hover:bg-lavender/30'
                  }`}
                >
                  <span className={`grid h-6 w-6 place-items-center self-center rounded-full text-xs sm:self-start ${isToday ? 'bg-sage-dark font-semibold text-cream' : ''}`}>
                    {Number(iso.slice(8))}
                  </span>
                  {/* Điện thoại: chấm; màn rộng: giờ ca */}
                  <span className="flex justify-center gap-0.5 sm:hidden">
                    {list.slice(0, 3).map((s) => <i key={s.id} title={kindLabels[scheduleKind(s)]} className="h-2 w-2 rounded-full" style={{ backgroundColor: kindColors[scheduleKind(s)].accent }} />)}
                  </span>
                  <span className="hidden flex-col gap-0.5 sm:flex">
                    {list.slice(0, 2).map((s) => (
                      <span key={s.id} style={scheduleStyle(s)} title={kindLabels[scheduleKind(s)]} className={`truncate rounded-md px-1 py-0.5 text-[11px] font-medium leading-tight ${
                        'text-ink'
                      }`}>
                        {kindLabels[scheduleKind(s)]} · {time(s.start)}–{time(s.end)}
                      </span>
                    ))}
                    {list.length > 2 && <span className="px-1 text-[11px] text-ink-soft">+{list.length - 2} ca</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </Card>

        <Card>
          <CardHeader
            title={selected ? `${weekdayLabel(selected)}, ${formatDate(selected)}` : 'Chọn một ngày'}
            action={selected && (
              <button type="button" onClick={() => setDialog({ kind: 'add', date: selected })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-sage-dark transition hover:bg-sage/20">
                <CalendarPlus className="h-3.5 w-3.5" /> Thêm ca
              </button>
            )}
          />
          {dayShifts.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-soft">Không có ca làm nào trong ngày này.</p>
          ) : (
            <ul className="space-y-3">
              {dayShifts.map((s) => {
                const receipt = receiptForShift(wallet.data, s.id)
                return (
                  <li key={s.id}>
                    <button type="button" onClick={() => setDialog({ kind: 'view', shift: s })} style={scheduleStyle(s)} className="w-full rounded-2xl p-3 text-left text-sm text-ink transition hover:brightness-95">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{kindLabels[scheduleKind(s)]} · {time(s.start)} – {time(s.end)}</p>
                        <p className="font-semibold">{isPaidWork(s) ? formatMoney(shiftPay(s)) : `${kindLabels[scheduleKind(s)]} · Không tính lương`}</p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-soft">{s.place || 'Chưa ghi nơi làm'} · {formatMinutes(shiftWorkedMinutes(s))}</p>
                      <p className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        s.source?.type === 'google-calendar'
                          ? 'bg-lavender/70 text-lavender-dark'
                          : 'bg-white/70 text-ink-soft'
                      }`}>
                        {s.source?.type === 'google-calendar' ? 'Từ Google Calendar' : 'Tạo thủ công'}
                      </p>
                      <p className={`mt-1 inline-flex items-center gap-1 text-xs ${receipt ? 'text-sage-dark' : 'text-butter-dark'}`}>
                        {receipt ? <CheckCircle2 className="h-3 w-3" /> : <CircleDashed className="h-3 w-3" />}
                        {receipt ? 'Đã nhận tiền trước đây' : isPaidWork(s) ? 'Chưa nhận tiền' : 'Không tính lương'}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {dialog?.kind === 'add' && (
        <AddShiftModal open defaultDate={dialog.date} defaultStart={dialog.start} defaultEnd={dialog.end} onClose={close} onSaved={() => setSelected(dialog.date)} key={`add-${dialog.date}-${dialog.start ?? 'default'}-${dialog.end ?? 'default'}`} />
      )}
      {dialog?.kind === 'google-import' && <GoogleCalendarImportModal onClose={close} />}
      {dialog?.kind === 'edit' && (
        <AddShiftModal open shift={dialog.shift} onClose={close} onSaved={() => {}} key={`edit-${dialog.shift.id}`} />
      )}
      {dialog?.kind === 'view' && (
        <ShiftDetail
          shift={live(dialog.shift)}
          receipt={receiptForShift(wallet.data, dialog.shift.id)}
          onClose={close}
          onEdit={() => setDialog({ kind: 'edit', shift: live(dialog.shift) })}
          onDelete={() => setDialog({ kind: 'delete', shift: live(dialog.shift) })}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Xoá ca làm?" icon={Trash2} tint="blush" confirmLabel="Xoá ca" danger onClose={close} onConfirm={() => deleteShift(dialog.shift.id)}>
          <p>
            Xoá ca <b>{time(dialog.shift.start)}–{time(dialog.shift.end)}</b> ngày <b>{formatDate(dialog.shift.date)}</b>
            {dialog.shift.place ? ` tại ${dialog.shift.place}` : ''}. Không thể hoàn tác.
          </p>
          {receiptForShift(wallet.data, dialog.shift.id) ? (
            <p className="text-ink-soft">Tiền công của ca này đã nhận vào ví. Khoản tiền đó được giữ nguyên trong tài khoản và trang Thu nhập.</p>
          ) : (
            <p className="text-ink-soft">Tiền công dự kiến của ca này cũng sẽ bị bỏ khỏi trang Thu nhập.</p>
          )}
        </ConfirmModal>
      )}
    </div>
  )
}

interface DetailProps {
  shift: WorkShift
  receipt: ReturnType<typeof receiptForShift>
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}

function ShiftDetail({ shift, receipt, onClose, onEdit, onDelete }: DetailProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const row = (label: string, value: string) => (
    <div className="flex justify-between gap-3 py-2">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" onClick={onClose} className="absolute inset-0 bg-ink/30 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-label="Chi tiết ca làm" className="relative w-full max-w-md rounded-3xl border border-ink/5 bg-cream p-6 shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky text-sky-dark"><Eye className="h-4 w-4" /></span>
            Chi tiết ca làm
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="rounded-full p-1.5 text-ink-soft transition hover:bg-ink/5 hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        <dl className="divide-y divide-ink/5 text-sm">
          {row('Nguồn ca', shift.source?.type === 'google-calendar' ? 'Google Calendar' : 'Tạo thủ công')}
          {row('Ngày làm', `${weekdayLabel(shift.date)}, ${formatDate(shift.date)}`)}
          {row('Giờ làm', `${time(shift.start)} – ${time(shift.end)}`)}
          {row('Nghỉ giữa ca', `${shift.breakMinutes} phút`)}
          {row('Giờ tính lương', formatMinutes(shiftWorkedMinutes(shift)))}
          {isPaidWork(shift) && row('Mức lương', shift.segments?.length ? `${shift.segments.length} khoảng` : `${formatMoney(shift.hourlyRate)}/giờ`)}
          <div className="flex justify-between gap-3 py-2">
            <dt className="flex items-center gap-1 text-ink-soft"><MapPin className="h-3.5 w-3.5" /> Nơi làm</dt>
            <dd className="text-right font-medium">{shift.place || 'Chưa ghi'}</dd>
          </div>
          {row('Loại lịch', kindLabels[scheduleKind(shift)])}
          {row('Tiền công dự kiến', isPaidWork(shift) ? formatMoney(shiftPay(shift)) : 'Không tính lương')}
        </dl>
        {isPaidWork(shift) && shift.segments?.length ? (
          <div className="mt-3 rounded-2xl border border-sky-dark/15 bg-sky/20 p-3">
            <p className="mb-2 text-sm font-medium">Chi tiết mức lương</p>
            <ul className="space-y-2">
              {shift.segments.map((segment, index) => (
                <li key={`${segment.start}-${segment.end}-${index}`} className="rounded-xl bg-white/70 p-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{time(segment.start)}–{time(segment.end)}</span>
                    <span className="font-semibold">{formatMoney(segmentPay(segment))}</span>
                  </div>
                  <p className="mt-0.5 text-ink-soft">
                    {formatMinutes(segmentWorkedMinutes(segment))} × {formatMoney(segment.hourlyRate)}/giờ
                    {segment.breakMinutes > 0 ? ` · nghỉ ${segment.breakMinutes} phút` : ''}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${receipt ? 'bg-sage/25 text-sage-dark' : 'bg-butter/50 text-butter-dark'}`}>
          {receipt
            ? `Đã nhận ${formatMoney(receipt.amount)} vào ${receipt.accountName} ngày ${formatDate(receipt.date)}.`
            : isPaidWork(shift) ? 'Chưa nhận tiền. Khi được trả lương, đánh dấu “Đã nhận” ở trang Thu nhập.' : 'Lịch này không tính lương. Chỉ Công việc mới được nhận lương.'}{' '}
          <Link to="/thu-nhap" className="font-medium underline">Mở Thu nhập</Link>
        </div>
        {receipt && receipt.amount !== shiftPay(shift) ? (
          <p className="mt-2 rounded-xl bg-butter/40 px-3 py-2 text-xs text-butter-dark">
            Ca đã được sửa sau khi nhận tiền. Khoản đã nhận được giữ nguyên; dự kiến hiện tại là {formatMoney(shiftPay(shift))}.
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onDelete} className={`${secondaryBtn} hover:text-blush-dark`}><Trash2 className="h-4 w-4" /> Xoá</button>
          <button type="button" onClick={onEdit} className={primaryBtn}><Pencil className="h-4 w-4" /> Sửa ca</button>
        </div>
      </div>
    </div>
  )
}
