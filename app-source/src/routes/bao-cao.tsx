import { createFileRoute } from '@tanstack/react-router'
import ReportsPage from '@/features/reports/ReportsPage'

export const Route = createFileRoute('/bao-cao')({
  head: () => ({
    meta: [
      { title: 'Báo cáo – Ví Mây' },
      { name: 'description', content: 'Báo cáo thu nhập thực nhận, chi tiêu theo danh mục, chênh lệch thu chi và số dư theo tuần, tháng, năm.' },
      { property: 'og:title', content: 'Báo cáo – Ví Mây' },
      { property: 'og:description', content: 'Tiền đến từ đâu, đi về đâu và bạn còn bao nhiêu.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ReportsPage,
})
