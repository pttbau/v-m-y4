import { describe, expect, it } from 'vitest'
import type { ExpenseMovement, OpContext, WalletData } from '@/features/wallet/types'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { buildReport } from '@/features/reports/reportLogic'
import { OTHER_CATEGORY } from './categories'
import { categoryUsage, createCategory, deleteCategory, normalizeCategories, updateCategory } from './categoryLogic'
import { emptyFilter, expenseRows, filterExpenses } from './expenseLogic'

const context = (id = 'new-category'): OpContext => ({
  newId: () => id,
  now: new Date('2026-11-23T10:00:00.000Z'),
})

const must = (result: ReturnType<typeof createCategory>): WalletData => {
  if (!result.ok) throw new Error(result.error)
  return result.data
}

const expense = (id: string, category: string): ExpenseMovement => ({
  id,
  kind: 'expense',
  accountId: 'cash',
  amount: 125_000,
  title: 'Khoản chi cũ',
  category,
  method: 'cash',
  source: { type: 'manual' },
  date: '2026-11-23',
  createdAt: '2026-11-23T08:00:00.000Z',
  note: 'Giữ nguyên ghi chú',
})

describe('expense category management', () => {
  it('restores defaults for old wallets and always preserves the Other fallback', () => {
    expect(normalizeCategories(undefined).some((category) => category.id === 'food')).toBe(true)
    expect(normalizeCategories([])).toEqual([
      expect.objectContaining({ id: OTHER_CATEGORY, label: 'Khác' }),
    ])
  })

  it('creates and renames a category without changing its stable id', () => {
    const created = must(createCategory(emptyWallet(), { label: 'Thú cưng', color: 'blue', icon: 'pet' }, context()))
    const updated = updateCategory(created, 'new-category', { label: 'Bé cưng', color: 'rose', icon: 'pet' })
    expect(updated.ok).toBe(true)
    if (!updated.ok) return
    expect(updated.data.categories.find((category) => category.id === 'new-category')).toEqual({
      id: 'new-category',
      label: 'Bé cưng',
      color: 'rose',
      icon: 'pet',
    })
  })

  it('uses a newly created category in expense rows, filters and reports', () => {
    let data = must(createCategory(emptyWallet(), { label: 'Thú cưng', color: 'blue', icon: 'pet' }, context()))
    data = { ...data, movements: [expense('expense-1', 'new-category')] }

    const rows = expenseRows(data)
    expect(rows[0]?.category.label).toBe('Thú cưng')
    expect(filterExpenses(rows, { ...emptyFilter(), category: 'new-category' })).toHaveLength(1)

    const renamed = updateCategory(data, 'new-category', { label: 'Bé cưng', color: 'rose', icon: 'pet' })
    expect(renamed.ok).toBe(true)
    if (!renamed.ok) return
    const report = buildReport([], renamed.data, { kind: 'month', from: '2026-11-01', to: '2026-11-30' })
    expect(report.categories[0]).toMatchObject({ id: 'new-category', label: 'Bé cưng', total: 125_000 })
  })

  it('deletes an unused category without touching movements', () => {
    const created = must(createCategory(emptyWallet(), { label: 'Du lịch', color: 'teal', icon: 'travel' }, context()))
    const result = deleteCategory(created, 'new-category', null)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.categories.some((category) => category.id === 'new-category')).toBe(false)
    expect(result.data.movements).toEqual(created.movements)
  })

  it('requires reassignment for a used category and preserves every transaction field except category', () => {
    const before = { ...emptyWallet(), movements: [expense('expense-1', 'food')] }
    expect(deleteCategory(before, 'food', null)).toEqual({
      ok: false,
      error: 'Danh mục đang có khoản chi. Hãy chọn danh mục để chuyển các khoản chi sang.',
    })

    const result = deleteCategory(before, 'food', OTHER_CATEGORY)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.movements[0]).toEqual({ ...before.movements[0], category: OTHER_CATEGORY })
    expect(result.data.categories.some((category) => category.id === 'food')).toBe(false)
    expect(categoryUsage(result.data)[OTHER_CATEGORY]).toBe(1)
    expect(buildReport([], result.data, { kind: 'month', from: '2026-11-01', to: '2026-11-30' }).categories[0]).toMatchObject({
      id: OTHER_CATEGORY,
      total: 125_000,
      count: 1,
    })
  })

  it('never deletes the Other fallback category', () => {
    const result = deleteCategory(emptyWallet(), OTHER_CATEGORY, 'food')
    expect(result.ok).toBe(false)
  })
})
