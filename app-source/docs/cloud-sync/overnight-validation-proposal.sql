-- REVIEW ONLY: not a managed migration and NOT applied to any database.
-- Preserve all other checks and function signature; no financial rows are changed.
BEGIN;
CREATE OR REPLACE FUNCTION public.validate_financial_snapshot(p_payload jsonb) RETURNS void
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
COMMIT;
