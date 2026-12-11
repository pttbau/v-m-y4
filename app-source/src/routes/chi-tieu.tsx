import { createFileRoute } from '@tanstack/react-router'
import ExpensesPage from '@/features/expenses/ExpensesPage'

export const Route = createFileRoute('/chi-tieu')({
  head: () => ({
    meta: [
      { title: 'Chi tiêu – Ví Mây' },
      { name: 'description', content: 'Ghi, tìm, lọc và quản lý các khoản chi; tiền được trừ thẳng vào tài khoản đã trả.' },
      { property: 'og:title', content: 'Chi tiêu – Ví Mây' },
      { property: 'og:description', content: 'Theo dõi khoản chi hôm nay, tháng này và danh mục chi nhiều nhất.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExpensesPage,
})
