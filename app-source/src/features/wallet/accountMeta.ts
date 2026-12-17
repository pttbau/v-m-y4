import { Banknote, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react'
import type { Tint } from '@/lib/tints'
import { formatVietnamDate } from '@/lib/vietnamTime'
import type { WalletAccountType } from './types'

export const ACCOUNT_TYPES: { value: WalletAccountType; label: string; short: string; icon: LucideIcon; color: Tint }[] = [
  { value: 'cash', label: 'Tiền mặt', short: 'Tiền mặt', icon: Banknote, color: 'butter' },
  { value: 'bank', label: 'Tài khoản ngân hàng', short: 'Ngân hàng', icon: Landmark, color: 'sky' },
  { value: 'ewallet', label: 'Ví điện tử', short: 'Ví điện tử', icon: Smartphone, color: 'lavender' },
  { value: 'other', label: 'Tài khoản khác', short: 'Khác', icon: Wallet, color: 'blush' },
]

export const typeMeta = (t: WalletAccountType) => ACCOUNT_TYPES.find((x) => x.value === t) ?? ACCOUNT_TYPES[3]!

export const COLOR_OPTIONS: { value: Tint; label: string }[] = [
  { value: 'sage', label: 'Xanh lá' },
  { value: 'sky', label: 'Xanh trời' },
  { value: 'lavender', label: 'Tím' },
  { value: 'blush', label: 'Hồng' },
  { value: 'butter', label: 'Vàng' },
]

/** Viết nguyên chuỗi class để Tailwind quét được. */
export const SWATCH: Record<Tint, string> = {
  sage: 'bg-sage',
  sky: 'bg-sky-dark/60',
  lavender: 'bg-lavender-dark/60',
  blush: 'bg-blush',
  butter: 'bg-butter-dark/60',
}
export const TEXT_DARK: Record<Tint, string> = {
  sage: 'text-sage-dark',
  sky: 'text-sky-dark',
  lavender: 'text-lavender-dark',
  blush: 'text-blush-dark',
  butter: 'text-butter-dark',
}

/** ISO datetime hoặc yyyy-mm-dd -> "24/11/2026" */
export const formatDate = (iso: string) => formatVietnamDate(iso)

export const inputClass =
  'w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm outline-none transition focus:border-sage-dark focus:ring-2 focus:ring-sage/40'
export const primaryBtn =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-sage-dark px-4 py-2 text-sm font-medium text-cream shadow-soft transition hover:brightness-110 disabled:opacity-60'
export const secondaryBtn =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-ink/10 bg-white/80 px-4 py-2 text-sm font-medium text-ink shadow-soft transition hover:bg-lavender/40 disabled:opacity-60'
export const ghostBtn =
  'rounded-xl px-4 py-2 text-sm font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink'
export const dangerBtn =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blush-dark px-4 py-2 text-sm font-medium text-cream shadow-soft transition hover:brightness-110 disabled:opacity-60'
