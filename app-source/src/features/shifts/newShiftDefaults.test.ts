import { expect, it } from 'vitest'
import { newShiftDefaults } from './newShiftDefaults'
import { shiftPay, validatePaySegments } from './shiftPay'
it.each([['19:00','02:00',215000],['01:00','05:00',100000],['23:00','05:00',210000],['19:00','22:00',75000],['22:00','00:00',70000],['21:59','22:01',1000]])('new %s–%s gets automatic pay %s', (start,end,total)=>{
 const pay=newShiftDefaults(start,end)
 expect(shiftPay({start,end,...pay})).toBe(total)
 expect(pay.breakMinutes).toBe(0)
 if(pay.segments)expect(validatePaySegments({start,end,breakMinutes:0},pay.segments)).toBeNull()
})
it('does not emit empty segments at22 and rejects zero duration',()=>{
 expect(newShiftDefaults('19:00','22:00').segments).toBeUndefined()
 expect(newShiftDefaults('22:00','02:00').hourlyRate).toBe(35000)
 expect(()=>newShiftDefaults('08:00','08:00')).toThrow()
})
