import CloudAccountSettings from './CloudAccountSettings'
import GoogleCalendarSettings from './GoogleCalendarSettings'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CloudDownload, FolderCog, LockKeyhole, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import Card, { CardHeader } from '@/components/common/Card'
import { Button } from '@/components/ui/button'
import {
  CATEGORY_COLORS,
  CATEGORY_ICON_KEYS,
  MAX_CATEGORIES,
  OTHER_CATEGORY,
  type CategoryColor,
  type CategoryIconKey,
  type ExpenseCategory,
} from '@/features/expenses/categories'
import { CATEGORY_ICONS, categoryIcon } from '@/features/expenses/categoryIcons'
import type { CategoryInput } from '@/features/expenses/categoryLogic'
import Modal, { FormError } from '@/features/wallet/Modal'
import { dangerBtn, ghostBtn, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { useWallet, type Wallet } from '@/features/wallet/useWallet'
import { useSubmitLock } from '@/hooks/useSubmitLock'

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; category: ExpenseCategory }
  | { kind: 'delete'; category: ExpenseCategory }
  | null

export default function SettingsPage() {
  const wallet = useWallet()
  const [dialog, setDialog] = useState<Dialog>(null)
  const categories = wallet.data.categories

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Cài đặt</h1>
        <p className="mt-1 text-sm text-ink-soft">Tuỳ chỉnh Ví Mây theo cách bạn quản lý tiền hằng ngày.</p>
      </div>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky text-sky-dark">
          <CloudDownload className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Sao lưu &amp; Khôi phục dữ liệu</p>
          <p className="mt-1 text-sm text-ink-soft">Tải dữ liệu ra file JSON hoặc chuyển bản sao sang thiết bị khác.</p>
        </div>
        <Button asChild variant="outline" className="rounded-xl bg-white">
          <Link to="/cai-dat/sao-luu">Mở sao lưu</Link>
        </Button>
      </Card>

      <CloudAccountSettings />
      <GoogleCalendarSettings />
      <Card>
        <CardHeader
          title="Danh mục chi tiêu"
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'create' })}
              disabled={!wallet.ready || categories.length >= MAX_CATEGORIES}
              className={primaryBtn}
            >
              <Plus className="h-4 w-4" /> Thêm danh mục
            </button>
          }
        />
        <div className="mb-5 flex items-start gap-3 rounded-2xl bg-sage/20 px-4 py-3 text-sm">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sage-dark">
            <FolderCog className="h-4 w-4" />
          </span>
          <div>
            <p className="font-medium">Một danh sách dùng ở mọi nơi</p>
            <p className="mt-0.5 text-ink-soft">
              Thay đổi tại đây được cập nhật ngay trong biểu mẫu, bộ lọc Chi tiêu và Báo cáo.
            </p>
          </div>
        </div>

        {wallet.ready && categories.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender text-lavender-dark">
              <Tags className="h-5 w-5" />
            </span>
            <p className="font-medium">Chưa có danh mục</p>
            <p className="text-sm text-ink-soft">Thêm danh mục đầu tiên để phân loại khoản chi.</p>
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {categories.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                usage={wallet.categoryUsage[category.id] ?? 0}
                onEdit={() => setDialog({ kind: 'edit', category })}
                onDelete={() => setDialog({ kind: 'delete', category })}
              />
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-ink-soft">
          {categories.length}/{MAX_CATEGORIES} danh mục · Danh mục “Khác” được giữ lại để bảo vệ dữ liệu chưa phân loại.
        </p>
      </Card>

      {dialog?.kind === 'create' && (
        <CategoryFormModal onClose={() => setDialog(null)} onSubmit={wallet.addCategory} />
      )}
      {dialog?.kind === 'edit' && (
        <CategoryFormModal
          category={dialog.category}
          onClose={() => setDialog(null)}
          onSubmit={(input) => wallet.updateCategory(dialog.category.id, input)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteCategoryModal
          wallet={wallet}
          category={dialog.category}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

function CategoryRow({
  category,
  usage,
  onEdit,
  onDelete,
}: {
  category: ExpenseCategory
  usage: number
  onEdit: () => void
  onDelete: () => void
}) {
  const Icon = categoryIcon(category.icon)
  const protectedCategory = category.id === OTHER_CATEGORY
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-ink/5 bg-cream/60 p-3">
      <span data-cat={category.color} className="cat-chip grid h-11 w-11 shrink-0 place-items-center rounded-xl">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{category.label}</span>
        <span className="text-xs text-ink-soft">
          {usage} khoản chi{protectedCategory ? ' · Danh mục dự phòng' : ''}
        </span>
      </span>
      <button
        type="button"
        onClick={onEdit}
        className="rounded-xl p-2 text-ink-soft transition hover:bg-lavender/50 hover:text-ink"
        aria-label={`Sửa danh mục ${category.label}`}
      >
        <Pencil className="h-4 w-4" />
      </button>
      {protectedCategory ? (
        <span className="grid h-9 w-9 place-items-center text-ink-soft" title="Danh mục này không thể xoá">
          <LockKeyhole className="h-4 w-4" />
        </span>
      ) : (
        <button
          type="button"
          onClick={onDelete}
          className="rounded-xl p-2 text-ink-soft transition hover:bg-blush/50 hover:text-blush-dark"
          aria-label={`Xoá danh mục ${category.label}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </li>
  )
}

function CategoryFormModal({
  category,
  onClose,
  onSubmit,
}: {
  category?: ExpenseCategory
  onClose: () => void
  onSubmit: (input: CategoryInput) => Promise<string | null>
}) {
  const [label, setLabel] = useState(category?.label ?? '')
  const [icon, setIcon] = useState<CategoryIconKey>(category?.icon ?? 'other')
  const [color, setColor] = useState<CategoryColor>(category?.color ?? 'green')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await run(() => onSubmit({ label, icon, color }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title={category ? 'Sửa danh mục' : 'Thêm danh mục'}
      icon={category ? Pencil : Plus}
      tint="lavender"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang lưu…' : category ? 'Lưu thay đổi' : 'Thêm danh mục'}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block font-medium">Tên danh mục</span>
        <input
          autoFocus
          type="text"
          maxLength={30}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="VD: Thú cưng, Du lịch"
          className={inputClass}
        />
      </label>

      <fieldset>
        <legend className="mb-2 font-medium">Biểu tượng</legend>
        <div className="grid grid-cols-8 gap-1.5">
          {CATEGORY_ICON_KEYS.map((key) => {
            const option = CATEGORY_ICONS[key]
            const Icon = option.icon
            return (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                aria-label={option.label}
                aria-pressed={icon === key}
                title={option.label}
                className={`grid aspect-square place-items-center rounded-xl border transition ${
                  icon === key ? 'border-sage-dark bg-sage/40 text-sage-dark' : 'border-ink/5 bg-white text-ink-soft hover:bg-lavender/40'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-medium">Màu nhận diện</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLORS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setColor(option.value)}
              aria-label={option.label}
              aria-pressed={color === option.value}
              title={option.label}
              data-cat={option.value}
              className={`cat-dot h-8 w-8 rounded-full border-4 transition ${
                color === option.value ? 'border-ink/60 ring-2 ring-ink/10' : 'border-white hover:scale-105'
              }`}
            />
          ))}
        </div>
      </fieldset>
      <FormError message={error} />
    </Modal>
  )
}

function DeleteCategoryModal({
  wallet,
  category,
  onClose,
}: {
  wallet: Wallet
  category: ExpenseCategory
  onClose: () => void
}) {
  const usage = wallet.categoryUsage[category.id] ?? 0
  const fallback = wallet.data.categories.find((item) => item.id === OTHER_CATEGORY)
  const choices = useMemo(
    () => wallet.data.categories.filter((item) => item.id !== category.id),
    [category.id, wallet.data.categories],
  )
  const [moveTo, setMoveTo] = useState(fallback?.id ?? choices[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const issue = await wallet.deleteCategory(category.id, usage > 0 ? moveTo : null)
    if (issue) return setError(issue)
    onClose()
  }

  return (
    <Modal
      title="Xoá danh mục?"
      icon={Trash2}
      tint="blush"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" className={dangerBtn}>Xoá danh mục</button>
        </>
      }
    >
      <p>
        Bạn sắp xoá <b>{category.label}</b>. Thao tác này không thay đổi số tiền, ngày hay tài khoản thanh toán.
      </p>
      {usage > 0 ? (
        <label className="block rounded-2xl bg-butter/40 p-3">
          <span className="mb-1 block font-medium">
            Chuyển {usage} khoản chi sang
          </span>
          <select value={moveTo} onChange={(event) => setMoveTo(event.target.value)} className={inputClass}>
            {choices.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <span className="mt-2 block text-xs text-ink-soft">
            Tất cả giao dịch liên quan sẽ được chuyển trước khi danh mục bị xoá.
          </span>
        </label>
      ) : (
        <p className="rounded-2xl bg-sage/20 p-3 text-sm text-ink-soft">
          Danh mục này chưa có khoản chi nào nên có thể xoá an toàn.
        </p>
      )}
      <FormError message={error} />
    </Modal>
  )
}
