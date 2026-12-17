import { createFileRoute } from '@tanstack/react-router'
import BackupRestorePage from '@/features/settings/BackupRestorePage'

export const Route = createFileRoute('/cai-dat_/sao-luu')({
  head: () => ({
    meta: [
      { title: 'Sao lưu & Khôi phục dữ liệu – Ví Mây' },
      { name: 'description', content: 'Sao lưu và khôi phục toàn bộ dữ liệu tài chính Ví Mây trên thiết bị.' },
      { property: 'og:title', content: 'Sao lưu & Khôi phục dữ liệu – Ví Mây' },
      { property: 'og:description', content: 'Bảo vệ dữ liệu tài chính và khôi phục khi cần.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: BackupRestorePage,
})
