-- STAGING ONLY; proposed read-only checks. Not executed by Claude.
SELECT current_database(), current_user, current_setting('TimeZone') AS timezone,
       current_setting('server_version') AS version;
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) AS owner
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname='financial_snapshots';
SELECT policyname, roles, cmd, qual, with_check FROM pg_policies
WHERE schemaname='public' AND tablename='financial_snapshots';
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' AND table_name='financial_snapshots';
SELECT p.oid::regprocedure AS signature, pg_get_userbyid(p.proowner) AS owner,
       p.proacl, p.prosecdef, p.provolatile, p.proisstrict,
       p.proleakproof, p.proparallel, p.proconfig,
       pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN (
 'snapshot_valid_date','snapshot_valid_timestamp','snapshot_fields',
 'validate_financial_snapshot','read_financial_snapshot','write_financial_snapshot'
);
