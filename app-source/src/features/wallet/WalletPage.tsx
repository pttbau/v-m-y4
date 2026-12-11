import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeftRight, ArrowRight, Banknote, ChevronDown, Eye, Landmark, Plus, Smartphone, Wallet } from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import StatCard from '@/components/common/StatCard'
import { TINTS } from '@/lib/tints'
import AccountCard from './AccountCard'
import { formatDate, primaryBtn, secondaryBtn, typeMeta } from './accountMeta'
import { useAccountDialogs } from './useAccountDialogs'
import { useWallet } from './useWallet'
import { formatMoney, recentTransfers } from './walletLogic'

export default function WalletPage() {
  const wallet = useWallet()
  const dialogs = useAccountDialogs(wallet)
  const [showArchived, setShowArchived] = useState(false)
  const { summary, activeAccounts, archivedAccounts, accounts, balances, ready } = wallet
  const transfers = recentTransfers(wallet.data, 5)
  const canTransfer = activeAccounts.length >= 2
  const nameOf = (id: string, snapshot: string) => accounts.find((a) => a.id === id)?.name ?? `${snapshot} (đã xoá)`

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Ví & tài khoản</h1>
          <p className="mt-1 text-sm text-ink-soft">Tiền của bạn đang nằm ở đâu, mỗi nơi bao nhiêu.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button" onClick={() => dialogs.openTransfer()} disabled={!canTransfer}
            title={canTransfer ? undefined : 'Cần ít nhất 2 tài khoản để chuyển tiền'}
            className={secondaryBtn}
          >
            <ArrowLeftRight className="h-4 w-4" /> Chuyển tiền
          </button>
          <button type="button" onClick={dialogs.openCreate} className={primaryBtn}>
            <Plus className="h-4 w-4" /> Thêm tài khoản
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-3xl bg-sage/25 p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sage/40 text-sage-dark"><Wallet className="h-5 w-5" /></span>
            <span className="rounded-full bg-white/70 px-2.5 py-1 text-xs font-medium text-sage-dark">
              {summary.count} tài khoản đang dùng
            </span>
          </div>
          <p className="text-sm text-ink-soft">Tổng số dư</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{formatMoney(summary.total)}</p>
          {summary.byType.other !== 0 && (
            <p className="mt-1 text-xs text-ink-soft">Gồm {formatMoney(summary.byType.other)} ở tài khoản khác</p>
          )}
        </div>
        <StatCard label="Tiền mặt" value={formatMoney(summary.byType.cash)} icon={Banknote} tint="butter" />
        <StatCard label="Ngân hàng" value={formatMoney(summary.byType.bank)} icon={Landmark} tint="sky" />
        <StatCard label="Ví điện tử" value={formatMoney(summary.byType.ewallet)} icon={Smartphone} tint="lavender" />
      </div>

      {ready && activeAccounts.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-3xl bg-sage/40 text-sage-dark"><Wallet className="h-6 w-6" /></span>
          <p className="font-medium">Bạn chưa có tài khoản nào đang dùng</p>
          <p className="max-w-sm text-sm text-ink-soft">
            Thêm tiền mặt, tài khoản ngân hàng hay ví điện tử để biết tổng số tiền bạn đang có.
          </p>
          <button type="button" onClick={dialogs.openCreate} className={`${primaryBtn} mt-2`}>
            <Plus className="h-4 w-4" /> Thêm tài khoản
          </button>
        </Card>
      ) : (
        <section aria-label="Danh sách tài khoản" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {activeAccounts.map((a) => (
            <AccountCard
              key={a.id} account={a} balance={balances[a.id] ?? 0}
              onEdit={() => dialogs.openEdit(a)} onAdjust={() => dialogs.openAdjust(a)} onDelete={() => dialogs.openRemove(a)}
            />
          ))}
        </section>
      )}

      {transfers.length > 0 && (
        <Card>
          <CardHeader title="Chuyển tiền gần đây" />
          <ul className="divide-y divide-ink/5">
            {transfers.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {nameOf(t.fromAccountId, t.fromName)} <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-soft" /> {nameOf(t.toAccountId, t.toName)}
                  </p>
                  <p className="truncate text-xs text-ink-soft">{formatDate(t.date)}{t.note ? ` · ${t.note}` : ''}</p>
                </div>
                <span className="shrink-0 font-medium text-lavender-dark">{formatMoney(t.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {archivedAccounts.length > 0 && (
        <Card>
          <button
            type="button" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-base font-semibold">Tài khoản đã ẩn ({archivedAccounts.length})</span>
            <ChevronDown className={`h-4 w-4 text-ink-soft transition ${showArchived ? 'rotate-180' : ''}`} />
          </button>
          {showArchived && (
            <ul className="mt-3 divide-y divide-ink/5">
              {archivedAccounts.map((a) => {
                const meta = typeMeta(a.type)
                const Icon = meta.icon
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TINTS[a.color].icon} opacity-70`}><Icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.name}</p>
                      <p className="text-xs text-ink-soft">{meta.label}{a.archivedAt ? ` · Ẩn ngày ${formatDate(a.archivedAt)}` : ''}</p>
                    </div>
                    <Link to="/tai-khoan/$accountId" params={{ accountId: a.id }} className="rounded-lg px-2 py-1 text-xs font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink">
                      Xem lịch sử
                    </Link>
                    <button type="button" onClick={() => wallet.restoreAccount(a.id)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-sage-dark transition hover:bg-sage/20">
                      <Eye className="h-3.5 w-3.5" /> Hiện lại
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      )}

      {dialogs.element}
    </div>
  )
}
