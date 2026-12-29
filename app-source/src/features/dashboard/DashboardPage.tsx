import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRight, ArrowRight, CalendarDays, CalendarPlus, Clock, Landmark, MinusCircle, PlusCircle, Trash2, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import MonthSwitcher, { monthLabel } from '@/components/common/MonthSwitcher'
import StatCard from '@/components/common/StatCard'
import ConfirmModal from '@/features/income/ConfirmModal'
import AddShiftModal from '@/features/shifts/AddShiftModal'
import FreeSlotsPanel from '@/features/shifts/FreeSlotsPanel'
import ScheduleTimeline from '@/features/shifts/ScheduleTimeline'
import { isPaidWork, kindLabels, scheduleKind, scheduleStyle } from '@/features/shifts/shiftKind'
import { formatMinutes, shiftPay } from '@/features/shifts/shiftPay'
import { useShifts, type WorkShift } from '@/features/shifts/useShifts'
import { formatDate, typeMeta } from '@/features/wallet/accountMeta'
import { TINTS } from '@/lib/tints'
import { useWallet } from '@/features/wallet/useWallet'
import { deleteExpense, formatMoney, todayIso } from '@/features/wallet/walletLogic'
import { formatClockTime, formatDayMonth, weekdayLabel } from '@/lib/format'
import IncomeExpenseChart from './IncomeExpenseChart'
import QuickActions from './QuickActions'
import { monthOverview, monthlyFlow, recentActivity, shiftTimeline, type Activity } from './dashboardLogic'

const linkCls = 'inline-flex shrink-0 items-center whitespace-nowrap gap-1 rounded-lg px-2 py-1 text-xs font-medium text-sage-dark transition hover:bg-sage/20'

