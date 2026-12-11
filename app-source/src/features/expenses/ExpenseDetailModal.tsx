import type { FormEvent } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import Modal from '@/features/wallet/Modal'
import { dangerBtn, formatDate, secondaryBtn } from '@/features/wallet/accountMeta'
import { formatMoney } from '@/features/wallet/walletLogic'
import { methodLabel } from './categories'
import { categoryIcon } from './categoryIcons'
import type { ExpenseRow } from './expenseLogic'
import { formatVietnamDateTime } from '@/lib/vietnamTime'

interface Props {
  row: ExpenseRow
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Xem đầy đủ một khoản chi, từ đây mở sửa hoặc xoá. */
export default function ExpenseDetailModal({ row, onClose, onEdit, onDelete }: Props) {
  const { expense: e, accountName, accountArchived, category: cat } = row
  const noop = (ev: FormEvent) => ev.preventDefault()
  const field = (label: string, value: string) => (
    <div className="flex items-start justify-between gap-4 border-b border-ink/5 py-2 last:border-0">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
  return (
    <Modal
      title="Chi tiết khoản chi" icon={categoryIcon(cat.icon)} tint="blush" onClose={onClose} onSubmit={noop}
      footer={
        <>
          <button type="button" onClick={onDelete} className={dangerBtn}><Trash2 className="h-4 w-4" /> Xoá</button>
          <button type="button" onClick={onEdit} className={secondaryBtn}><Pencil className="h-4 w-4" /> Sửa</button>
        </>
      }
    >
      <div className="rounded-2xl bg-blush/25 p-4 text-center">
        <p className="text-ink-soft">{e.title}</p>
        <p className="mt-1 text-2xl font-semibold text-blush-dark">−{formatMoney(e.amount)}</p>
      </div>
      <dl>
        {field('Ngày chi', formatDate(e.date))}
        {field('Danh mục', cat.label)}
        {field('Trả từ tài khoản', accountArchived ? `${accountName} (đã ẩn)` : accountName)}
        {field('Phương thức', methodLabel(e.method) || 'Không ghi')}
        {field('Ghi chú', e.note || '—')}
        {field('Ghi lúc', formatVietnamDateTime(e.createdAt))}
      </dl>
    </Modal>
  )
}
