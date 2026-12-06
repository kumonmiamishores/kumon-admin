-- Apply only to Miami Shores Attendance; additive wrapper around existing task workflow.
begin;
create schema ekms_audit_private;
revoke all on schema ekms_audit_private from public,anon,authenticated;
create function ekms_audit_private.queue(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ref text; kind text; note text; req jsonb; existing task_workspace_private.tasks%rowtype; title text;
begin
 if actor is null or not public.has_staff_role(array['owner','instructor']) then raise exception 'Instructor access required' using errcode='42501'; end if;
 kind:=p_payload->>'kind';ref:=p_payload->>'reference';note:=btrim(p_payload->>'summary');
 if kind is null or kind not in ('deposit','recurring','invoice') or ref is null or length(ref)>180 or note is null or length(note) not between 10 and 1500 then raise exception 'Invalid exception'; end if;
 if kind='deposit' and ref !~ '^Deposit snapshot [0-9a-f-]{36} group [0-9]{1,6}$' or kind='recurring' and ref !~ '^QBO recurring template [0-9]{1,30}$' or kind='invoice' and ref !~ '^QBO customer [0-9]{1,30} · invoice ID [0-9]{1,30}$' then raise exception 'Invalid evidence reference'; end if;
 perform pg_advisory_xact_lock(hashtextextended('ekms-audit:'||ref,0));
 select * into existing from task_workspace_private.tasks t where t.source='Correction request' and t.reference=ref and t.status<>'Closed' order by t.created_at limit 1;
 if found then return jsonb_build_object('id',existing.id,'existing',true); end if;
 title:=case kind when 'deposit' then 'Review security deposit exception' when 'recurring' then 'Review recurring billing exception' else 'Review proposed invoice correction' end;
 req:=jsonb_build_object('request_id',gen_random_uuid(),'category','Accounting','title',title,'due',(now() at time zone 'America/New_York')::date,'source','Correction request','reference',ref,'instructions',note,'verify_only',true,'actions',jsonb_build_array('Review the source evidence and verify the current student/family identity and accounting treatment.','Record the decision and supporting evidence. No QuickBooks posting or invoice change is permitted through eKMS.'));
 return public.task_workspace('create',req);
end $$;
revoke all on function ekms_audit_private.queue(jsonb) from public,anon,authenticated;
grant usage on schema ekms_audit_private to authenticated;
grant execute on function ekms_audit_private.queue(jsonb) to authenticated;
create function public.ekms_audit_exception(p_payload jsonb) returns jsonb language sql security invoker set search_path='' as $$ select ekms_audit_private.queue(p_payload) $$;
revoke all on function public.ekms_audit_exception(jsonb) from public,anon,authenticated;
grant execute on function public.ekms_audit_exception(jsonb) to authenticated;
commit;
