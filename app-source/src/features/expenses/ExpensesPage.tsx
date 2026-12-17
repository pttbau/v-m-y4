import DateInput from '@/components/common/DateInput'
import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, Hash, MinusCircle, PieChart, Receipt, Search, Trash2, X } from 'lucide-react'
import Card from '@/components/common/Card'
import MonthSwitcher, { monthLabel } from '@/components/common/MonthSwitcher'
import StatCard from '@/components/common/StatCard'
import ConfirmModal from '@/features/income/ConfirmModal'
import ExpenseModal from '@/features/wallet/ExpenseModal'
import { formatDate, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { useWallet } from '@/features/wallet/useWallet'
import { formatMoney, todayIso } from '@/features/wallet/walletLogic'
import { methodLabel } from './categories'
import { categoryIcon } from './categoryIcons'
import ExpenseDetailModal from './ExpenseDetailModal'
import {
  SORT_OPTIONS, emptyFilter, expenseRows, expenseStats, filterExpenses, isFiltering,
  type ExpenseFilter, type ExpenseRow, type ExpenseSort,
} from './expenseLogic'

type Dialog =
  | { kind: 'create' }
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'need-account' }
  | null

export default function ExpensesPage() {
  const wallet = useWallet()
  const [today, setToday] = useState<string | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const [filter, setFilter] = useState<ExpenseFilter>(emptyFilter)
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)

  useEffect(() => {
    const t = todayIso()
    setToday(t)
    setMonth(t.slice(0, 7))
  }, [])

  useEffect(() => {
    if (filter.category && !wallet.data.categories.some((category) => category.id === filter.category)) {
      setFilter((current) => ({ ...current, category: '' }))
    }
  }, [filter.category, wallet.data.categories])

  const rows = useMemo(() => expenseRows(wallet.data), [wallet.data])
  const visible = useMemo(() => filterExpenses(rows, filter), [rows, filter])
  const stats = today && month ? expenseStats(wallet.data, today, 0, month) : null
  const ready = wallet.ready && stats !== null
  const filtering = isFiltering(filter)
  const set = <K extends keyof ExpenseFilter>(k: K, v: ExpenseFilter[K]) => setFilter((f) => ({ ...f, [k]: v }))

  // Luôn lấy bản mới nhất từ dữ liệu ví (sau khi sửa, chi tiết hiện đúng thông tin mới).
  const rowOf = (id: string): ExpenseRow | undefined => rows.find((r) => r.expense.id === id)
  const current = dialog && 'id' in dialog ? rowOf(dialog.id) : undefined
  const filterAccounts = wallet.accounts.filter((a) => a.archivedAt === null || rows.some((r) => r.expense.accountId === a.id))

  const openCreate = () => setDialog(wallet.activeAccounts.length > 0 ? { kind: 'create' } : { kind: 'need-account' })
  const top = stats?.topCategory

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Chi tiêu</h1>
          <p className="mt-1 text-sm text-ink-soft">Mọi khoản chi được trừ thẳng vào tài khoản bạn đã trả.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {month && <MonthSwitcher month={month} onChange={setMonth} />}
          <button type="button" onClick={openCreate} className={primaryBtn}>
            <MinusCircle className="h-4 w-4" /> Thêm chi tiêu
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Chi hôm nay" value={formatMoney(stats?.today ?? 0)} hint={`${stats?.todayCount ?? 0} khoản`} icon={CalendarDays} tint="blush" />
        <StatCard label={`Chi ${month ? monthLabel(month).toLowerCase() : 'tháng này'}`} value={formatMoney(stats?.month ?? 0)} hint={`${stats?.monthCount ?? 0} khoản`} icon={Receipt} tint="butter" />
        <StatCard label="Tổng số khoản chi" value={String(stats?.totalCount ?? 0)} hint="Từ trước đến nay" icon={Hash} tint="sky" />
        <StatCard
          label="Chi nhiều nhất trong tháng" value={top ? top.label : '—'}
          hint={top ? `${formatMoney(top.total)} · ${top.count} khoản` : 'Chưa có khoản chi trong tháng'}
          icon={top ? categoryIcon(top.category.icon) : PieChart} tint="lavender"
        />
      </div>

      <Card>
        {ready && rows.length === 0 ? (
          <EmptyState onAdd={openCreate} />
        ) : (
          <>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
              <label className="relative block md:col-span-2 xl:col-span-1">
                <span className="sr-only">Tìm khoản chi</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="search" value={filter.query} onChange={(e) => set('query', e.target.value)}
                  placeholder="Tìm theo tên, danh mục, ghi chú, tài khoản…" className={`${inputClass} pl-9`}
                />
              </label>
              <select aria-label="Lọc theo danh mục" value={filter.category} onChange={(e) => set('category', e.target.value)} className={inputClass}>
                <option value="">Tất cả danh mục</option>
                {wallet.data.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select aria-label="Lọc theo tài khoản" value={filter.accountId} onChange={(e) => set('accountId', e.target.value)} className={inputClass}>
                <option value="">Tất cả tài khoản</option>
                {filterAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archivedAt ? ' (đã ẩn)' : ''}</option>)}
              </select>
              <select aria-label="Sắp xếp" value={filter.sort} onChange={(e) => set('sort', e.target.value as ExpenseSort)} className={inputClass}>
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2" htmlFor="date-expenses-ExpensesPage-1">
                <span className="text-ink-soft">Từ</span>
                <span className="block w-40"><DateInput id="date-expenses-ExpensesPage-1" aria-label="Từ ngày" value={filter.from} max={filter.to || undefined} onChange={(value) => set('from', value)} className={inputClass} /></span>
              </label>
              <label className="flex items-center gap-2" htmlFor="date-expenses-ExpensesPage-2">
                <span className="text-ink-soft">đến</span>
                <span className="block w-40"><DateInput id="date-expenses-ExpensesPage-2" aria-label="Đến ngày" value={filter.to} min={filter.from || undefined} onChange={(value) => set('to', value)} className={inputClass} /></span>
              </label>
              {filtering && (
                <button type="button" onClick={() => setFilter((f) => ({ ...emptyFilter(), sort: f.sort }))}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-2 font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink">
                  <X className="h-4 w-4" /> Xoá bộ lọc
                </button>
              )}
              <span className="ml-auto text-ink-soft">
                {visible.length} khoản · {formatMoney(visible.reduce((s, r) => s + r.expense.amount, 0))}
              </span>
            </div>

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender text-lavender-dark"><Search className="h-5 w-5" /></span>
                <p className="font-medium">Không có khoản chi nào khớp</p>
                <p className="text-sm text-ink-soft">Thử từ khoá khác hoặc xoá bộ lọc.</p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-ink/5">
                {visible.map((row) => (
                  <ExpenseListItem key={row.expense.id} row={row} onOpen={() => setDialog({ kind: 'detail', id: row.expense.id })} />
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      {dialog?.kind === 'create' && (
        <ExpenseModal accounts={wallet.activeAccounts} categories={wallet.data.categories} balances={wallet.balances} onClose={close} onSubmit={wallet.addExpense} />
      )}
      {dialog?.kind === 'detail' && current && (
        <ExpenseDetailModal row={current} onClose={close}
          onEdit={() => setDialog({ kind: 'edit', id: dialog.id })} onDelete={() => setDialog({ kind: 'delete', id: dialog.id })} />
      )}
      {dialog?.kind === 'edit' && current && (
        <ExpenseModal accounts={wallet.activeAccounts} categories={wallet.data.categories} balances={wallet.balances} expense={current.expense} onClose={close}
          onSubmit={(input) => wallet.updateExpense(current.expense.id, input)} />
      )}
      {dialog?.kind === 'delete' && current && (
        <ConfirmModal title="Xoá khoản chi?" icon={Trash2} tint="blush" confirmLabel="Xoá và hoàn tiền" danger onClose={close}
          onConfirm={() => wallet.deleteExpense(current.expense.id)}>
          <p>
            Xoá <b>{current.expense.title}</b>. {formatMoney(current.expense.amount)} sẽ được hoàn lại vào <b>{current.accountName}</b>.
          </p>
        </ConfirmModal>
      )}
      {dialog?.kind === 'need-account' && (
        <ConfirmModal title="Chưa có tài khoản" icon={MinusCircle} tint="blush" confirmLabel="Đã hiểu" onClose={close} onConfirm={() => null}>
          <p>
            Hãy tạo ít nhất một tài khoản ở <Link to="/tai-khoan" className="font-medium text-sage-dark underline">Ví & tài khoản</Link> để biết khoản chi được trả từ đâu.
          </p>
        </ConfirmModal>
      )}
    </div>
  )
}

function ExpenseListItem({ row, onOpen }: { row: ExpenseRow; onOpen: () => void }) {
  const { expense: e, accountName, accountArchived, category: cat } = row
  const Icon = categoryIcon(cat.icon)
  const method = methodLabel(e.method)
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left text-sm transition hover:bg-lavender/30">
        <span data-cat={cat.color} className="cat-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl"><Icon className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{e.title}</span>
          <span className="block truncate text-xs text-ink-soft">
            {formatDate(e.date)} · {cat.label} · {accountName}{accountArchived ? ' (đã ẩn)' : ''}{method ? ` · ${method}` : ''}
          </span>
          {e.note && <span className="block truncate text-xs text-ink-soft">{e.note}</span>}
        </span>
        <span className="shrink-0 font-semibold text-blush-dark">−{formatMoney(e.amount)}</span>
      </button>
    </li>
  )
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blush/60 text-blush-dark"><Receipt className="h-5 w-5" /></span>
      <p className="font-medium">Chưa có khoản chi nào</p>
      <p className="max-w-sm text-sm text-ink-soft">Ghi lại khoản chi đầu tiên — số tiền sẽ được trừ ngay vào tài khoản bạn chọn.</p>
      <button type="button" onClick={onAdd} className={`${primaryBtn} mt-2`}><MinusCircle className="h-4 w-4" /> Thêm chi tiêu</button>
    </div>
  )
}
