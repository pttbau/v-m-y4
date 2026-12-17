import { isPaidWork } from '@/features/shifts/shiftKind'
import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CalendarDays, CheckCircle2, CircleDashed, Clock, Pencil, PlusCircle, RotateCcw, Trash2, TrendingUp, Wallet,
} from 'lucide-react'
import Card from '@/components/common/Card'
import MonthSwitcher from '@/components/common/MonthSwitcher'
import StatCard from '@/components/common/StatCard'
import { formatMinutes, shiftWorkedMinutes } from '@/features/shifts/shiftPay'
import { useShifts } from '@/features/shifts/useShifts'
import { formatDate, primaryBtn } from '@/features/wallet/accountMeta'
import { useWallet } from '@/features/wallet/useWallet'
import { formatMoney, todayIso } from '@/features/wallet/walletLogic'
import { formatClockTime } from '@/lib/format'
import ConfirmModal from './ConfirmModal'
import IncomeFormModal from './IncomeFormModal'
import ReceiveIncomeModal from './ReceiveIncomeModal'
import ReceiveAllShiftsModal from './ReceiveAllShiftsModal'
import * as logic from './incomeLogic'
import type { IncomeItem } from './incomeLogic'

type Filter = 'all' | 'shift' | 'manual'
type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; item: IncomeItem }
  | { kind: 'receive'; item: IncomeItem }
  | { kind: 'receive-all-shifts' }
  | { kind: 'undo'; item: IncomeItem }
  | { kind: 'delete'; item: IncomeItem }
  | null

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'shift', label: 'Từ ca làm' },
  { value: 'manual', label: 'Thu nhập khác' },
]

const chip = (active: boolean) =>
  `rounded-xl px-3 py-1.5 text-sm font-medium transition ${active ? 'bg-sage/30 text-sage-dark' : 'text-ink-soft hover:bg-lavender/40'}`

