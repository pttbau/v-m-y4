-- STAGING ONLY: intended project dpmhsfctqkllyplrdiad. NOT Production.
-- Preparation only; execution needs separate explicit approval.
-- The database cannot prove the dashboard project reference: verify dashboard URL manually.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('vimay.staging_confirmation',true) IS DISTINCT FROM 'dpmhsfctqkllyplrdiad' THEN
  RAISE EXCEPTION 'STOP: confirm staging dashboard project before setting vimay.staging_confirmation';
 END IF;
 IF to_regclass('public.financial_snapshots') IS NOT NULL OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('snapshot_valid_date','snapshot_valid_timestamp','snapshot_fields','validate_financial_snapshot','read_financial_snapshot','write_financial_snapshot')) THEN
  RAISE EXCEPTION 'STOP: expected empty snapshot schema; do not overwrite existing objects';
 END IF;
 IF to_regprocedure('auth.uid()') IS NULL OR to_regprocedure('auth.role()') IS NULL THEN
  RAISE EXCEPTION 'STOP: Supabase auth functions unavailable';
 END IF;
END;
$guard$;
CREATE TABLE public.financial_snapshots (
  user_id uuid PRIMARY KEY,
  schema_version integer NOT NULL CHECK (schema_version = 2),
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- New Supabase projects may grant table privileges by default. Make this table explicit.
REVOKE ALL ON TABLE public.financial_snapshots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.financial_snapshots TO authenticated;
GRANT ALL ON public.financial_snapshots TO service_role;
ALTER TABLE public.financial_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY snapshot_owner_read ON public.financial_snapshots FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
COMMENT ON TABLE public.financial_snapshots IS 'Private current backup snapshots. Direct client writes are forbidden; use revision-checked RPC.';

CREATE FUNCTION public.snapshot_valid_date(value text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  RETURN value ~ '^\d{4}-\d{2}-\d{2}$' AND to_char(value::date, 'YYYY-MM-DD') = value;
EXCEPTION WHEN OTHERS THEN RETURN false;
END;
$$;
CREATE FUNCTION public.snapshot_valid_timestamp(value text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  RETURN value ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'
    AND to_char(value::timestamptz AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') = value;
EXCEPTION WHEN OTHERS THEN RETURN false;
END;
$$;

-- Small, closed vocabulary for required backup fields. Unknown payload fields are preserved,
-- exactly as in the current browser backup parser; they do not grant permissions.
CREATE FUNCTION public.snapshot_fields(value jsonb, rules jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE field record; item jsonb; text_value text; n numeric; kind text;
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
  FOR field IN SELECT key, r.value AS rule FROM jsonb_each(rules) r LOOP
    IF NOT (value ? field.key) THEN RETURN false; END IF;
    item := value->field.key;
    text_value := value->>field.key;
    IF jsonb_typeof(field.rule) = 'array' THEN
      IF NOT (field.rule @> jsonb_build_array(item)) THEN RETURN false; END IF;
      CONTINUE;
    END IF;
    kind := field.rule #>> '{}';
    IF kind IN ('string','nonempty','date','timestamp','time','archive') THEN
      IF kind = 'archive' AND item = 'null'::jsonb THEN CONTINUE; END IF;
      IF jsonb_typeof(item) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
      IF kind = 'nonempty' AND length(text_value) = 0 THEN RETURN false; END IF;
      IF kind = 'date' AND NOT public.snapshot_valid_date(text_value) THEN RETURN false; END IF;
      IF kind IN ('timestamp','archive') AND NOT public.snapshot_valid_timestamp(text_value) THEN RETURN false; END IF;
      IF kind = 'time' AND text_value !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN RETURN false; END IF;
    ELSIF kind IN ('integer','positive','nonnegative') THEN
      IF jsonb_typeof(item) IS DISTINCT FROM 'number' THEN RETURN false; END IF;
      n := text_value::numeric;
      IF n <> trunc(n) OR abs(n) > 9007199254740991 THEN RETURN false; END IF;
      IF kind = 'positive' AND n <= 0 THEN RETURN false; END IF;
      IF kind = 'nonnegative' AND n < 0 THEN RETURN false; END IF;
    ELSIF kind IN ('array','object') THEN
      IF jsonb_typeof(item) IS DISTINCT FROM kind THEN RETURN false; END IF;
    ELSE
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

CREATE FUNCTION public.validate_financial_snapshot(p_payload jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  item jsonb; items jsonb; key text; rules jsonb; source_key text; seen_sources text[] := '{}';
  account_ids text[]; income_ids text[]; shift_ids text[]; category_ids text[]; deleted_ids text[]; referenced_deleted text[] := '{}';
  duration integer;
BEGIN
  IF p_payload IS NULL OR octet_length(p_payload::text) > 5242880 THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Snapshot must be non-null and at most 5 MiB of normalized JSON.';
  END IF;
  IF NOT public.snapshot_fields(p_payload,'{"app":["vi-may"],"version":[2],"createdAt":"timestamp","shifts":"array","wallet":"object","deletedShiftIds":"array"}'::jsonb)
    OR NOT public.snapshot_fields(p_payload->'wallet','{"version":[4],"accounts":"array","incomes":"array","movements":"array","categories":"array"}'::jsonb) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Expected current vi-may backup version 2, wallet version 4.';
  END IF;
  FOR key IN SELECT unnest(ARRAY['shifts','accounts','incomes','movements','categories']) LOOP
    items := CASE WHEN key = 'shifts' THEN p_payload->key ELSE p_payload->'wallet'->key END;
    rules := CASE key
      WHEN 'shifts' THEN '{"id":"nonempty","date":"date","start":"time","end":"time","breakMinutes":"nonnegative","place":"string","hourlyRate":"positive"}'::jsonb
      WHEN 'accounts' THEN '{"id":"nonempty","name":"nonempty","type":["cash","bank","ewallet","other"],"color":["sage","blush","butter","sky","lavender"],"note":"string","createdAt":"timestamp","archivedAt":"archive"}'::jsonb
      WHEN 'incomes' THEN '{"id":"nonempty","title":"nonempty","amount":"positive","date":"date","source":"string","note":"string","createdAt":"timestamp"}'::jsonb
      WHEN 'movements' THEN '{"id":"nonempty","kind":["opening","adjustment","transfer","income","expense"],"amount":"integer","date":"date","createdAt":"timestamp","note":"string"}'::jsonb
      ELSE '{"id":"nonempty","label":"nonempty","color":["amber","blue","rose","violet","teal","pink","green","peach","brown","gray"],"icon":["food","coffee","transport","fuel","shopping","shirt","study","book","bills","wifi","phone","fun","game","travel","health","sport","beauty","home","pet","baby","gift","savings","work","other"]}'::jsonb
    END;
    FOR item IN SELECT value FROM jsonb_array_elements(items) LOOP
      IF NOT public.snapshot_fields(item,rules) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid required record fields, types, dates or enum values.';
      END IF;
      IF key = 'categories' AND ((item->>'label') !~ '\S' OR length(item->>'label') > 30) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Category label must contain text and be at most 30 characters.';
      END IF;
      IF key = 'shifts' THEN
        duration := (split_part(item->>'end',':',1)::int * 60 + split_part(item->>'end',':',2)::int)
          - (split_part(item->>'start',':',1)::int * 60 + split_part(item->>'start',':',2)::int);
        -- Earlier end clock means next day; equal clocks remain zero/invalid.
        IF duration < 0 THEN duration := duration + 1440; END IF;
        IF duration <= 0 OR (item->>'breakMinutes')::numeric >= duration THEN
          RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Shift duration must be positive (overnight allowed) and break must be shorter than duration.';
        END IF;
      END IF;
    END LOOP;
    IF (SELECT count(*) <> count(DISTINCT x->>'id') FROM jsonb_array_elements(items) x) THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Duplicate record IDs.';
    END IF;
  END LOOP;
  IF jsonb_array_length(p_payload->'wallet'->'categories') > 40 THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'At most 40 categories.';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_payload->'deletedShiftIds') LOOP
    IF jsonb_typeof(item) IS DISTINCT FROM 'string' OR length(item #>> '{}') = 0 THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Deleted shift IDs must be nonempty strings.';
    END IF;
  END LOOP;
  SELECT coalesce(array_agg(x->>'id'),'{}') INTO account_ids FROM jsonb_array_elements(p_payload->'wallet'->'accounts') x;
  SELECT coalesce(array_agg(x->>'id'),'{}') INTO income_ids FROM jsonb_array_elements(p_payload->'wallet'->'incomes') x;
  SELECT coalesce(array_agg(x->>'id'),'{}') INTO shift_ids FROM jsonb_array_elements(p_payload->'shifts') x;
  SELECT coalesce(array_agg(x->>'id'),'{}') INTO category_ids FROM jsonb_array_elements(p_payload->'wallet'->'categories') x;
  SELECT coalesce(array_agg(x),'{}') INTO deleted_ids FROM jsonb_array_elements_text(p_payload->'deletedShiftIds') x;
  IF cardinality(deleted_ids) <> (SELECT count(DISTINCT x) FROM unnest(deleted_ids) x) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Duplicate deleted shift IDs.';
  END IF;
  IF NOT 'other' = ANY(category_ids) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Fallback other category is required.';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_payload->'wallet'->'movements') LOOP
    IF (item->>'kind' = 'adjustment' AND (item->>'amount')::bigint = 0)
      OR (item->>'kind' <> 'adjustment' AND (item->>'amount')::bigint <= 0) THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid movement amount.';
    END IF;
    IF item->>'kind' = 'transfer' THEN
      IF NOT public.snapshot_fields(item,'{"fromAccountId":"nonempty","toAccountId":"nonempty","fromName":"string","toName":"string"}'::jsonb) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid transfer fields.';
      END IF;
      IF NOT (item->>'fromAccountId' = ANY(account_ids)) OR NOT (item->>'toAccountId' = ANY(account_ids)) OR item->>'fromAccountId' = item->>'toAccountId' THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid transfer accounts.';
      END IF;
    ELSE
      IF NOT public.snapshot_fields(item,'{"accountId":"nonempty"}'::jsonb) OR NOT (item->>'accountId' = ANY(account_ids)) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Movement account does not exist.';
      END IF;
    END IF;
    IF item->>'kind' IN ('expense','income') THEN
      IF NOT public.snapshot_fields(item,'{"source":"object","category":"nonempty"}'::jsonb)
        OR NOT public.snapshot_fields(item->'source','{"type":["manual","shift","income"]}'::jsonb) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid movement source.';
      END IF;
    END IF;
    IF item->>'kind' = 'expense' THEN
      IF NOT public.snapshot_fields(item,'{"title":"nonempty","method":["","cash","transfer","card","qr","other"]}'::jsonb)
        OR item->'source'->>'type' <> 'manual' OR NOT (item->>'category' = ANY(category_ids)) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid expense fields, source or category.';
      END IF;
    ELSIF item->>'kind' = 'income' THEN
      IF item->'source'->>'type' = 'manual' THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Income must reference a shift or income record.';
      ELSIF item->'source'->>'type' = 'income' THEN
        IF NOT public.snapshot_fields(item->'source','{"incomeId":"nonempty"}'::jsonb) OR NOT (item->'source'->>'incomeId' = ANY(income_ids)) THEN
          RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Income source does not exist.';
        END IF;
        source_key := 'income:' || (item->'source'->>'incomeId');
      ELSE
        IF NOT public.snapshot_fields(item->'source','{"shiftId":"nonempty"}'::jsonb) THEN
          RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Invalid shift source ID.';
        END IF;
        source_key := 'shift:' || (item->'source'->>'shiftId');
        IF NOT (item->'source'->>'shiftId' = ANY(shift_ids)) THEN
          referenced_deleted := array_append(referenced_deleted,item->'source'->>'shiftId');
          IF NOT (item->'source'->>'shiftId' = ANY(deleted_ids)) THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Missing shift source must be declared deleted.';
          END IF;
        END IF;
      END IF;
      IF source_key = ANY(seen_sources) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Duplicate income receipt source.';
      END IF;
      seen_sources := array_append(seen_sources,source_key);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM unnest(deleted_ids) d WHERE d = ANY(shift_ids) OR NOT (d = ANY(referenced_deleted))) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_SNAPSHOT', DETAIL = 'Deleted shift declarations do not match receipts.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.snapshot_valid_date(text), public.snapshot_valid_timestamp(text), public.snapshot_fields(jsonb,jsonb), public.validate_financial_snapshot(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.read_financial_snapshot() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE row public.financial_snapshots;
BEGIN
  IF auth.uid() IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'AUTH_REQUIRED';
  END IF;
  SELECT * INTO row FROM public.financial_snapshots WHERE user_id = auth.uid();
  IF NOT FOUND THEN RETURN jsonb_build_object('snapshot',null,'revision',0); END IF;
  RETURN jsonb_build_object('snapshot',jsonb_build_object('schemaVersion',row.schema_version,'revision',row.revision,'updatedAt',row.updated_at,'payload',row.payload));
END;
$$;
CREATE FUNCTION public.write_financial_snapshot(p_schema_version integer, p_expected_revision bigint, p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); row public.financial_snapshots; current_revision bigint;
BEGIN
  IF caller IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'AUTH_REQUIRED';
  END IF;
  IF p_schema_version IS DISTINCT FROM 2 OR p_expected_revision IS NULL OR p_expected_revision < 0 OR p_expected_revision >= 9007199254740991 THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'INVALID_REQUEST', DETAIL = 'schemaVersion must be 2; expectedRevision must be a nonnegative safe integer below the revision limit.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(caller::text,721391));
  SELECT * INTO row FROM public.financial_snapshots WHERE user_id = caller FOR UPDATE;
  current_revision := coalesce(row.revision,0);
  IF p_expected_revision <> current_revision THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'REVISION_CONFLICT', DETAIL = jsonb_build_object('currentRevision',current_revision)::text;
  END IF;
  PERFORM public.validate_financial_snapshot(p_payload);
  INSERT INTO public.financial_snapshots(user_id,schema_version,revision,payload,updated_at)
    VALUES(caller,p_schema_version,current_revision+1,p_payload,clock_timestamp())
    ON CONFLICT(user_id) DO UPDATE SET schema_version=EXCLUDED.schema_version,revision=EXCLUDED.revision,payload=EXCLUDED.payload,updated_at=EXCLUDED.updated_at
    RETURNING * INTO row;
  RETURN jsonb_build_object('snapshot',jsonb_build_object('schemaVersion',row.schema_version,'revision',row.revision,'updatedAt',row.updated_at,'payload',row.payload));
END;
$$;
REVOKE ALL ON FUNCTION public.read_financial_snapshot(), public.write_financial_snapshot(integer,bigint,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_financial_snapshot(), public.write_financial_snapshot(integer,bigint,jsonb) TO authenticated;

COMMIT;
