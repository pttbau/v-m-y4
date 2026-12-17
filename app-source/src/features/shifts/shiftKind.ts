export type ScheduleKind = 'work' | 'study' | 'personal' | 'unclassified'
export const kindLabels: Record<ScheduleKind, string> = { work: 'Công việc', study: 'Lịch học', personal: 'Cá nhân', unclassified: 'Chưa phân loại' }
export interface KindAware { kind?: ScheduleKind | undefined; source?: unknown }
export const scheduleKind = (s: KindAware): ScheduleKind => s.kind ?? (s.source ? 'unclassified' : 'work')
export const isPaidWork = (s: KindAware) => scheduleKind(s) === 'work'

/** Identity colors; text remains in the app ink color. */
export const kindColors: Record<ScheduleKind, { accent: string; surface: string }> = {
  work: { accent: '#a5c8ee', surface: '#edf4fc' },
  study: { accent: '#edbdd5', surface: '#fdf0f6' },
  personal: { accent: '#e9ada8', surface: '#fcefed' },
  unclassified: { accent: '#c6ccd1', surface: '#f3f4f5' },
}
export const scheduleStyle = (s: KindAware) => ({ backgroundColor: kindColors[scheduleKind(s)].surface, borderLeft: '4px solid ' + kindColors[scheduleKind(s)].accent })