export default function IncomePage() {
  const { shifts } = useShifts()
  const wallet = useWallet()
  const [month, setMonth] = useState<string | null>(null)
  const [scope, setScope] = useState<'month' | 'all'>('month')
  const [filter, setFilter] = useState<Filter>('all')
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)

  useEffect(() => setMonth(todayIso().slice(0, 7)), [])

  const allItems = useMemo(() => logic.buildIncomeItems(shifts, wallet.data), [shifts, wallet.data])
  const periodItems = useMemo(
    () => (scope === 'all' || !month ? allItems : allItems.filter((i) => logic.inMonth(i, month))),
    [allItems, scope, month],
  )
  const summary = logic.summarizeIncome(periodItems)
  const visible = periodItems.filter((i) =>
    filter === 'all' ? true : filter === 'manual' ? i.origin === 'manual' : i.origin !== 'manual',
  )
  const ready = wallet.ready && month !== null
  const unpaidShifts = shifts.filter((shift) => isPaidWork(shift) && !logic.receiptForShift(wallet.data, shift.id))

  const receive = (item: IncomeItem, input: logic.ReceiveInput) =>
    item.shift
      ? wallet.applyWithShifts((data, shifts, ctx) => {
          const currentShift = shifts.find((shift) => shift.id === item.shift!.id)
          return currentShift
            ? logic.receiveShiftIncome(data, currentShift, input, ctx)
            : { ok: false, error: 'Ca làm đã được thay đổi hoặc xoá ở một tab khác. Vui lòng kiểm tra lại.' }
        }, { retryOnConflict: true })
      : item.income
        ? wallet.apply(
            (data, ctx) => logic.receiveManualIncome(data, item.income!.id, input, ctx),
            { retryOnConflict: true },
          )
        : Promise.resolve('Không thể ghi nhận khoản này.')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Thu nhập</h1>
          <p className="mt-1 text-sm text-ink-soft">Tiền công từ ca làm và các khoản thu khác của bạn.</p>
        </div>
        <button type="button" onClick={() => setDialog({ kind: 'create' })} className={primaryBtn}>
          <PlusCircle className="h-4 w-4" /> Thêm thu nhập khác
        </button>
      </div>

      {unpaidShifts.length > 0 && (
        <button type="button" onClick={() => setDialog({ kind: 'receive-all-shifts' })} className={primaryBtn}>
          <CheckCircle2 className="h-4 w-4" /> Nhận tất cả các ca ({unpaidShifts.length})
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-2xl border border-ink/5 bg-white/80 p-1 shadow-soft">
          <button type="button" className={chip(scope === 'month')} onClick={() => setScope('month')}>Theo tháng</button>
          <button type="button" className={chip(scope === 'all')} onClick={() => setScope('all')}>Tất cả thời gian</button>
        </div>
        {scope === 'month' && month && <MonthSwitcher month={month} onChange={setMonth} />}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Tổng thu nhập dự kiến" value={formatMoney(summary.expected)} hint={`${summary.count} khoản`} icon={TrendingUp} tint="lavender" />
        <StatCard label="Đã nhận" value={formatMoney(summary.received)} hint="Đã cộng vào ví" icon={CheckCircle2} tint="sage" />
        <StatCard label="Chưa nhận" value={formatMoney(summary.pending)} hint="Tiền công dự kiến chưa về" icon={Clock} tint="butter" />
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" className={chip(filter === f.value)} onClick={() => setFilter(f.value)} aria-pressed={filter === f.value}>
              {f.label}
            </button>
          ))}
        </div>

        {ready && visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage/40 text-sage-dark"><Wallet className="h-5 w-5" /></span>
            <p className="font-medium">Chưa có khoản thu nhập nào{scope === 'month' ? ' trong tháng này' : ''}</p>
            <p className="max-w-sm text-sm text-ink-soft">
              Thêm ca ở <Link to="/lich-lam" className="font-medium text-sage-dark underline">Lịch làm</Link> để có tiền công dự kiến, hoặc thêm thu nhập khác.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-ink/5">
            {visible.map((item) => (
              <IncomeRow key={item.key} item={item} onDialog={setDialog} />
            ))}
          </ul>
        )}
      </Card>

      {dialog?.kind === 'create' && (
        <IncomeFormModal income={null} received={false} onClose={close}
          onSubmit={(input) => wallet.apply(
            (d, ctx) => logic.createManualIncome(d, input, ctx),
            { retryOnConflict: true },
          )} />
      )}
      {dialog?.kind === 'edit' && dialog.item.income && (
        <IncomeFormModal income={dialog.item.income} received={dialog.item.receipt !== null} onClose={close}
          onSubmit={(input) => wallet.apply((d) => logic.updateManualIncome(d, dialog.item.income!.id, input))} />
      )}
      {dialog?.kind === 'receive' && (
        <ReceiveIncomeModal item={dialog.item} accounts={wallet.activeAccounts} balances={wallet.balances} onClose={close}
          onSubmit={(input) => receive(dialog.item, input)} />
      )}
      {dialog?.kind === 'receive-all-shifts' && (
        <ReceiveAllShiftsModal
          shifts={unpaidShifts}
          accounts={wallet.activeAccounts}
          balances={wallet.balances}
          onClose={close}
          onSubmit={(input) => wallet.applyWithShifts(
            (data, currentShifts, ctx) => logic.receiveAllUnpaidShiftIncome(
              data, currentShifts, input, ctx,
            ),
            { retryOnConflict: true },
          )}
        />
      )}
      {dialog?.kind === 'undo' && dialog.item.receipt && (
        <ConfirmModal title="Chuyển về “Chưa nhận”?" icon={RotateCcw} tint="butter" confirmLabel="Chuyển về Chưa nhận" onClose={close}
          onConfirm={() => wallet.apply((d) => logic.undoReceipt(d, dialog.item.receipt!.movementId))}>
          <p>
            {formatMoney(dialog.item.receipt.amount)} sẽ được trừ khỏi <b>{dialog.item.receipt.accountName}</b> và khoản này trở lại trạng thái chưa nhận.
          </p>
        </ConfirmModal>
      )}
      {dialog?.kind === 'delete' && dialog.item.income && (
        <ConfirmModal title="Xoá khoản thu nhập?" icon={Trash2} tint="blush" confirmLabel="Xoá" danger onClose={close}
          onConfirm={() => wallet.apply((d) => logic.deleteManualIncome(d, dialog.item.income!.id))}>
          <p>Xoá <b>{dialog.item.title}</b> ({formatMoney(dialog.item.expected)}). Không thể hoàn tác.</p>
        </ConfirmModal>
      )}
    </div>
  )
}

