import { createFileRoute } from '@tanstack/react-router'
import WalletPage from '@/features/wallet/WalletPage'

export const Route = createFileRoute('/tai-khoan/')({
  head: () => ({
    meta: [
      { title: 'Ví & tài khoản – Ví Mây' },
      { name: 'description', content: 'Quản lý tiền mặt, tài khoản ngân hàng, ví điện tử và chuyển tiền giữa các tài khoản.' },
      { property: 'og:title', content: 'Ví & tài khoản – Ví Mây' },
      { property: 'og:description', content: 'Tiền mặt, ngân hàng, ví điện tử và chuyển tiền trong một nơi.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: WalletPage,
})
