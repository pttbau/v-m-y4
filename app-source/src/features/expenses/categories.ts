/**
 * Danh mục chi tiêu — NGUỒN DUY NHẤT: lưu trong dữ liệu Ví (`WalletData.categories`) và quản lý ở Cài đặt.
 * File này chỉ khai báo kiểu, danh mục mặc định (dùng khi chưa có dữ liệu), bảng màu/biểu tượng cho phép
 * và hàm tra cứu. Không component nào được tự khai báo danh sách danh mục riêng.
 */
import type { PaymentMethod } from '@/features/wallet/types'

export type CategoryColor = 'amber' | 'blue' | 'rose' | 'violet' | 'teal' | 'pink' | 'green' | 'peach' | 'brown' | 'gray'

export const CATEGORY_COLORS: { value: CategoryColor; label: string }[] = [
  { value: 'amber', label: 'Vàng' },
  { value: 'peach', label: 'Cam đào' },
  { value: 'brown', label: 'Nâu' },
  { value: 'rose', label: 'Hồng đậm' },
  { value: 'pink', label: 'Hồng' },
  { value: 'violet', label: 'Tím' },
  { value: 'blue', label: 'Xanh dương' },
  { value: 'teal', label: 'Xanh ngọc' },
  { value: 'green', label: 'Xanh lá' },
  { value: 'gray', label: 'Xám' },
]

/** Khoá biểu tượng (ánh xạ sang icon trong categoryIcons.ts). */
export const CATEGORY_ICON_KEYS = [
  'food', 'coffee', 'transport', 'fuel', 'shopping', 'shirt', 'study', 'book', 'bills', 'wifi', 'phone',
  'fun', 'game', 'travel', 'health', 'sport', 'beauty', 'home', 'pet', 'baby', 'gift', 'savings', 'work', 'other',
] as const
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number]

export interface ExpenseCategory {
  id: string
  label: string
  color: CategoryColor
  icon: CategoryIconKey
}

/** Danh mục "Khác": luôn tồn tại, không xoá được — nơi nhận khoản chi khi xoá danh mục khác. */
export const OTHER_CATEGORY = 'other'
export const MAX_CATEGORY_NAME = 30
export const MAX_CATEGORIES = 40

/** 10 danh mục ban đầu (giữ nguyên id để dữ liệu chi tiêu cũ vẫn khớp). */
export const DEFAULT_CATEGORIES: readonly ExpenseCategory[] = [
  { id: 'food', label: 'Ăn uống', color: 'amber', icon: 'food' },
  { id: 'transport', label: 'Di chuyển', color: 'blue', icon: 'transport' },
  { id: 'shopping', label: 'Mua sắm', color: 'rose', icon: 'shopping' },
  { id: 'study', label: 'Học tập', color: 'violet', icon: 'study' },
  { id: 'bills', label: 'Hóa đơn', color: 'teal', icon: 'bills' },
  { id: 'fun', label: 'Giải trí', color: 'pink', icon: 'fun' },
  { id: 'health', label: 'Sức khỏe', color: 'green', icon: 'health' },
  { id: 'beauty', label: 'Làm đẹp', color: 'peach', icon: 'beauty' },
  { id: 'home', label: 'Nhà ở', color: 'brown', icon: 'home' },
  { id: OTHER_CATEGORY, label: 'Khác', color: 'gray', icon: 'other' },
]

export const defaultCategories = (): ExpenseCategory[] => DEFAULT_CATEGORIES.map((c) => ({ ...c }))

const FALLBACK_OTHER: ExpenseCategory = DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1]!

export const isCategoryColor = (c: unknown): c is CategoryColor => CATEGORY_COLORS.some((x) => x.value === c)
export const isCategoryIcon = (k: unknown): k is CategoryIconKey => (CATEGORY_ICON_KEYS as readonly unknown[]).includes(k)

export const hasCategory = (cats: readonly ExpenseCategory[], id: string) => cats.some((c) => c.id === id)

/** Tra danh mục; mã không còn tồn tại thì coi là "Khác" (không bao giờ làm mất khoản chi khỏi thống kê). */
export const categoryOf = (cats: readonly ExpenseCategory[], id: string): ExpenseCategory =>
  cats.find((c) => c.id === id) ?? cats.find((c) => c.id === OTHER_CATEGORY) ?? FALLBACK_OTHER

/** Màu dùng cho biểu đồ (token trong styles.css). */
export const categoryCssColor = (c: Pick<ExpenseCategory, 'color'>) => `var(--vm-cat-${c.color})`

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'transfer', label: 'Chuyển khoản' },
  { value: 'card', label: 'Thẻ' },
  { value: 'qr', label: 'Quét mã QR' },
  { value: 'other', label: 'Khác' },
]

export const isPaymentMethod = (m: string): m is PaymentMethod => PAYMENT_METHODS.some((x) => x.value === m)

export const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? ''
