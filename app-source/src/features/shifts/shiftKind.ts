export type ScheduleKind = 'work' | 'study' | 'personal' | 'unclassified'
export const kindLabels: Record<ScheduleKind, string> = { work: 'Công việc', study: 'Lịch học', personal: 'Cá nhân', unclassified: 'Chưa phân loại' }
export interface KindAware { kind?: ScheduleKind | undefined; source?: unknown }
export const scheduleKind = (s: KindAware): ScheduleKind => s.kind ?? (s.source ? 'unclassified' : 'work')
export const isPaidWork = (s: KindAware) => scheduleKind(s) === 'work'
