import { useEffect, useState, type FormEvent } from 'react'
import Card from '@/components/common/Card'
import { monthLabel } from '@/components/common/MonthSwitcher'
import { useShifts, type WorkShift } from '@/features/shifts/useShifts'
import { useWallet } from '@/features/wallet/useWallet'
import { formatMoney } from '@/features/wallet/walletLogic'
import { formatMinutes } from '@/features/shifts/shiftPay'
import { financeScopeEpoch } from '@/lib/financeStorage'
import { useCloudAccount } from '@/features/settings/CloudAccountProvider'
import { formatVietnamDateTime, vietnamIsoDate } from '@/lib/vietnamTime'
import { adjustmentLabels, correctShift, previewPayroll, type Adjustment, type AdjustmentType, type Correction } from './payrollLogic'

const field = 'w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sage-dark'
const button = 'rounded-xl bg-sage/30 px-4 py-2 text-sm font-medium text-ink hover:bg-sage/50 disabled:opacity-50'
function parseAmount(text: string): number {
  if (!/^-?\d+$/.test(text)) throw new Error('Nhập số nguyên VND, không dùng dấu phân cách.')
  const value = Number(text)
  if (!Number.isSafeInteger(value)) throw new Error('Số tiền vượt giới hạn an toàn.')
  return value
}
export default function PayrollPage() {
  const { shifts, error } = useShifts()
  const wallet = useWallet()
  const cloud = useCloudAccount()
  const [month, setMonth] = useState('')
  const [scope, setScope] = useState(financeScopeEpoch)
  useEffect(() => { setMonth(vietnamIsoDate().slice(0, 7)); const timer = window.setInterval(() => setScope(financeScopeEpoch()), 250); return () => clearInterval(timer) }, [])
  if (!month || !wallet.ready) return <p>Đang đọc dữ liệu…</p>
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-semibold">Đối soát lương</h1><p className="mt-1 text-sm text-ink-soft">Kiểm tra tiền công theo tháng, giữ nguyên phép tính từ ca làm.</p></header>
    <div className="rounded-2xl border border-butter-dark/20 bg-butter/30 p-4 text-sm" role="note">Bản nháp xem trước — chưa lưu lịch sử chính thức, chưa cộng tiền vào ví. Thay tháng, đổi tài khoản đăng nhập hoặc rời trang sẽ mất bản nháp.</div>
    <label className="block max-w-xs text-sm font-medium">Tháng đối soát<input aria-label="Tháng đối soát" type="month" min="1000-01" max="9999-12" className={`${field} mt-2`} value={month} onChange={e => { if (e.target.value && window.confirm('Đổi tháng sẽ xóa bản nháp và lịch sử sửa trong phiên này. Tiếp tục?')) setMonth(e.target.value) }} /></label>
    {cloud.blocked ? <p role="alert">Dữ liệu tài khoản chưa sẵn sàng. Hãy giải quyết đăng nhập hoặc xung đột trước khi lập nháp.</p> : error || wallet.error ? <p role="alert">Không thể đọc dữ liệu an toàn: {error || wallet.error}</p> : <Draft key={`${cloud.user?.id ?? 'local'}:${scope}:${month}`} month={month} shifts={shifts} wallet={wallet} />}
  </div>
}
function Draft({ month, shifts, wallet }: { month: string; shifts: WorkShift[]; wallet: ReturnType<typeof useWallet> }) {
  const [corrections, setCorrections] = useState<Correction[]>([])
  const [adjustments, setAdjustments] = useState<Adjustment[]>([])
  const [actual, setActual] = useState('0')
  const [differenceNote, setDifferenceNote] = useState('')
  const [account, setAccount] = useState('')
  const [issue, setIssue] = useState('')
  const [editing, setEditing] = useState<WorkShift | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [kind, setKind] = useState<AdjustmentType>('bonus')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [note, setNote] = useState('')
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    if (corrections.length || adjustments.length || actual !== '0' || differenceNote) window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [corrections, adjustments, actual, differenceNote])
  let result: ReturnType<typeof previewPayroll> | null = null
  let validation = ''
  try { result = previewPayroll({ month, shifts, wallet: wallet.data, now, claimedShiftIds: [], corrections, adjustments, actual: parseAmount(actual) }) }
  catch (e) { validation = e instanceof Error ? e.message : 'Không thể tính bản nháp.' }
  const saveCorrection = (e: FormEvent) => {
    e.preventDefault()
    try {
      const live = shifts.find(s => s.id === editing?.id)
      if (!live || !result?.items.some(i => i.shift.id === live.id)) throw new Error('Ca không còn đủ điều kiện.')
      setCorrections(correctShift(live, corrections, parseAmount(amount), reason, crypto.randomUUID(), new Date()))
      setEditing(null); setIssue('')
    } catch (e) { setIssue((e as Error).message) }
  }
  const addAdjustment = (e: FormEvent) => {
    e.preventDefault()
    try {
      const value = parseAmount(adjustmentAmount)
      const next = [...adjustments, { id: crypto.randomUUID(), type: kind, amount: value, note: note.trim() }]
      previewPayroll({ month, shifts, wallet: wallet.data, now, claimedShiftIds: [], corrections, adjustments: next, actual: parseAmount(actual) })
      setAdjustments(next); setAdjustmentAmount(''); setNote(''); setIssue('')
    } catch (e) { setIssue((e as Error).message) }
  }
  return <div className="space-y-6">
    <p className="text-sm text-ink-soft">{monthLabel(month)} · Tính theo ngày bắt đầu ca, giờ Việt Nam. Chưa kết nối danh sách kỳ đã chốt trên máy chủ.</p>
    {(validation || issue) && <p role="alert" className="rounded-xl bg-rose/30 p-3 text-sm">{validation || issue}</p>}
    <button className={button} onClick={() => { setCorrections([]); setAdjustments([]); setActual('0'); setDifferenceNote(''); setEditing(null); setIssue('') }}>Tạo lại bản nháp</button>
    {result && <Card><h2 className="mb-4 font-semibold">Ca đủ điều kiện ({result.items.length}) · {formatMinutes(result.minutes)}</h2>
      {!result.items.length && <p className="text-sm text-ink-soft">Không có ca chưa nhận đã kết thúc trong tháng này.</p>}
      <div className="divide-y divide-ink/10">{result.items.map(item => <div key={item.shift.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div><p className="font-medium">{item.shift.date.split('-').reverse().join('/')} {item.shift.place && `· ${item.shift.place}`}</p><p className="mt-1 text-sm text-ink-soft">{item.shift.start}–{item.shift.end} · {formatMinutes(item.minutes)}</p></div>
        <div className="text-sm"><p>Gốc: {formatMoney(item.original)}</p><p className="font-semibold">Sau sửa: {formatMoney(item.corrected)}</p></div>
        <button className={button} onClick={() => { setEditing(item.shift); setAmount(String(item.corrected)); setReason(''); setIssue('') }}>Sửa lương ca {item.shift.date}</button>
      </div>)}</div>
      {!!result.excluded.length && <details className="mt-4 text-sm"><summary>Ca không đưa vào bản nháp ({result.excluded.length})</summary><ul className="mt-2 space-y-2">{result.excluded.map(i => <li key={i.shift.id}>{i.shift.date} · {i.shift.place}: {i.reason}</li>)}</ul></details>}
    </Card>}
    {editing && <Card><form onSubmit={saveCorrection} className="space-y-3"><h2 className="font-semibold">Sửa lương ca {editing.date} — bản nháp</h2><label className="block text-sm">Lương thay thế (VND)<input className={field} value={amount} onChange={e => setAmount(e.target.value)} inputMode="numeric" required /></label><label className="block text-sm">Lý do bắt buộc<textarea className={field} value={reason} onChange={e => setReason(e.target.value)} required /></label><button className={button}>Ghi vào bản nháp</button> <button type="button" className={button} onClick={() => setEditing(null)}>Đóng</button></form></Card>}
    <Card><h2 className="mb-3 font-semibold">Điều chỉnh riêng</h2><form onSubmit={addAdjustment} className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Loại<select className={field} value={kind} onChange={e => setKind(e.target.value as AdjustmentType)}>{Object.entries(adjustmentLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">Số tiền có dấu (VND)<input className={field} value={adjustmentAmount} onChange={e => setAdjustmentAmount(e.target.value)} placeholder="Khấu trừ nhập số âm" required /></label><label className="text-sm sm:col-span-2">Ghi chú tùy chọn<input className={field} value={note} onChange={e => setNote(e.target.value)} /></label><button className={button}>Thêm điều chỉnh</button></form><ul className="mt-4 space-y-2 text-sm">{adjustments.map(a => <li key={a.id}>{adjustmentLabels[a.type]}: {formatMoney(a.amount)} {a.note && `· ${a.note}`} <button className="underline" onClick={() => setAdjustments(adjustments.filter(i => i.id !== a.id))}>Bỏ khỏi nháp</button></li>)}</ul></Card>
    <Card><h2 className="mb-4 font-semibold">Đối chiếu dự kiến và thực nhận</h2><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Tiền thực nhận (VND)<input id="payroll-actual" className={field} value={actual} onChange={e => setActual(e.target.value)} inputMode="numeric" /></label><label className="text-sm">Tài khoản nhận dự kiến<select className={field} value={account} onChange={e => setAccount(e.target.value)}><option value="">Chọn tài khoản hiện có</option>{wallet.activeAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label></div>
      <button type="button" className={`${button} mt-3`} onClick={() => document.getElementById('payroll-actual')?.focus()}>Điều chỉnh số lương thực nhận</button>
      <label className="mt-4 block text-sm">Lý do chênh lệch (tùy chọn, chỉ lưu trong nháp)<textarea className={field} value={differenceNote} onChange={e => setDifferenceNote(e.target.value)} /></label>
      {result && <p role="status" className="mt-4 font-semibold">{result.difference === 0 ? 'Khớp thực tế' : `${result.difference < 0 ? 'Thiếu' : 'Dư'} ${formatMoney(Math.abs(result.difference))}`}</p>}
      {result && <dl className="mt-5 divide-y divide-ink/10 text-sm">{[['Lương gốc', result.original], ['Lương sau sửa', result.corrected], ['Điều chỉnh', result.adjustmentTotal], ['Dự kiến cuối cùng', result.expected], ['Thực nhận', result.actual], [`Chênh lệch · ${result.status}`, result.difference]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3"><dt>{label}</dt><dd className="font-semibold tabular-nums">{formatMoney(value as number)}</dd></div>)}</dl>}
      <button disabled className={`${button} mt-4`} aria-describedby="confirmation-limit">Chốt lương — chưa khả dụng</button><p id="confirmation-limit" className="mt-2 text-sm text-ink-soft">Chỉ mở sau khi backend nguyên tử, chống nhận trùng và kiểm thử phân quyền hoàn tất. Chưa có giao dịch ví nào được tạo.</p>
    </Card>
    <Card><h2 className="font-semibold">Lịch sử sửa trong bản nháp ({corrections.length})</h2><p className="mt-1 text-sm text-ink-soft">Chỉ tồn tại trong phiên này, không phải lịch sử kiểm toán chính thức.</p><ol className="mt-4 space-y-4 text-sm">{corrections.map(c => <li key={c.id} className="border-l-2 border-sage pl-4"><p>{formatVietnamDateTime(c.at)} · Ca {c.shiftId}</p><p>Gốc {formatMoney(c.original)} · Trước {formatMoney(c.previous)} · Sau {formatMoney(c.amount)}</p><p className="mt-1">Lý do: {c.reason}</p></li>)}</ol></Card>
  </div>
}
