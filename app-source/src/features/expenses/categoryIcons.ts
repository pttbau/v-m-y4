import {
  Baby, BookOpen, Briefcase, Bus, Coffee, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, Home, MoreHorizontal,
  PawPrint, PiggyBank, Plane, Popcorn, Receipt, Shirt, ShoppingBag, Smartphone, Sparkles, UtensilsCrossed, Wifi,
  type LucideIcon,
} from 'lucide-react'
import type { CategoryIconKey } from './categories'

export const CATEGORY_ICONS: Record<CategoryIconKey, { icon: LucideIcon; label: string }> = {
  food: { icon: UtensilsCrossed, label: 'Ăn uống' },
  coffee: { icon: Coffee, label: 'Cà phê' },
  transport: { icon: Bus, label: 'Xe buýt' },
  fuel: { icon: Fuel, label: 'Xăng' },
  shopping: { icon: ShoppingBag, label: 'Túi mua sắm' },
  shirt: { icon: Shirt, label: 'Quần áo' },
  study: { icon: GraduationCap, label: 'Học tập' },
  book: { icon: BookOpen, label: 'Sách' },
  bills: { icon: Receipt, label: 'Hoá đơn' },
  wifi: { icon: Wifi, label: 'Internet' },
  phone: { icon: Smartphone, label: 'Điện thoại' },
  fun: { icon: Popcorn, label: 'Giải trí' },
  game: { icon: Gamepad2, label: 'Trò chơi' },
  travel: { icon: Plane, label: 'Du lịch' },
  health: { icon: HeartPulse, label: 'Sức khỏe' },
  sport: { icon: Dumbbell, label: 'Thể thao' },
  beauty: { icon: Sparkles, label: 'Làm đẹp' },
  home: { icon: Home, label: 'Nhà' },
  pet: { icon: PawPrint, label: 'Thú cưng' },
  baby: { icon: Baby, label: 'Em bé' },
  gift: { icon: Gift, label: 'Quà tặng' },
  savings: { icon: PiggyBank, label: 'Tiết kiệm' },
  work: { icon: Briefcase, label: 'Công việc' },
  other: { icon: MoreHorizontal, label: 'Khác' },
}

export const categoryIcon = (key: string): LucideIcon => CATEGORY_ICONS[key as CategoryIconKey]?.icon ?? MoreHorizontal
