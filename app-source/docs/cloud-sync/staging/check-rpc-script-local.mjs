// Local in-memory validation only; no network/env/database credentials.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
const dir = path.dirname(fileURLToPath(import.meta.url))
const db = new PGlite()
try {
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('request.jwt.claim.role',true) $$;
 GRANT USAGE ON SCHEMA auth TO authenticated,anon; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated,anon;`)
 await db.exec("SET vimay.staging_confirmation='dpmhsfctqkllyplrdiad'")
 await db.exec(fs.readFileSync(path.join(dir,'01-bootstrap-staging-REVIEW.sql'),'utf8'))
 const results = await db.exec(fs.readFileSync(path.join(dir,'04-rpc-roles-ROLLBACK-TEST.sql'),'utf8'))
 assert.equal(Number((await db.query('SELECT count(*) AS n FROM public.financial_snapshots')).rows[0].n),0)
 console.log(JSON.stringify({passed:true,testOutput:results.filter(r=>r.rows.length).flatMap(r=>r.rows),rowsAfterRollback:0,environment:'PGlite local only; auth functions simulated'},null,2))
} finally { await db.close() }
