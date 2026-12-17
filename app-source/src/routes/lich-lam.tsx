import { createFileRoute } from '@tanstack/react-router'
import ShiftCalendarPage from '@/features/shifts/ShiftCalendarPage'

interface LichLamSearch { shift?: string }

export const Route = createFileRoute('/lich-lam')({
  /** ?shift=<id>: mở thẳng chi tiết ca làm (VD khi nhấn một ca trên Tổng quan). */
  validateSearch: (search: Record<string, unknown>): LichLamSearch =>
    typeof search['shift'] === 'string' && search['shift'] ? { shift: search['shift'] } : {},
  head: () => ({
    meta: [
      { title: 'Lịch làm – Ví Mây' },
      { name: 'description', content: 'Lịch ca làm theo tháng, giờ làm và tiền công dự kiến từng ca.' },
      { property: 'og:title', content: 'Lịch làm – Ví Mây' },
      { property: 'og:description', content: 'Lịch ca làm theo tháng và tiền công dự kiến.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: LichLamRoute,
})

function LichLamRoute() {
  const { shift } = Route.useSearch()
  return <ShiftCalendarPage focusShiftId={shift} />
}
