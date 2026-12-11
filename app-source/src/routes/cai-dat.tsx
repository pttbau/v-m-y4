import { createFileRoute } from '@tanstack/react-router'
import { navItem } from '@/app/navigation'
import SettingsPage from '@/features/settings/SettingsPage'

const item = navItem('/cai-dat')

export const Route = createFileRoute('/cai-dat')({
  head: () => ({
    meta: [
      { title: `${item.label} – Ví Mây` },
      { name: 'description', content: item.description },
      { property: 'og:title', content: `${item.label} – Ví Mây` },
      { property: 'og:description', content: item.description },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: SettingsPage,
})
