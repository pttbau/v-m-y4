/**
 * Quản lý danh mục chi tiêu (hàm thuần trên dữ liệu Ví — cùng một lần ghi với khoản chi,
 * nên "chuyển khoản chi sang danh mục khác rồi xoá" không bao giờ bị dở dang).
 * Chỉ đổi trường `category` của khoản chi; số tiền, ngày, tài khoản giữ nguyên.
 */
import type { ExpenseMovement, OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { normalizeText } from './textSearch'
import {
  categoryOf, defaultCategories, isCategoryColor, isCategoryIcon, MAX_CATEGORIES, MAX_CATEGORY_NAME, OTHER_CATEGORY,
  type CategoryColor, type CategoryIconKey, type ExpenseCategory,
} from './categories'

export interface CategoryInput { label: string; color: CategoryColor | ''; icon: CategoryIconKey | '' }

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

export interface CategoryParseOptions {
  /** Chỉ dùng cho localStorage cũ trước khi Wallet có trường categories. */
  allowMissing?: boolean
}

/**
 * Đọc danh mục mà không âm thầm bỏ bản ghi lỗi.
 * LocalStorage cũ được phép thiếu cả trường; backup hiện tại thì bắt buộc có mảng đầy đủ.
 */
export function normalizeCategories(
  raw: unknown,
  options: CategoryParseOptions = { allowMissing: true },
): ExpenseCategory[] {
  if (raw === undefined && options.allowMissing) return defaultCategories()
  if (!Array.isArray(raw)) throw new Error('Danh sách danh mục không hợp lệ.')
  if (raw.length > MAX_CATEGORIES) throw new Error(`Tối đa ${MAX_CATEGORIES} danh mục.`)
  const seen = new Set<string>()
  const out: ExpenseCategory[] = []
  for (const [index, c] of raw.entries()) {
    if (!isObj(c)) throw new Error(`Danh mục thứ ${index + 1} không hợp lệ.`)
    if (typeof c['id'] !== 'string' || !c['id']) throw new Error(`Danh mục thứ ${index + 1} thiếu ID hợp lệ.`)
    if (seen.has(c['id'])) throw new Error(`Danh mục bị trùng mã: ${c['id']}.`)
    if (typeof c['label'] !== 'string' || !c['label'].trim() || c['label'].length > MAX_CATEGORY_NAME) {
      throw new Error(`Tên danh mục thứ ${index + 1} không hợp lệ.`)
    }
    if (!isCategoryColor(c['color'])) throw new Error(`Màu của danh mục “${c['label']}” không hợp lệ.`)
    if (!isCategoryIcon(c['icon'])) throw new Error(`Biểu tượng của danh mục “${c['label']}” không hợp lệ.`)
    seen.add(c['id'])
    out.push({
      ...c,
      id: c['id'],
      label: c['label'],
      color: c['color'],
      icon: c['icon'],
    })
  }
  if (!seen.has(OTHER_CATEGORY)) {
    if (!options.allowMissing) throw new Error('Danh sách danh mục thiếu danh mục dự phòng “Khác”.')
    out.push(defaultCategories().find((c) => c.id === OTHER_CATEGORY)!)
  }
  return out
}

/** Số khoản chi đang dùng danh mục (khoản chi có mã không tồn tại được tính vào "Khác"). */
export function categoryUsage(data: WalletData): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of data.categories) out[c.id] = 0
  for (const m of data.movements) {
    if (m.kind !== 'expense') continue
    const id = categoryOf(data.categories, m.category).id
    out[id] = (out[id] ?? 0) + 1
  }
  return out
}

function validate(data: WalletData, input: CategoryInput, selfId: string | null): string | null {
  const label = input.label.trim()
  if (!label) return 'Vui lòng nhập tên danh mục.'
  if (label.length > MAX_CATEGORY_NAME) return `Tên danh mục tối đa ${MAX_CATEGORY_NAME} ký tự.`
  const key = normalizeText(label)
  if (data.categories.some((c) => c.id !== selfId && normalizeText(c.label) === key)) return 'Đã có danh mục cùng tên.'
  if (!isCategoryIcon(input.icon)) return 'Vui lòng chọn biểu tượng.'
  if (!isCategoryColor(input.color)) return 'Vui lòng chọn màu.'
  return null
}

export function createCategory(data: WalletData, input: CategoryInput, ctx: OpContext): OpResult {
  if (data.categories.length >= MAX_CATEGORIES) return { ok: false, error: `Tối đa ${MAX_CATEGORIES} danh mục.` }
  const error = validate(data, input, null)
  if (error) return { ok: false, error }
  const cat: ExpenseCategory = { id: ctx.newId(), label: input.label.trim(), color: input.color as CategoryColor, icon: input.icon as CategoryIconKey }
  return { ok: true, data: { ...data, categories: [...data.categories, cat] } }
}

/** Đổi tên / biểu tượng / màu. Mã danh mục giữ nguyên nên mọi khoản chi cũ tự hiện tên mới. */
export function updateCategory(data: WalletData, id: string, input: CategoryInput): OpResult {
  if (!data.categories.some((c) => c.id === id)) return { ok: false, error: 'Không tìm thấy danh mục.' }
  const error = validate(data, input, id)
  if (error) return { ok: false, error }
  return {
    ok: true,
    data: {
      ...data,
      categories: data.categories.map((c) =>
        c.id === id ? { ...c, label: input.label.trim(), color: input.color as CategoryColor, icon: input.icon as CategoryIconKey } : c,
      ),
    },
  }
}

/**
 * Xoá danh mục. Nếu đang có khoản chi dùng nó thì bắt buộc chọn `moveTo`: các khoản chi đó được chuyển sang
 * danh mục đích trong cùng lần ghi. Danh mục "Khác" không xoá được.
 */
export function deleteCategory(data: WalletData, id: string, moveTo: string | null): OpResult {
  if (id === OTHER_CATEGORY) return { ok: false, error: 'Không thể xoá danh mục “Khác” — đây là nơi nhận các khoản chi chưa phân loại.' }
  if (!data.categories.some((c) => c.id === id)) return { ok: false, error: 'Không tìm thấy danh mục.' }
  const used = data.movements.filter((m): m is ExpenseMovement => m.kind === 'expense' && m.category === id).length
  if (used > 0) {
    if (!moveTo) return { ok: false, error: 'Danh mục đang có khoản chi. Hãy chọn danh mục để chuyển các khoản chi sang.' }
    if (moveTo === id || !data.categories.some((c) => c.id === moveTo)) return { ok: false, error: 'Danh mục chuyển sang không hợp lệ.' }
  }
  return {
    ok: true,
    data: {
      ...data,
      categories: data.categories.filter((c) => c.id !== id),
      movements: used > 0
        ? data.movements.map((m) => (m.kind === 'expense' && m.category === id ? { ...m, category: moveTo! } : m))
        : data.movements,
    },
  }
}
