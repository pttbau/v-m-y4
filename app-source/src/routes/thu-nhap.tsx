import { createFileRoute } from '@tanstack/react-router'
import IncomePage from '@/features/income/IncomePage'

export const Route = createFileRoute('/thu-nhap')({
  head: () => ({
    meta: [
      { title: 'Thu nhập – Ví Mây' },
      { name: 'description', content: 'Tiền công dự kiến từ ca làm, thu nhập khác, khoản đã nhận và chưa nhận.' },
      { property: 'og:title', content: 'Thu nhập – Ví Mây' },
      { property: 'og:description', content: 'Tiền công dự kiến từ ca làm và các khoản thu khác.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: IncomePage,
})
