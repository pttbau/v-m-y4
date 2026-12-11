import DateInput from '@/components/common/DateInput'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownRight, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, CircleDashed, Receipt, Scale, TrendingDown, TrendingUp, Wallet, X,
} from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import StatCard from '@/components/common/StatCard'
import { useShifts } from '@/features/shifts/useShifts'
import { formatDate, inputClass } from '@/features/wallet/accountMeta'
import { useWallet } from '@/features/wallet/useWallet'
import { formatMoney, todayIso } from '@/features/wallet/walletLogic'
import { CategoryDonut, CHART, FlowChart, TrendChart } from './ReportCharts'
import {
  buildReport, percentChange, periodFor, periodLabel, previousLabel, shiftPeriod, spendingTrend, type CategorySlice, type Period, type PeriodKind,
} from './reportLogic'

const KINDS: { value: PeriodKind; label: string }[] = [
  { value: 'week', label: 'Tuần' },
  { value: 'month', label: 'Tháng' },
  { value: 'year', label: 'Năm' },
  { value: 'custom', label: 'Tự chọn' },
]
const chip = (active: boolean) =>
  `rounded-xl px-3 py-1.5 text-sm font-medium transition ${active ? 'bg-sage/30 text-sage-dark' : 'text-ink-soft hover:bg-lavender/40'}`
const navBtn = 'rounded-xl p-2 text-ink-soft transition hover:bg-lavender/40 hover:text-ink'

/** "+12% so với tháng trước" */
function changeHint(cur: number, prev: number, prevName: string) {
  const pct = percentChange(cur, prev)
  if (pct === null) return prev === 0 && cur === 0 ? `Bằng ${prevName}` : `${prevName[0]!.toUpperCase()}${prevName.slice(1)}: 0đ`
  if (pct === 0) return `Bằng ${prevName}`
  return `${pct > 0 ? '+' : ''}${pct}% so với ${prevName}`
}

