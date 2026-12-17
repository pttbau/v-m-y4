import { BarChart3 } from 'lucide-react'
import { formatMoney } from '@/features/wallet/walletLogic'
import type { FlowPoint } from './dashboardLogic'

/** Biểu đồ cột thuần CSS: Thu = tiền thực nhận vào ví, Chi = chi tiêu đã ghi. Chuyển tiền không tính. */
export default function IncomeExpenseChart({ data, selected }: { data: FlowPoint[]; selected: string }) {
  const max = Math.max(0, ...data.flatMap((d) => [d.income, d.expense]))
  if (max === 0) {
    return (
      <div className="flex h-52 flex-col items-center justify-center gap-2 text-center">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lavender text-lavender-dark"><BarChart3 className="h-5 w-5" /></span>
        <p className="text-sm font-medium">Chưa có khoản thu hoặc chi nào trong 6 tháng này</p>
        <p className="max-w-xs text-xs text-ink-soft">Biểu đồ hiện khi bạn đánh dấu “Đã nhận” một khoản thu nhập hoặc ghi chi tiêu.</p>
      </div>
    )
  }
  const pct = (n: number) => (n > 0 ? Math.max(3, (n / max) * 100) : 0)
  return (
    <div>
      <div className="flex gap-2 sm:gap-3">
        {data.map((d) => (
          <div key={d.month} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-44 w-full items-end justify-center gap-1">
              <div className="w-full max-w-[18px] rounded-t-lg bg-sage" style={{ height: `${pct(d.income)}%` }} title={`Thu: ${formatMoney(d.income)}`} />
              <div className="w-full max-w-[18px] rounded-t-lg bg-blush" style={{ height: `${pct(d.expense)}%` }} title={`Chi: ${formatMoney(d.expense)}`} />
            </div>
            <span className={`rounded-md px-1.5 text-xs ${d.month === selected ? 'bg-sage/30 font-semibold text-sage-dark' : 'text-ink-soft'}`}>{d.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-sage" />Thu (đã nhận)</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-blush" />Chi</span>
      </div>
    </div>
  )
}
