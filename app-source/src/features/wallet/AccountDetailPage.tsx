import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, Eye, EyeOff, Minus, Pencil, Plus, Sparkles, SlidersHorizontal, Trash2,
  type LucideIcon,
} from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import { TINTS } from '@/lib/tints'
import { formatDate, primaryBtn, secondaryBtn, typeMeta } from './accountMeta'
import { useAccountDialogs } from './useAccountDialogs'
import { useWallet } from './useWallet'
import { formatMoney, HISTORY_KIND_LABEL, historyFor, type HistoryKind } from './walletLogic'

const KIND_STYLE: Record<HistoryKind, { icon: LucideIcon; cls: string }> = {
  opening: { icon: Sparkles, cls: 'bg-sage/40 text-sage-dark' },
  adjustment: { icon: SlidersHorizontal, cls: 'bg-butter text-butter-dark' },
  transfer_in: { icon: ArrowDownLeft, cls: 'bg-sky text-sky-dark' },
  transfer_out: { icon: ArrowUpRight, cls: 'bg-blush/60 text-blush-dark' },
  income: { icon: Plus, cls: 'bg-sage/40 text-sage-dark' },
  expense: { icon: Minus, cls: 'bg-blush/60 text-blush-dark' },
}

export default function AccountDetailPage({ accountId }: { accountId: string }) {
  const navigate = useNavigate()
  const wallet = useWallet()
  const dialogs = useAccountDialogs(wallet, { onDeleted: () => void navigate({ to: '/tai-khoan' }) })
  const account = wallet.accounts.find((a) => a.id === accountId)

  const back = (
    <Link to="/tai-khoan" className="inline-flex items-center gap-1.5 text-sm text-ink-soft transition hover:text-ink">
      <ArrowLeft className="h-4 w-4" /> Ví & tài khoản
    </Link>
  )

  if (!wallet.ready) return <div className="space-y-6">{back}</div>

  if (!account) {
    return (
      <div className="space-y-6">
        {back}
        <Card className="py-14 text-center">
          <p className="font-medium">Không tìm thấy tài khoản</p>
          <p className="mt-1 text-sm text-ink-soft">Tài khoản có thể đã bị xoá.</p>
        </Card>
      </div>
    )
  }

  const meta = typeMeta(account.type)
  const Icon = meta.icon
  const tint = TINTS[account.color]
  const balance = wallet.balances[account.id] ?? 0
  const history = historyFor(account.id, wallet.data)
  const archived = account.archivedAt !== null
  const canTransfer = !archived && wallet.activeAccounts.length >= 2

  return (
    <div className="space-y-6">
      {back}

      <section className={`rounded-3xl p-5 sm:p-6 ${tint.soft}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-3xl ${tint.icon}`}><Icon className="h-6 w-6" /></span>
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
                <span className="break-words">{account.name}</span>
                {archived && <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-medium text-ink-soft">Đã ẩn</span>}
              </h1>
              <p className="text-sm text-ink-soft">{meta.label} · Tạo ngày {formatDate(account.createdAt)}</p>
              <p className="mt-0.5 text-sm text-ink-soft">{account.note ? `Ghi chú: ${account.note}` : 'Chưa có ghi chú'}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-sm text-ink-soft">Số dư hiện tại</p>
            <p className="text-3xl font-semibold tracking-tight">{formatMoney(balance)}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {archived ? (
            <button type="button" onClick={() => wallet.restoreAccount(account.id)} className={primaryBtn}>
              <Eye className="h-4 w-4" /> Hiện lại tài khoản
            </button>
          ) : (
            <>
              <button
                type="button" onClick={() => dialogs.openTransfer(account.id)} disabled={!canTransfer}
                title={canTransfer ? undefined : 'Cần ít nhất 2 tài khoản để chuyển tiền'}
                className={primaryBtn}
              >
                <ArrowLeftRight className="h-4 w-4" /> Chuyển tiền
              </button>
              <button type="button" onClick={() => dialogs.openAdjust(account)} className={secondaryBtn}>
                <SlidersHorizontal className="h-4 w-4" /> Điều chỉnh số dư
              </button>
              <button type="button" onClick={() => dialogs.openEdit(account)} className={secondaryBtn}>
                <Pencil className="h-4 w-4" /> Chỉnh sửa
              </button>
              <button type="button" onClick={() => dialogs.openRemove(account)} className={`${secondaryBtn} hover:text-blush-dark`}>
                {wallet.removalPlan(account.id) === 'archive' ? <EyeOff className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />} Xoá
              </button>
            </>
          )}
        </div>
      </section>

      <Card>
        <CardHeader title="Lịch sử biến động số dư" />
        {history.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-soft">Chưa có biến động nào.</p>
        ) : (
          <>
            {/* Bảng trên màn hình rộng */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink/5 text-left text-xs text-ink-soft">
                    <th className="py-2 pr-3 font-medium">Ngày</th>
                    <th className="py-2 pr-3 font-medium">Nội dung</th>
                    <th className="py-2 pr-3 font-medium">Loại giao dịch</th>
                    <th className="py-2 pr-3 text-right font-medium">Tiền vào</th>
                    <th className="py-2 pr-3 text-right font-medium">Tiền ra</th>
                    <th className="py-2 text-right font-medium">Số dư sau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {history.map((h) => {
                    const s = KIND_STYLE[h.kind]
                    const KindIcon = s.icon
                    return (
                      <tr key={h.id} className="align-middle">
                        <td className="whitespace-nowrap py-3 pr-3 text-ink-soft">{formatDate(h.date)}</td>
                        <td className="py-3 pr-3">
                          <p className="font-medium">{h.title}</p>
                          {h.note && <p className="text-xs text-ink-soft">{h.note}</p>}
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>
                            <KindIcon className="h-3.5 w-3.5" /> {HISTORY_KIND_LABEL[h.kind]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right font-medium text-sage-dark">{h.amountIn ? `+${formatMoney(h.amountIn)}` : ''}</td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right font-medium text-blush-dark">{h.amountOut ? `−${formatMoney(h.amountOut)}` : ''}</td>
                        <td className="whitespace-nowrap py-3 text-right">{formatMoney(h.balanceAfter)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Danh sách trên điện thoại */}
            <ul className="divide-y divide-ink/5 md:hidden">
              {history.map((h) => {
                const s = KIND_STYLE[h.kind]
                const KindIcon = s.icon
                return (
                  <li key={h.id} className="flex items-start gap-3 py-3 text-sm">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${s.cls}`}><KindIcon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{h.title}</p>
                      <p className="text-xs text-ink-soft">{HISTORY_KIND_LABEL[h.kind]} · {formatDate(h.date)}</p>
                      {h.note && <p className="text-xs text-ink-soft">{h.note}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`font-medium ${h.amountIn ? 'text-sage-dark' : 'text-blush-dark'}`}>
                        {h.amountIn ? `+${formatMoney(h.amountIn)}` : `−${formatMoney(h.amountOut)}`}
                      </p>
                      <p className="text-xs text-ink-soft">Còn {formatMoney(h.balanceAfter)}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>

      {dialogs.element}
    </div>
  )
}
