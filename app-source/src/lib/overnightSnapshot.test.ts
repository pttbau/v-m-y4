import { describe, expect, it } from 'vitest'
import { parseShiftsSnapshot } from '@/features/shifts/shiftStorage'
import { inspectAppBackup } from './appBackup'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { shiftDurationMinutes } from '@/features/shifts/shiftTime'
const shift = (start: string, end: string, breakMinutes: number, id = 'synthetic') => ({ id, date: '2026-11-26', start, end, breakMinutes, hourlyRate: 25000, place: 'Test fixture' })
describe('overnight snapshot contract (frontend; not executed SQL)', () => {
  it.each([['08:00','17:00',60,540],['22:00','02:00',30,240],['19:00','00:00',0,300]])('accepts %s to %s', (start,end,rest,duration) => {
    expect(shiftDurationMinutes(start as string,end as string)).toBe(duration)
    expect(parseShiftsSnapshot([shift(start as string,end as string,rest as number)], { mode: 'backup' })).toHaveLength(1)
  })
  it.each([['08:00','08:00',0],['22:00','02:00',240],['22:00','02:00',241],['22:00','02:00',-1],['22:00','02:00',0.5]])('rejects invalid %s to %s break %s', (start,end,rest) => {
    expect(() => parseShiftsSnapshot([shift(start as string,end as string,rest as number)], { mode: 'backup' })).toThrow()
  })
  it('validates a complete mixed snapshot and refuses a single invalid shift', () => {
    const snapshot = { app: 'vi-may', version: 2, createdAt: '2026-11-26T00:00:00.000Z', shifts: [shift('08:00','17:00',60,'day'),shift('22:00','02:00',30,'night'),shift('19:00','00:00',0,'midnight')], wallet: emptyWallet(), deletedShiftIds: [] }
    expect(inspectAppBackup(JSON.stringify(snapshot)).shiftCount).toBe(3)
    snapshot.shifts[1]!.breakMinutes = 240
    expect(() => inspectAppBackup(JSON.stringify(snapshot))).toThrow()
  })
})
