export type ScheduleKind = 'work' | 'study' | 'personal' | 'unclassified'
export const kindLabels: Record<ScheduleKind, string> = { work: 'Công việc', study: 'Lịch học', personal: 'Cá nhân', unclassified: 'Chưa phân loại' }
export interface KindAware { kind?: ScheduleKind | undefined; source?: unknown }
export const scheduleKind = (s: KindAware): ScheduleKind => s.kind ?? (s.source ? 'unclassified' : 'work')
export const isPaidWork = (s: KindAware) => scheduleKind(s) === 'work'

/** Identity colors; text remains in the app ink color. */
export const kindColors: Record<ScheduleKind, { accent: string; surface: string }> = {
  work: { accent: '#257de0', surface: '#e9f2fd' },
  study: { accent: '#ee7fac', surface: '#fff0f6' },
  personal: { accent: '#b91c1c', surface: '#feecec' },
  unclassified: { accent: '#687078', surface: '#f0f1f2' },
}
export const scheduleStyle = (s: KindAware) => ({ backgroundColor: kindColors[scheduleKind(s)].surface, borderLeft: '4px solid ' + kindColors[scheduleKind(s)].accent })
