import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { AccountSyncCoordinator } from './accountSyncCoordinator'
import { accountStorageKey, dirtyKey, setFinanceAccount } from './financeStorage'
import { cloudCacheKey, FinanceRevisionConflict, FinanceValidationError } from './financeSync'
import { emptyWallet } from '@/features/wallet/walletLogic'
const id = 'synthetic-account'
const payload = (place: string) => JSON.stringify({ app: 'vi-may', version: 2, createdAt: '2026-12-03T00:00:00.000Z', shifts: [{ id:'shift',date:'2026-12-03',start:'22:00',end:'02:00',breakMinutes:0,hourlyRate:25000,place }],wallet:emptyWallet(),deletedShiftIds:[] })
function edit(place: string) {
 const p=JSON.parse(payload(place))
 localStorage.setItem(accountStorageKey(id,'vi-may-shifts'),JSON.stringify(p.shifts))
 localStorage.setItem(accountStorageKey(id,'vi-may-wallet'),JSON.stringify(p.wallet))
 localStorage.setItem(dirtyKey(id),crypto.randomUUID())
}
const deferred = <T,>() => { let resolve!: (x:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve} }
beforeEach(()=>{
 localStorage.clear();setFinanceAccount(null,true)
 const queues=new Map<string,Promise<unknown>>()
 vi.stubGlobal('navigator',{locks:{request:vi.fn((name:string,optionsOrFn: unknown, callback?:()=>unknown)=>{
  const fn = (callback ?? optionsOrFn) as ()=>unknown
  const next=(queues.get(name)??Promise.resolve()).catch(()=>{}).then(fn)
  queues.set(name,next);return next
 })}})
})
afterEach(()=>vi.unstubAllGlobals())
it('two independent tabs share ACK revision and never keep a lifetime lock',async()=>{
 const api={read:vi.fn().mockResolvedValue(null),write:vi.fn().mockImplementation(async(_id,rev,p)=>({revision:(rev??0)+1,payload:p}))}
 const a=new AccountSyncCoordinator(localStorage,api,id),b=new AccountSyncCoordinator(localStorage,api,id)
 await a.open();await a.choose(payload('first'));await b.open()
 expect((await a.flush()).status).toBe('ready')
 edit('second');expect((await b.flush()).status).toBe('ready')
 expect(api.write.mock.calls.map(x=>x[1])).toEqual([null,1])
 expect(localStorage.getItem(dirtyKey(id))).toBeNull()
})
it('does not overwrite another tab edit while remote hydration awaits',async()=>{
 const wait=deferred<{revision:number;payload:string}>(),started=deferred<void>()
 const api={read:vi.fn(()=>{started.resolve();return wait.promise}),write:vi.fn()}
 const b=new AccountSyncCoordinator(localStorage,api,id)
 const opening=b.open();await started.promise;edit('new local')
 wait.resolve({revision:1,payload:payload('old cloud')})
 expect((await opening).status).toBe('conflict')
 expect(localStorage.getItem(accountStorageKey(id,'vi-may-shifts'))).toContain('new local')
})
it('keeps edits made during upload pending on the newly acknowledged base',async()=>{
 const wait=deferred<{revision:number;payload:string}>(),started=deferred<string>()
 const api={read:vi.fn().mockResolvedValue(null),write:vi.fn((_id,_rev,p:string)=>{started.resolve(p);return wait.promise})}
 const a=new AccountSyncCoordinator(localStorage,api,id);await a.open();await a.choose(payload('first'))
 const upload=a.flush(),sent=await started.promise
 edit('new edit');wait.resolve({revision:1,payload:sent})
 expect((await upload).status).toBe('pending')
 const c=JSON.parse(localStorage.getItem(cloudCacheKey(id))!)
 expect(c.baseRevision).toBe(1);expect(c.payload).toContain('new edit');expect(c.pending).toBe(true)
 expect(localStorage.getItem(dirtyKey(id))).not.toBeNull()
})
it.each([['validation-error',()=>new FinanceValidationError('INVALID')],['conflict',()=>new FinanceRevisionConflict('CONFLICT')]] as const)('shares %s pause across tabs',async(status,error)=>{
 const api={read:vi.fn().mockResolvedValue(null),write:vi.fn().mockRejectedValue(error())}
 const a=new AccountSyncCoordinator(localStorage,api,id),b=new AccountSyncCoordinator(localStorage,api,id)
 await a.open();await a.choose(payload('first'))
 expect((await a.flush()).status).toBe(status);expect((await b.flush()).status).toBe(status)
 expect(api.write).toHaveBeenCalledTimes(1);expect(localStorage.getItem(dirtyKey(id))).not.toBeNull()
})
it('retries network error safely and cancels old account replies',async()=>{
 const api={read:vi.fn().mockResolvedValue(null),write:vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockImplementation(async(_id,rev,p)=>({revision:(rev??0)+1,payload:p}))}
 const a=new AccountSyncCoordinator(localStorage,api,id);await a.open();await a.choose(payload('first'))
 expect((await a.flush()).status).toBe('error');expect((await a.flush()).status).toBe('ready')
 const wait=deferred<{revision:number;payload:string}>(),start=deferred<void>()
 const b=new AccountSyncCoordinator(localStorage,{read:()=>{start.resolve();return wait.promise},write:vi.fn()},id)
 const opening=b.open();await start.promise;b.cancel();wait.resolve({revision:99,payload:payload('wrong old reply')})
 await expect(opening).rejects.toThrow('Phiên tài khoản')
 expect(localStorage.getItem(accountStorageKey(id,'vi-may-shifts'))).not.toContain('wrong old reply')
})

it('recovers exact snapshot when write committed but response was lost',async()=>{
 let remote:{revision:number;payload:string}|null=null
 const api={read:vi.fn(async()=>remote),write:vi.fn(async(_id,_rev,p:string)=>{remote={revision:1,payload:p};throw new TypeError('response lost')})}
 const a=new AccountSyncCoordinator(localStorage,api,id);await a.open();await a.choose(payload('first'))
 expect((await a.flush()).status).toBe('ready')
 expect(localStorage.getItem(dirtyKey(id))).toBeNull()
 expect((await new AccountSyncCoordinator(localStorage,api,id).open()).status).toBe('ready')
})
it('keeps the exact pending payload on reopen instead of regenerating createdAt',async()=>{
 const api={read:vi.fn().mockResolvedValue(null),write:vi.fn().mockRejectedValue(new TypeError('offline'))}
 const a=new AccountSyncCoordinator(localStorage,api,id);await a.open();await a.choose(payload('first'));await a.flush()
 const before=JSON.parse(localStorage.getItem(cloudCacheKey(id))!).payload
 await new AccountSyncCoordinator(localStorage,api,id).open()
 expect(JSON.parse(localStorage.getItem(cloudCacheKey(id))!).payload).toBe(before)
})