export default function ReportsPage() {
  const { shifts } = useShifts()
  const wallet = useWallet()
  const [period, setPeriod] = useState<Period | null>(null)
  const [selectedCat, setSelectedCat] = useState<string | null>(null)

  useEffect(() => setPeriod(periodFor('month', todayIso())), [])

  const report = useMemo(() => (period ? buildReport(shifts, wallet.data, period) : null), [shifts, wallet.data, period])
  const prev = useMemo(() => (period ? buildReport(shifts, wallet.data, shiftPeriod(period, -1)) : null), [shifts, wallet.data, period])

  const changeKind = (k: PeriodKind) => {
    if (!period) return
    setSelectedCat(null)
    if (k === 'custom') return setPeriod({ kind: 'custom', from: period.from, to: period.to })
    // Giữ mốc gần với kỳ đang xem: hôm nay nếu nằm trong kỳ, không thì ngày đầu kỳ.
    const t = todayIso()
    setPeriod(periodFor(k, t >= period.from && t <= period.to ? t : period.from))
  }
  const step = (dir: 1 | -1) => { if (period) { setSelectedCat(null); setPeriod(shiftPeriod(period, dir)) } }
  const setCustom = (key: 'from' | 'to', v: string) => {
    if (!period || !v) return
    const next = { ...period, kind: 'custom' as const, [key]: v }
    if (next.from > next.to) { if (key === 'from') next.to = v; else next.from = v }
    setSelectedCat(null)
    setPeriod(next)
  }

  const ready = wallet.ready && report !== null && prev !== null && period !== null
  const prevName = period ? previousLabel(period.kind) : 'kỳ trước'
  const hasData = !!report && (report.received > 0 || report.expense > 0 || report.income.count > 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Báo cáo</h1>
          <p className="mt-1 text-sm text-ink-soft">Tiền đến từ đâu, đi về đâu và bạn còn bao nhiêu.</p>
        </div>
        <div className="inline-flex rounded-2xl border border-ink/5 bg-white/80 p-1 shadow-soft" role="group" aria-label="Chọn loại kỳ">
          {KINDS.map((k) => (
            <button key={k.value} type="button" className={chip(period?.kind === k.value)} aria-pressed={period?.kind === k.value} onClick={() => changeKind(k.value)}>
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {period && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-2xl border border-ink/5 bg-white/80 p-1 shadow-soft">
            <button type="button" aria-label="Kỳ trước" onClick={() => step(-1)} className={navBtn}><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-40 px-2 text-center text-sm font-medium">{periodLabel(period)}</span>
            <button type="button" aria-label="Kỳ sau" onClick={() => step(1)} className={navBtn}><ChevronRight className="h-4 w-4" /></button>
          </div>
          {period.kind === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2" htmlFor="date-reports-ReportsPage-1"><span className="text-ink-soft">Từ</span>
                <span className="block w-40"><DateInput id="date-reports-ReportsPage-1" aria-label="Từ ngày" value={period.from} onChange={(value) => setCustom('from', value)} className={inputClass} /></span>
              </label>
              <label className="flex items-center gap-2" htmlFor="date-reports-ReportsPage-2"><span className="text-ink-soft">đến</span>
                <span className="block w-40"><DateInput id="date-reports-ReportsPage-2" aria-label="Đến ngày" value={period.to} onChange={(value) => setCustom('to', value)} className={inputClass} /></span>
              </label>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Thu nhập thực nhận" value={formatMoney(report?.received ?? 0)} icon={TrendingUp} tint="sage"
          hint={ready ? changeHint(report.received, prev.received, prevName) : ''} />
        <StatCard label="Chi tiêu" value={formatMoney(report?.expense ?? 0)} icon={TrendingDown} tint="blush"
          hint={ready ? changeHint(report.expense, prev.expense, prevName) : ''} />
        <StatCard label="Chênh lệch thu – chi" value={`${(report?.net ?? 0) > 0 ? '+' : ''}${formatMoney(report?.net ?? 0)}`} icon={Scale} tint="butter"
          hint={report && report.net < 0 ? 'Chi nhiều hơn thu' : 'Thu thực nhận − chi tiêu'} />
        <StatCard label="Tổng số dư hiện tại" value={formatMoney(report?.balance ?? 0)} icon={Wallet} tint="lavender" hint="Tất cả tài khoản đang dùng" />
      </div>

      {ready && !hasData ? (
        <Card className="flex flex-col items-center gap-2 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender text-lavender-dark"><BarChart3 className="h-5 w-5" /></span>
          <p className="font-medium">Chưa có thu nhập hay chi tiêu nào trong {periodLabel(period).toLowerCase()}</p>
          <p className="max-w-sm text-sm text-ink-soft">
            Thêm ca ở <Link to="/lich-lam" className="font-medium text-sage-dark underline">Lịch làm</Link>, ghi khoản chi ở{' '}
            <Link to="/chi-tieu" className="font-medium text-sage-dark underline">Chi tiêu</Link> hoặc chọn kỳ khác.
          </p>
        </Card>
      ) : ready ? (
        <>
          <Card>
            <CardHeader title="Thu và chi theo thời gian" action={<Legend items={[['Thu (đã nhận)', CHART.income], ['Chi', CHART.expense]]} />} />
            <FlowChart data={report.flow} />
            <p className="mt-2 text-xs text-ink-soft">Chuyển tiền giữa các tài khoản của bạn không tính là thu hay chi.</p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader title="Chi tiêu theo danh mục" />
              {report.categories.length === 0 ? (
                <EmptyLine icon={Receipt} text="Chưa có khoản chi nào trong kỳ này." />
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-[1fr_1.3fr]">
                  <CategoryDonut data={report.categories} selected={selectedCat} onSelect={(id) => setSelectedCat((c) => (c === id ? null : id))} />
                  <ul className="space-y-1">
                    {report.categories.map((c) => (
                      <li key={c.id}>
                        <button type="button" onClick={() => setSelectedCat((s) => (s === c.id ? null : c.id))} aria-pressed={selectedCat === c.id}
                          className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm transition ${selectedCat === c.id ? 'bg-lavender/50' : 'hover:bg-lavender/30'}`}>
                          <i data-cat={c.category.color} className="cat-dot h-2.5 w-2.5 shrink-0 rounded-full" />
                          <span className="flex-1 truncate">{c.label} <span className="text-xs text-ink-soft">· {c.count} khoản</span></span>
                          <span className="text-xs text-ink-soft">{Math.round(c.share * 100)}%</span>
                          <span className="w-24 text-right font-medium">{formatMoney(c.total)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedCat && report.categories.some((c) => c.id === selectedCat) && (
                <CategoryExpenses slice={report.categories.find((c) => c.id === selectedCat)!} onClose={() => setSelectedCat(null)} />
              )}
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Phân tích chi tiêu" />
              <dl className="space-y-0 text-sm">
                <Row label="Danh mục chi nhiều nhất" value={report.categories[0] ? `${report.categories[0].label} · ${formatMoney(report.categories[0].total)}` : '—'} />
                <Row label="Khoản chi lớn nhất" value={report.largestExpense ? `${report.largestExpense.title} · ${formatMoney(report.largestExpense.amount)}` : '—'}
                  sub={report.largestExpense ? formatDate(report.largestExpense.date) : undefined} />
                <Row label="Số giao dịch chi" value={String(report.expenseCount)} />
                <Row label="Trung bình mỗi giao dịch" value={formatMoney(report.avgExpense)} />
                <Row label={`Chi ${prevName}`} value={formatMoney(prev.expense)} />
              </dl>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader title="Xu hướng chi tiêu" action={<Legend items={[['Kỳ này', CHART.expense], [prevName[0]!.toUpperCase() + prevName.slice(1), CHART.previous]]} />} />
              <TrendChart data={spendingTrend(report.flow, prev.flow, todayIso())} prevName={prevName} />
              <p className="mt-2 text-xs text-ink-soft">Tổng chi cộng dồn từ đầu kỳ, đặt cạnh {prevName} để so sánh.</p>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Phân tích thu nhập" action={<Link to="/thu-nhap" className="text-xs font-medium text-sage-dark hover:underline">Chi tiết</Link>} />
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-soft">Tiền đã về ví trong kỳ</p>
              <dl className="mb-4 text-sm">
                <Row label="Từ ca làm" value={formatMoney(report.receivedFromShift)} />
                <Row label="Thu nhập khác" value={formatMoney(report.receivedOther)} />
                <Row label="Tổng thực nhận" value={formatMoney(report.received)} strong
                  sub={changeHint(report.received, prev.received, prevName)} />
              </dl>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-soft">Khoản thu phát sinh trong kỳ</p>
              <dl className="text-sm">
                <Row label={`Từ ca làm (${report.income.shiftCount} ca)`} value={formatMoney(report.income.expectedFromShift)} />
                <Row label="Thu nhập khác" value={formatMoney(report.income.expectedOther)} />
                <Row label="Đã nhận" value={formatMoney(report.income.received)} icon={<ArrowUpRight className="h-3.5 w-3.5 text-sage-dark" />} />
                <Row label="Chưa nhận" value={formatMoney(report.income.pending)} icon={<CircleDashed className="h-3.5 w-3.5 text-butter-dark" />} />
              </dl>
              <p className="mt-3 text-xs text-ink-soft">Tiền công chưa nhận không được tính vào thu nhập thực nhận.</p>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  )
}

function CategoryExpenses({ slice, onClose }: { slice: CategorySlice; onClose: () => void }) {
  const items = slice.items
  return (
    <div className="mt-4 rounded-2xl bg-cream p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium">Khoản chi · {slice.label}</p>
        <button type="button" onClick={onClose} aria-label="Đóng danh sách" className="rounded-full p-1 text-ink-soft hover:bg-ink/5 hover:text-ink"><X className="h-4 w-4" /></button>
      </div>
      <ul className="max-h-64 divide-y divide-ink/5 overflow-y-auto text-sm">
        {items.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate">{e.title}</span>
              <span className="block text-xs text-ink-soft">{formatDate(e.date)}{e.note ? ` · ${e.note}` : ''}</span>
            </span>
            <span className="shrink-0 font-medium text-blush-dark">−{formatMoney(e.amount)}</span>
          </li>
        ))}
      </ul>
      <Link to="/chi-tieu" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-sage-dark hover:underline">
        Sửa hoặc xoá ở trang Chi tiêu <ArrowDownRight className="h-3 w-3 -rotate-90" />
      </Link>
    </div>
  )
}

function Row({ label, value, sub, strong, icon }: { label: string; value: string; sub?: string | undefined; strong?: boolean; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ink/5 py-2 last:border-0">
      <dt className="flex items-center gap-1.5 text-ink-soft">{icon}{label}</dt>
      <dd className="text-right">
        <span className={strong ? 'font-semibold' : 'font-medium'}>{value}</span>
        {sub && <span className="block text-xs text-ink-soft">{sub}</span>}
      </dd>
    </div>
  )
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-ink-soft">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{label}</span>
      ))}
    </div>
  )
}

function EmptyLine({ icon: Icon, text }: { icon: typeof Receipt; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-ink-soft">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-blush/50 text-blush-dark"><Icon className="h-4 w-4" /></span>
      {text}
    </div>
  )
}