/** Tổng quan: chỉ tổng hợp dữ liệu thật từ Ca làm và Ví (localStorage), không lưu gì riêng. */
export default function DashboardPage() {
  const wallet = useWallet()
  const { shifts, error: shiftsError } = useShifts()
  const [today, setToday] = useState<string | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const [addShift, setAddShift] = useState<{ date: string; start?: string; end?: string } | null>(null)
  const [removing, setRemoving] = useState<Activity | null>(null)

  useEffect(() => {
    const t = todayIso()
    setToday(t)
    setMonth(t.slice(0, 7))
  }, [])

  const ready = wallet.ready && month !== null && today !== null
  const m = month ?? '0000-00'
  const overview = useMemo(() => monthOverview(shifts, wallet.data, m), [shifts, wallet.data, m])
  const flow = useMemo(() => monthlyFlow(wallet.data, m), [wallet.data, m])
  const timeline = useMemo(() => shiftTimeline(shifts, today ?? '9999-99-99'), [shifts, today])
  const activity = useMemo(() => recentActivity(wallet.data, 6), [wallet.data])
  const { summary, activeAccounts, balances } = wallet
  const isCurrent = today !== null && month === today.slice(0, 7)
  const receivedPct = overview.income.expected > 0 ? Math.min(100, Math.round((overview.income.received / overview.income.expected) * 100)) : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Xin chào 👋</h1>
          <p className="mt-1 text-sm text-ink-soft">Tiền, thu nhập và lịch làm của bạn trong một màn hình.</p>
        </div>
        {month && (
          <div className="flex items-center gap-1">
            <MonthSwitcher month={month} onChange={setMonth} />
            {!isCurrent && today && (
              <button type="button" onClick={() => setMonth(today.slice(0, 7))} className="rounded-xl px-3 py-1.5 text-sm font-medium text-sage-dark transition hover:bg-sage/20">
                Tháng này
              </button>
            )}
          </div>
        )}
      </div>

      <QuickActions />

      {shiftsError && <p className="rounded-xl bg-blush/40 px-3 py-2 text-sm text-blush-dark">Không lưu được dữ liệu ca làm: {shiftsError}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatLink to="/tai-khoan" label="Mở Ví & tài khoản">
          <StatCard label="Tổng số dư hiện tại" value={formatMoney(summary.total)} hint={`${summary.count} tài khoản đang dùng`} icon={Wallet} tint="lavender" />
        </StatLink>
        <StatLink to="/thu-nhap" label="Mở Thu nhập">
          <StatCard
            label={`Thu nhập ${monthLabel(m).toLowerCase()}`} value={formatMoney(overview.income.expected)}
            hint={`Đã nhận ${formatMoney(overview.income.received)} · Chưa nhận ${formatMoney(overview.income.pending)}`}
            icon={TrendingUp} tint="sage"
          />
        </StatLink>
        <StatCard label={`Chi tiêu ${monthLabel(m).toLowerCase()}`} value={formatMoney(overview.expense)} hint="Đã trừ khỏi tài khoản" icon={TrendingDown} tint="blush" />
        <StatLink to="/lich-lam" label="Mở Lịch làm">
          <StatCard
            label="Tiền công dự kiến" value={formatMoney(overview.shiftPay)}
            hint={`${overview.shiftCount} ca · ${formatMinutes(overview.workedMinutes)}`}
            icon={Clock} tint="butter"
          />
        </StatLink>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Thu và chi 6 tháng" action={<span className="text-xs text-ink-soft">đến {monthLabel(m)}</span>} />
          {ready && <IncomeExpenseChart data={flow} selected={m} />}
        </Card>

        <Card>
          <CardHeader title="Thu nhập trong tháng" action={<Link to="/thu-nhap" className={linkCls}>Chi tiết <ArrowRight className="h-3.5 w-3.5" /></Link>} />
          {ready && overview.income.count === 0 ? (
            <EmptyState icon={TrendingUp} tint="bg-sage/40 text-sage-dark" title="Chưa có thu nhập trong tháng này">
              Thêm ca làm hoặc thu nhập khác để thấy số liệu ở đây.
            </EmptyState>
          ) : (
            <div className="space-y-3 text-sm">
              <div>
                <div className="mb-1 flex justify-between text-xs text-ink-soft"><span>Đã nhận {receivedPct}%</span><span>{overview.income.count} khoản</span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-butter/60"><div className="h-full rounded-full bg-sage-dark" style={{ width: `${receivedPct}%` }} /></div>
              </div>
              <dl className="divide-y divide-ink/5">
                <Row label="Tiền công từ ca làm" value={formatMoney(overview.shiftPay)} />
                <Row label="Thu nhập khác" value={formatMoney(overview.otherIncome)} />
                <Row label="Đã nhận vào ví" value={formatMoney(overview.income.received)} strong="text-sage-dark" />
                <Row label="Chưa nhận" value={formatMoney(overview.income.pending)} strong="text-butter-dark" />
              </dl>
              <p className="text-xs text-ink-soft">Số dự kiến chỉ cộng vào tài khoản khi bạn bấm “Đã nhận” ở trang Thu nhập.</p>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Giao dịch gần nhất" action={<Link to="/tai-khoan" className={linkCls}>Xem ví <ArrowRight className="h-3.5 w-3.5" /></Link>} />
          {ready && activity.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} tint="bg-lavender text-lavender-dark" title="Chưa có giao dịch nào">
              Khoản thu đã nhận, chi tiêu và chuyển tiền sẽ hiện ở đây.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-ink/5">
              {activity.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3 text-sm">
                  <Link to="/tai-khoan/$accountId" params={{ accountId: t.accountId }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl transition hover:bg-lavender/20">
                    <ActivityIcon kind={t.kind} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t.title}</p>
                      <p className="truncate text-xs text-ink-soft">{t.detail} · {formatDate(t.date)}</p>
                    </div>
                  </Link>
                  <span className={`shrink-0 font-medium ${t.kind === 'income' ? 'text-sage-dark' : t.kind === 'expense' ? 'text-blush-dark' : 'text-ink-soft'}`}>
                    {t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''}{formatMoney(t.amount)}
                  </span>
                  {t.kind === 'expense' && (
                    <button type="button" aria-label={`Xoá khoản chi ${t.title}`} onClick={() => setRemoving(t)} className="shrink-0 rounded-lg p-1.5 text-ink-soft transition hover:bg-blush/30 hover:text-blush-dark">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="vm-calendar-card">
          <CardHeader title="Lịch làm" action={<Link to="/lich-lam" className={linkCls}>Mở lịch <ArrowRight className="h-3.5 w-3.5" /></Link>} />
          {today && <div className="mb-4 space-y-4"><FreeSlotsPanel date={today} shifts={shifts} error={shiftsError} onSelectSlot={(date, start, end) => setAddShift({ date, start, end })} /><ScheduleTimeline date={today} shifts={shifts} /></div>}
          {ready && !timeline.last && timeline.upcoming.length === 0 ? (
            <EmptyState icon={CalendarDays} tint="bg-sky text-sky-dark" title="Chưa có ca làm nào">
              <button type="button" onClick={() => setAddShift({ date: today ?? todayIso() })} className={`${linkCls} mt-1`}><CalendarPlus className="h-3.5 w-3.5" /> Thêm ca đầu tiên</button>
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Sắp tới</p>
              {timeline.upcoming.length === 0 ? (
                <p className="rounded-2xl bg-sky/20 p-3 text-sm text-ink-soft">Chưa có ca nào từ hôm nay trở đi.</p>
              ) : (
                <ul className="space-y-2">
                  {timeline.upcoming.map((s) => <ShiftItem key={s.id} shift={s} today={today} />)}
                </ul>
              )}
              {timeline.last && (
                <>
                  <p className="pt-1 text-xs font-medium uppercase tracking-wide text-ink-soft">Ca gần nhất</p>
                  <ul><ShiftItem shift={timeline.last} today={today} muted /></ul>
                </>
              )}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="Tài khoản" action={<Link to="/tai-khoan" className={linkCls}>Quản lý <ArrowRight className="h-3.5 w-3.5" /></Link>} />
          {ready && activeAccounts.length === 0 ? (
            <EmptyState icon={Landmark} tint="bg-lavender text-lavender-dark" title="Chưa có tài khoản nào">
              <Link to="/tai-khoan" className={`${linkCls} mt-1`}>Tạo tài khoản ở Ví & tài khoản</Link>
            </EmptyState>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {activeAccounts.map((a) => {
                const Icon = typeMeta(a.type).icon
                return (
                  <li key={a.id}>
                    <Link to="/tai-khoan/$accountId" params={{ accountId: a.id }} className="flex items-center gap-3 rounded-2xl border border-ink/5 bg-cream/60 p-3 text-sm transition hover:bg-lavender/30">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TINTS[a.color].icon}`}><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{a.name}</span>
                        <span className="block text-xs text-ink-soft">{typeMeta(a.type).label}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{formatMoney(balances[a.id] ?? 0)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {addShift && (
        <AddShiftModal open defaultDate={addShift.date} defaultStart={addShift.start} defaultEnd={addShift.end} onClose={() => setAddShift(null)} onSaved={() => setAddShift(null)} key={`overview-add-${addShift.date}-${addShift.start ?? 'default'}`} />
      )}
      {removing && (
        <ConfirmModal title="Xoá khoản chi?" icon={Trash2} tint="blush" confirmLabel="Xoá khoản chi" danger onClose={() => setRemoving(null)}
          onConfirm={() => wallet.apply((d) => deleteExpense(d, removing.id))}>
          <p>Xoá <b>{removing.title}</b> ({formatMoney(removing.amount)}). Số tiền này sẽ được trả lại vào <b>{removing.accountName}</b>.</p>
        </ConfirmModal>
      )}
    </div>
  )
}

function StatLink({ to, label, children }: { to: '/tai-khoan' | '/thu-nhap' | '/lich-lam'; label: string; children: ReactNode }) {
  return (
    <Link to={to} aria-label={label} className="block rounded-3xl transition hover:-translate-y-0.5 hover:shadow-soft">
      {children}
    </Link>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: string }) {
  return (
    <div className="flex justify-between gap-3 py-2">
      <dt className="text-ink-soft">{label}</dt>
      <dd className={`font-medium ${strong ?? ''}`}>{value}</dd>
    </div>
  )
}

function EmptyState({ icon: Icon, tint, title, children }: { icon: typeof Wallet; tint: string; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <span className={`grid h-11 w-11 place-items-center rounded-2xl ${tint}`}><Icon className="h-5 w-5" /></span>
      <p className="text-sm font-medium">{title}</p>
      <div className="max-w-xs text-xs text-ink-soft">{children}</div>
    </div>
  )
}

function ActivityIcon({ kind }: { kind: Activity['kind'] }) {
  const map = {
    income: { Icon: PlusCircle, cls: 'bg-sage/40 text-sage-dark' },
    expense: { Icon: MinusCircle, cls: 'bg-blush/60 text-blush-dark' },
    transfer: { Icon: ArrowLeftRight, cls: 'bg-lavender text-lavender-dark' },
  }[kind]
  return <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${map.cls}`}><map.Icon className="h-4 w-4" /></span>
}

function ShiftItem({ shift: s, today, muted = false }: { shift: WorkShift; today: string | null; muted?: boolean }) {
  return (
    <li>
      <Link
        to="/lich-lam" search={{ shift: s.id }} style={scheduleStyle(s)}
        className={`flex items-center gap-3 rounded-2xl p-3 transition ${muted ? 'bg-cream/80 hover:bg-sky/30' : 'bg-sky/40 hover:bg-sky/60'}`}
      >
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/80 text-center text-xs leading-tight">
          <span><b className="block text-sm">{s.date === today ? 'Nay' : weekdayLabel(s.date)}</b>{formatDayMonth(s.date)}</span>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">{kindLabels[scheduleKind(s)]} · {formatClockTime(s.start)} – {formatClockTime(s.end)}</p>
          <p className="truncate text-xs text-ink-soft">{s.place || 'Chưa ghi nơi làm'}</p>
        </div>
        <span className="shrink-0 text-sm font-semibold">{isPaidWork(s) ? formatMoney(shiftPay(s)) : kindLabels[scheduleKind(s)]}</span>
      </Link>
    </li>
  )
}
