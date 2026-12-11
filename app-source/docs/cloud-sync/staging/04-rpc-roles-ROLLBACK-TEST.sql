-- STAGING ONLY dpmhsfctqkllyplrdiad; NEVER run on the app Production project.
-- SQL-level identity simulation, NOT genuine Auth login/JWT/PostgREST or concurrent sessions.
-- Run the WHOLE file. Successful test rows are rolled back. No schema modifications.
BEGIN;
SET LOCAL vimay.staging_confirmation = 'dpmhsfctqkllyplrdiad';
DO $test$
DECLARE
 a uuid := 'a1111111-1111-4111-8111-111111111111';
 b uuid := 'b2222222-2222-4222-8222-222222222222';
 payload jsonb;
 result jsonb;
 rejected boolean;
 n integer;
BEGIN
 IF current_setting('vimay.staging_confirmation',true) <> 'dpmhsfctqkllyplrdiad' THEN RAISE EXCEPTION 'Wrong staging confirmation'; END IF;
 -- Operator must independently verify dashboard project URL: this setting does not prove identity.
 IF EXISTS (SELECT 1 FROM public.financial_snapshots WHERE user_id IN (a,b)) THEN
  RAISE EXCEPTION 'STOP: test identities already have data; no overwrite permitted';
 END IF;
 payload := '{"app":"vi-may","version":2,"createdAt":"2026-12-03T00:00:00.000Z","shifts":[{"id":"rpc-night-fixture","date":"2026-12-31","start":"22:00","end":"02:00","breakMinutes":30,"place":"Synthetic staging only","hourlyRate":25000}],"wallet":{"version":4,"accounts":[],"incomes":[],"movements":[],"categories":[{"id":"other","label":"Khác","color":"gray","icon":"other"}]},"deletedShiftIds":[]}'::jsonb;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 IF auth.uid() IS DISTINCT FROM a OR auth.role() IS DISTINCT FROM 'authenticated' THEN RAISE EXCEPTION 'Identity fixture failed'; END IF;
 result := public.read_financial_snapshot();
 IF result->'snapshot' IS DISTINCT FROM 'null'::jsonb OR result->>'revision' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Empty read failed'; END IF;
 result := public.write_financial_snapshot(2,0,payload);
 IF result#>>'{snapshot,revision}' IS DISTINCT FROM '1' OR result#>'{snapshot,payload}' IS DISTINCT FROM payload THEN RAISE EXCEPTION 'First write failed'; END IF;
 result := public.read_financial_snapshot();
 IF result#>'{snapshot,payload}' IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Read after write failed'; END IF;
 rejected := false;
 BEGIN PERFORM public.write_financial_snapshot(2,0,payload); EXCEPTION WHEN SQLSTATE 'PT409' THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Stale revision was not rejected'; END IF;
 rejected := false;
 BEGIN PERFORM public.write_financial_snapshot(2,1,jsonb_set(payload,'{shifts,0,breakMinutes}','240')); EXCEPTION WHEN SQLSTATE 'PT422' THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Invalid break was not rejected'; END IF;
 result := public.read_financial_snapshot();
 IF result#>>'{snapshot,revision}' IS DISTINCT FROM '1' OR result#>'{snapshot,payload}' IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Failed write changed stored data'; END IF;
 result := public.write_financial_snapshot(2,1,payload);
 IF result#>>'{snapshot,revision}' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Revision increment failed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 IF auth.uid() IS DISTINCT FROM b THEN RAISE EXCEPTION 'Second identity fixture failed'; END IF;
 result := public.read_financial_snapshot();
 IF result->'snapshot' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Second user read another snapshot'; END IF;
 SELECT count(*) INTO n FROM public.financial_snapshots WHERE user_id=a;
 IF n <> 0 THEN RAISE EXCEPTION 'RLS exposed first user'; END IF;
 rejected := false;
 BEGIN INSERT INTO public.financial_snapshots(user_id,schema_version,revision,payload) VALUES(b,2,1,payload); EXCEPTION WHEN insufficient_privilege THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct INSERT unexpectedly allowed'; END IF;
 rejected := false;
 BEGIN UPDATE public.financial_snapshots SET revision=999 WHERE user_id=a; EXCEPTION WHEN insufficient_privilege THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct UPDATE unexpectedly allowed'; END IF;
 rejected := false;
 BEGIN DELETE FROM public.financial_snapshots WHERE user_id=a; EXCEPTION WHEN insufficient_privilege THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct DELETE unexpectedly allowed'; END IF;
 result := public.write_financial_snapshot(2,0,payload);
 IF result#>>'{snapshot,revision}' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Second user revision isolation failed'; END IF;
 RESET ROLE;
 -- Both synthetic identities exist only inside this uncommitted transaction.
 SELECT count(*) INTO n FROM public.financial_snapshots WHERE user_id IN(a,b);
 IF n <> 2 THEN RAISE EXCEPTION 'Expected exactly two test snapshots'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claim.role','anon',true);
 PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
 SET LOCAL ROLE anon;
 rejected := false;
 BEGIN PERFORM public.read_financial_snapshot(); EXCEPTION WHEN insufficient_privilege OR SQLSTATE 'PT401' THEN rejected := true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Anonymous read unexpectedly allowed'; END IF;
 RESET ROLE;
END;
$test$;
SELECT 'PASS: RPC, revision and SQL-role isolation checks' AS result,
       'SQL identity simulation only; not real login or concurrency' AS limitations,
       'ROLLBACK follows: no test snapshots retained' AS cleanup;
ROLLBACK;
