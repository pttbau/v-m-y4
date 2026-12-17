import { createFileRoute } from '@tanstack/react-router'
import DashboardPage from '@/features/dashboard/DashboardPage'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Tổng quan – Ví Mây' },
      { name: 'description', content: 'Bức tranh tài chính của bạn trong một màn hình: số dư, thu chi và lịch làm.' },
      { property: 'og:title', content: 'Tổng quan – Ví Mây' },
      { property: 'og:description', content: 'Bức tranh tài chính của bạn trong một màn hình.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: DashboardPage,
})
