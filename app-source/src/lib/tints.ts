export type Tint = 'sage' | 'blush' | 'butter' | 'sky' | 'lavender'

/** Viết nguyên chuỗi class để Tailwind quét được. */
export const TINTS: Record<Tint, { soft: string; icon: string }> = {
  sage: { soft: 'bg-sage/25', icon: 'bg-sage/40 text-sage-dark' },
  blush: { soft: 'bg-blush/35', icon: 'bg-blush/60 text-blush-dark' },
  butter: { soft: 'bg-butter/50', icon: 'bg-butter text-butter-dark' },
  sky: { soft: 'bg-sky/50', icon: 'bg-sky text-sky-dark' },
  lavender: { soft: 'bg-lavender/50', icon: 'bg-lavender text-lavender-dark' },
}
