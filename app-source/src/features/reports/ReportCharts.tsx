import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { categoryCssColor } from '@/features/expenses/categories'
import { formatMoney } from '@/features/wallet/walletLogic'
import { compactMoney, type CategorySlice, type FlowBucket, type TrendPoint } from './reportLogic'

/** Màu biểu đồ lấy từ token trong styles.css. */
export const CHART = {
  income: 'var(--vm-sage-dark)',
  expense: 'var(--vm-blush-dark)',
  previous: 'var(--vm-ink-soft)',
  grid: 'var(--border)',
  tick: 'var(--vm-ink-soft)',
}

interface TipItem { name?: string | number; value?: number | string | null; color?: string; dataKey?: string | number }
function MoneyTooltip({ active, payload, label, names }: { active?: boolean; payload?: TipItem[]; label?: string; names: Record<string, string> }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-ink/5 bg-white px-3 py-2 text-xs shadow-soft">
      {label && <p className="mb-1 font-medium text-ink">{label}</p>}
      {payload.filter((p) => p.value !== null && p.value !== undefined).map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-1.5 text-ink-soft">
          <i className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {names[String(p.dataKey)] ?? p.name}: <b className="text-ink">{formatMoney(Number(p.value))}</b>
        </p>
      ))}
    </div>
  )
}

const axis = { tick: { fill: CHART.tick, fontSize: 11 }, tickLine: false, axisLine: false } as const

export function FlowChart({ data }: { data: FlowBucket[] }) {
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axis} width={48} tickFormatter={compactMoney} />
          <Tooltip cursor={{ fill: 'var(--muted)' }} content={<MoneyTooltip names={{ income: 'Thu (đã nhận)', expense: 'Chi' }} />} />
          <Bar dataKey="income" fill={CHART.income} radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Bar dataKey="expense" fill={CHART.expense} radius={[6, 6, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryDonut({ data, selected, onSelect }: { data: CategorySlice[]; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="total" nameKey="label" innerRadius="58%" outerRadius="92%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none"
            onClick={(d: { id?: string }) => d.id && onSelect(d.id)} className="cursor-pointer">
            {data.map((c) => (
              <Cell key={c.id} fill={categoryCssColor(c.category)} opacity={selected && selected !== c.id ? 0.35 : 1} />
            ))}
          </Pie>
          <Tooltip content={<MoneyTooltip names={{ total: 'Đã chi' }} />} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TrendChart({ data, prevName }: { data: TrendPoint[]; prevName: string }) {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axis} width={48} tickFormatter={compactMoney} />
          <Tooltip content={<MoneyTooltip names={{ current: 'Kỳ này (cộng dồn)', previous: `${prevName[0]!.toUpperCase()}${prevName.slice(1)} (cộng dồn)` }} />} />
          <Line type="monotone" dataKey="previous" stroke={CHART.previous} strokeDasharray="4 4" strokeWidth={2} dot={false} connectNulls={false} />
          <Line type="monotone" dataKey="current" stroke={CHART.expense} strokeWidth={2.5} dot={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