function IncomeRow({ item, onDialog }: { item: IncomeItem; onDialog: (d: Dialog) => void }) {
  const received = item.receipt !== null
  const fromShift = item.origin !== 'manual'
  const detail = item.shift
    ? `${formatClockTime(item.shift.start)}–${formatClockTime(item.shift.end)} · ${formatMinutes(shiftWorkedMinutes(item.shift))} · ${
        item.shift.segments?.length
          ? `${item.shift.segments.length} mức lương`
          : `${formatMoney(item.shift.hourlyRate)}/giờ`
      }`
    : null
  const smallBtn = 'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition'

  return (
    <li className="flex flex-col gap-3 py-4 text-sm sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${fromShift ? 'bg-sky text-sky-dark' : 'bg-sage/40 text-sage-dark'}`}>
          {fromShift ? <CalendarDays className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
        </span>
        <div className="min-w-0">
          <p className="font-medium">{item.title}</p>
          <p className="text-xs text-ink-soft">{formatDate(item.date)} · Nguồn: {item.source}</p>
          {detail && <p className="text-xs text-ink-soft">{detail}</p>}
          {item.note && <p className="text-xs text-ink-soft">{item.note}</p>}
          {item.receipt && (
            <p className="text-xs text-sage-dark">
              Đã nhận {formatMoney(item.receipt.amount)} vào {item.receipt.accountName} ngày {formatDate(item.receipt.date)}
              {item.receipt.note ? ` · ${item.receipt.note}` : ''}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
        <div className="text-right">
          <p className="font-semibold">{formatMoney(item.receipt ? item.receipt.amount : item.expected)}</p>
          {item.receipt && item.receipt.amount !== item.expected && item.origin !== 'shift_deleted' && (
            <p className="text-xs text-ink-soft">Dự kiến {formatMoney(item.expected)}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${received ? 'bg-sage/30 text-sage-dark' : 'bg-butter text-butter-dark'}`}>
            {received ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
            {received ? 'Đã nhận' : 'Chưa nhận'}
          </span>
          {received ? (
            <button type="button" onClick={() => onDialog({ kind: 'undo', item })} className={`${smallBtn} text-ink-soft hover:bg-ink/5 hover:text-ink`}>
              <RotateCcw className="h-3.5 w-3.5" /> Hoàn tác
            </button>
          ) : (
            <button type="button" onClick={() => onDialog({ kind: 'receive', item })} className={`${smallBtn} text-sage-dark hover:bg-sage/20`}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Đã nhận
            </button>
          )}
          {item.origin === 'manual' && (
            <>
              <button type="button" aria-label={`Sửa ${item.title}`} onClick={() => onDialog({ kind: 'edit', item })} className={`${smallBtn} text-ink-soft hover:bg-ink/5 hover:text-ink`}>
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label={`Xoá ${item.title}`} onClick={() => onDialog({ kind: 'delete', item })} className={`${smallBtn} text-ink-soft hover:bg-blush/30 hover:text-blush-dark`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {item.origin === 'shift' && (
            <Link to="/lich-lam" search={item.shift ? { shift: item.shift.id } : {}} className={`${smallBtn} text-ink-soft hover:bg-ink/5 hover:text-ink`}>Xem ca</Link>
          )}
        </div>
      </div>
    </li>
  )
}
