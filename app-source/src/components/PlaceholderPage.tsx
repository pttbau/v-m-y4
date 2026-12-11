import type { NavItem } from '@/app/navigation'
import Card from '@/components/common/Card'

export default function PlaceholderPage({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <div>
      <h1 className="text-2xl font-semibold">{item.label}</h1>
      <Card className="mt-6 flex flex-col items-center gap-3 py-16 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-3xl bg-lavender text-lavender-dark">
          <Icon className="h-6 w-6" />
        </span>
        <p className="font-medium">Trang này sẽ được xây ở giai đoạn sau</p>
        <p className="max-w-sm text-sm text-ink-soft">{item.description}</p>
      </Card>
    </div>
  )
}
