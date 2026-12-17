import { createFileRoute } from '@tanstack/react-router'
import AccountDetailPage from '@/features/wallet/AccountDetailPage'

export const Route = createFileRoute('/tai-khoan/$accountId')({
  head: () => ({
    meta: [
      { title: 'Chi tiết tài khoản – Ví Mây' },
      { name: 'description', content: 'Số dư và lịch sử biến động tiền của tài khoản.' },
      { property: 'og:title', content: 'Chi tiết tài khoản – Ví Mây' },
      { property: 'og:description', content: 'Số dư và lịch sử biến động tiền của tài khoản.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: AccountDetailRoute,
})

function AccountDetailRoute() {
  const { accountId } = Route.useParams()
  return <AccountDetailPage accountId={accountId} />
}
