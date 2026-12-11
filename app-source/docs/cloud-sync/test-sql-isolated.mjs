// Only an in-memory PostgreSQL engine. No URL, env file, credentials or network calls.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const enginePath = process.argv[2]
if (!enginePath) throw new Error('Pass absolute path to isolated PGlite dist/index.js')
const { PGlite } = await import(pathToFileURL(enginePath).href)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const db = new PGlite()
const results = []
const check = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name) }
const shift = (start, end, breakMinutes, id='test') => ({ id, date:'2026-11-26', start, end, breakMinutes, place:'Synthetic', hourlyRate:25000 })
const snapshot = shifts => ({app:'vi-may', version:2, createdAt:'2026-11-26T00:00:00.000Z', shifts, wallet:{version:4,accounts:[],incomes:[],movements:[],categories:[{id:'other',label:'Khác',color:'gray',icon:'other'}]},deletedShiftIds:[]})
const validate = payload => db.query('SELECT public.validate_financial_snapshot($1::jsonb)', [JSON.stringify(payload)])
const reject = async (fn, code) => { await assert.rejects(fn, e => e.code === code) }
const userA='00000000-0000-4000-8000-000000000001', userB='00000000-0000-4000-8000-000000000002'
const auth = async (id,role='authenticated') => { await db.query("SELECT set_config('test.user',$1,false),set_config('test.role',$2,false)",[id,role]) }
const write = async (revision,payload) => (await db.query('SELECT public.write_financial_snapshot(2,$1::bigint,$2::jsonb) AS result',[revision,JSON.stringify(payload)])).rows[0].result
try {
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('test.role',true) $$;
 GRANT USAGE ON SCHEMA auth TO authenticated,anon; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated,anon;`)
 await db.exec(fs.readFileSync(path.join(root,'drizzle/migrations/0000_private_financial_snapshot_api.sql'),'utf8'))
 await check('baseline migration rejects overnight with reported PT422 detail',async()=>{
  await assert.rejects(()=>validate(snapshot([shift('22:00','02:00',30)])),e=>e.code==='PT422'&&e.detail==='Shift end must follow start and break must be shorter than duration.')
 })
 const definition = async name => (await db.query('SELECT pg_get_functiondef($1::regprocedure) AS definition',[name])).rows[0].definition
 const metadata = async () => (await db.query("SELECT proowner,proacl,prosecdef,provolatile,proisstrict,proleakproof,proparallel,proconfig FROM pg_proc WHERE oid='public.validate_financial_snapshot(jsonb)'::regprocedure")).rows[0]
 const originalDefinition = await definition('public.validate_financial_snapshot(jsonb)')
 const originalMetadata = await metadata()
 const originalWrite = await definition('public.write_financial_snapshot(integer,bigint,jsonb)')
 await db.exec(fs.readFileSync(path.join(root,'docs/cloud-sync/overnight-validation-proposal.sql'),'utf8'))
 await check('proposal preserves validator security attributes and write RPC definition',async()=>{
  assert.deepEqual(await metadata(),originalMetadata)
  assert.equal(await definition('public.write_financial_snapshot(integer,bigint,jsonb)'),originalWrite)
 })
 for(const [start,end,rest] of [['08:00','17:00',60],['22:00','02:00',30],['19:00','00:00',0],['23:59','00:00',0],['00:00','23:59',1438]]) {
  await check(`accepts ${start}-${end} break ${rest}`,()=>validate(snapshot([shift(start,end,rest)])))
 }
 for(const [start,end,rest] of [['08:00','08:00',0],['22:00','02:00',240],['22:00','02:00',241],['22:00','02:00',-1],['22:00','02:00',0.5],['19:00','00:00',300],['23:59','00:00',1]]) {
  await check(`rejects ${start}-${end} break ${rest}`,()=>reject(()=>validate(snapshot([shift(start,end,rest)])),'PT422'))
 }
 const mixed=snapshot([shift('08:00','17:00',60,'day'),shift('22:00','02:00',30,'night'),shift('19:00','00:00',0,'midnight')])
 await check('accepts complete mixed snapshot',()=>validate(mixed))
 await check('rejects one invalid shift in a mixed snapshot',()=>reject(()=>validate(snapshot([...mixed.shifts,shift('22:00','02:00',240,'invalid')])),'PT422'))
 await check('retains duplicate-ID validation',()=>reject(()=>validate(snapshot([shift('08:00','10:00',0),shift('10:00','12:00',0)])),'PT422'))
 await auth(userA)
 await check('first write advances revision 0 to 1',async()=>assert.equal((await write(0,mixed)).snapshot.revision,1))
 await check('invalid write changes neither revision nor payload',async()=>{
  await reject(()=>write(1,snapshot([shift('22:00','02:00',240)])),'PT422')
  const row=(await db.query('SELECT revision,payload FROM public.financial_snapshots WHERE user_id=$1',[userA])).rows[0]
  assert.equal(Number(row.revision),1);assert.deepEqual(row.payload,mixed)
 })
 await check('stale expected revision rejected PT409',()=>reject(()=>write(0,mixed),'PT409'))
 await check('valid next write advances revision 1 to 2',async()=>assert.equal((await write(1,mixed)).snapshot.revision,2))
 await auth(userB)
 await check('second synthetic user starts at own revision 1',async()=>assert.equal((await write(0,snapshot([]))).snapshot.revision,1))
 await check('RLS SELECT under authenticated role sees only own snapshot',async()=>{
  await db.exec('SET ROLE authenticated')
  try {const rows=(await db.query('SELECT user_id FROM public.financial_snapshots')).rows;assert.deepEqual(rows.map(r=>r.user_id),[userB])}finally{await db.exec('RESET ROLE')}
 })
 await check('direct authenticated INSERT is denied',async()=>{
  await db.exec('SET ROLE authenticated')
  try {await reject(()=>db.query("INSERT INTO public.financial_snapshots(user_id,schema_version,revision,payload) VALUES($1,2,1,'{}')",['00000000-0000-4000-8000-000000000003']),'42501')}finally{await db.exec('RESET ROLE')}
 })
 await auth('','anon')
 await check('write RPC rejects absent authenticated identity',()=>reject(()=>write(0,mixed),'PT401'))
 await auth(userA)
 for (const zone of ['UTC','Asia/Ho_Chi_Minh','America/Los_Angeles']) {
  await check(`preserves start date across boundaries under timezone ${zone}`,async()=>{
   await db.query("SELECT set_config('TimeZone',$1,false)",[zone])
   const shifts=['2026-12-31','2026-11-30','2024-02-29'].map((date,index)=>({...shift('22:00','02:00',30,`boundary-${index}`),date}))
   const payload=snapshot(shifts)
   const revision=Number((await db.query('SELECT revision FROM public.financial_snapshots WHERE user_id=$1',[userA])).rows[0].revision)
   const result=await write(revision,payload)
   assert.deepEqual(result.snapshot.payload.shifts,shifts)
   assert.deepEqual(result.snapshot.payload.shifts.map(x=>x.date),['2026-12-31','2026-11-30','2024-02-29'])
  })
 }
 const beforeRollback=(await db.query('SELECT user_id,revision,payload FROM public.financial_snapshots ORDER BY user_id')).rows
 await db.exec(fs.readFileSync(path.join(root,'docs/cloud-sync/overnight-validation-rollback.sql'),'utf8'))
 await check('rollback restores exact baseline validator definition and security attributes',async()=>{
  assert.equal(await definition('public.validate_financial_snapshot(jsonb)'),originalDefinition)
  assert.deepEqual(await metadata(),originalMetadata)
  assert.equal(await definition('public.write_financial_snapshot(integer,bigint,jsonb)'),originalWrite)
 })
 await check('rollback leaves stored snapshots and revisions unchanged',async()=>{
  assert.deepEqual((await db.query('SELECT user_id,revision,payload FROM public.financial_snapshots ORDER BY user_id')).rows,beforeRollback)
 })
 await check('rollback accepts daytime but again rejects overnight',async()=>{
  await validate(snapshot([shift('08:00','17:00',60)]))
  await reject(()=>validate(snapshot([shift('22:00','02:00',30)])),'PT422')
 })
 console.log(JSON.stringify({passed:results.length,engine:'PGlite in-memory',productionAccess:false,limits:['Auth functions are synthetic fixtures','No real concurrent Supabase sessions/PostgREST/JWT or network tested','Only migration grants/policies represented; live database privileges not verified']},null,2))
} finally { await db.close() }
