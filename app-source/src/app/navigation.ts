import {
  LayoutDashboard, CalendarDays, TrendingUp, TrendingDown, Landmark, BarChart3, Settings,
  type LucideIcon,
} from 'lucide-react'

export const APP_NAME = 'Ví Mây '

export type NavPath = '/doi-soat-luong' | '/' | '/lich-lam' | '/thu-nhap' | '/chi-tieu' | '/tai-khoan' | '/bao-cao' | '/cai-dat'

export interface NavItem {
  path: NavPath
  label: string
  icon: LucideIcon
  description: string // dùng cho trang "sắp ra mắt"
}

/** Thêm trang mới: thêm 1 dòng ở đây + 1 file trong src/routes. */
export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Tổng quan', icon: LayoutDashboard, description: 'Bức tranh tài chính của bạn trong một màn hình.' },
  { path: '/lich-lam', label: 'Lịch làm', icon: CalendarDays, description: 'Quản lý ca làm, giờ làm và lương theo ca.' },
  { path: '/doi-soat-luong', label: 'Đối soát lương', icon: CalendarDays, description: 'Xem trước và đối chiếu lương tháng, chưa chốt tiền.' },
  { path: '/thu-nhap', label: 'Thu nhập', icon: TrendingUp, description: 'Theo dõi lương và các khoản thu.' },
  { path: '/chi-tieu', label: 'Chi tiêu', icon: TrendingDown, description: 'Ghi lại và phân loại các khoản chi.' },
  { path: '/tai-khoan', label: 'Ví & tài khoản', icon: Landmark, description: 'Tiền mặt, ngân hàng, ví điện tử và chuyển tiền.' },
  { path: '/bao-cao', label: 'Báo cáo', icon: BarChart3, description: 'Thu chi theo tuần, tháng, năm và theo danh mục.' },
  { path: '/cai-dat', label: 'Cài đặt', icon: Settings, description: 'Mức lương theo giờ, danh mục, tuỳ chọn hiển thị.' },
]

export function navItem(path: NavPath): NavItem {
  const item = NAV_ITEMS.find((i) => i.path === path)
  if (!item) throw new Error(`Thiếu mục menu cho ${path}`)
  return item
}
