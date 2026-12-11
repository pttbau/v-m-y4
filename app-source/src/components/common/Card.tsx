import type { ReactNode } from 'react'

interface CardProps { children: ReactNode; className?: string }

export default function Card({ children, className = '' }: CardProps) {
  return (
    <section className={`rounded-3xl border border-ink/5 bg-white/80 p-5 shadow-soft ${className}`}>
      {children}
    </section>
  )
}

export function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {action}
    </div>
  )
}
