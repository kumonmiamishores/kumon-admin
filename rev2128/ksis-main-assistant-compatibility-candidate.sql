-- Rev21.28 Main Assistant compatibility candidate, 2026-12-07.
-- NOT APPLIED. Run in isolated rehearsal; remove ROLLBACK only with explicit production authorization.
-- Preserves explicit verify_student_identity entitlement, admin-only acceptance and financial review.
BEGIN;
DO $migration$
DECLARE
  item record; before_def text; after_def text; actual_oid oid;
  before_acl aclitem[]; before_owner oid; before_security boolean; before_config text[];
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('public.ksis_report_workspace(text,uuid,bigint,jsonb)','fb4f181adb2982271b82ae5eb62f5f0a'),
    ('public.ksis_report_workspace_v2(text,uuid,bigint,jsonb)','cd0abad3784b2d7bddcc3594c4ff4515'),
    ('public.ksis_set_verifier(uuid,boolean)','8c75199df9e3fbbcd513b0ff8c981525'),
    ('public.ksis_verify_student(uuid,text,text,text,text)','fc3af4f1a4114d5154aa5ffe99b63f60')
  ) t(signature, expected_hash)
  LOOP
    actual_oid := to_regprocedure(item.signature);
    IF actual_oid IS NULL THEN RAISE EXCEPTION 'Missing function: %', item.signature; END IF;
    SELECT pg_get_functiondef(oid),proacl,proowner,prosecdef,proconfig
      INTO STRICT before_def,before_acl,before_owner,before_security,before_config
      FROM pg_proc WHERE oid=actual_oid;
    IF md5(before_def) <> item.expected_hash THEN RAISE EXCEPTION 'Baseline changed: %',item.signature; END IF;
    IF regexp_count(before_def,$re$role\s*=\s*'front_desk'$re$) <> 1 THEN RAISE EXCEPTION 'Unexpected role predicate: %',item.signature; END IF;
    after_def := regexp_replace(before_def,$re$role\s*=\s*'front_desk'$re$,$replacement$role IN ('front_desk','main_assistant')$replacement$);
    IF item.signature LIKE 'public.ksis_set_verifier%' THEN
      after_def := replace(after_def,'Target is not an active front desk user','Target is not an active eligible assistant');
    END IF;
    EXECUTE after_def;
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=actual_oid AND proacl IS NOT DISTINCT FROM before_acl AND proowner=before_owner AND prosecdef=before_security AND proconfig IS NOT DISTINCT FROM before_config)
      THEN RAISE EXCEPTION 'Function security metadata changed: %', item.signature; END IF;
    IF has_function_privilege('anon',actual_oid,'EXECUTE') THEN RAISE EXCEPTION 'Anonymous access unexpected'; END IF;
  END LOOP;
END $migration$;
-- No change to staff profiles, grants, existing verified records, or function privileges.
-- Before authorized commit: role-based synthetic tests and rollback rehearsal; verify all four function definitions.
ROLLBACK;
