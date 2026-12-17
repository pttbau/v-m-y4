import { createFileRoute } from '@tanstack/react-router'
import PayrollPage from '@/features/payroll/PayrollPage'

export const Route = createFileRoute('/doi-soat-luong')({
  head: () => ({ meta: [{ title: 'Đối soát lương – Ví Mây' }, { name: 'description', content: 'Xem trước đối soát tiền công theo tháng, sửa lương có lý do và đối chiếu thực nhận.' }] }),
  component: PayrollPage,
})
