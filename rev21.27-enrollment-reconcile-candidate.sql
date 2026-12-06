-- Candidate for Miami Shores Attendance only. No student/contact/pickup writes.
begin;
create schema ekms_enrollment_review;
revoke all on schema ekms_enrollment_review from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ekms-enrollment-review','ekms-enrollment-review',false,20000000,array['application/pdf']);
create policy enrollment_review_read on storage.objects for select to authenticated using(bucket_id='ekms-enrollment-review' and public.has_staff_role(array['owner','instructor']));
create policy enrollment_review_insert on storage.objects for insert to authenticated with check(bucket_id='ekms-enrollment-review' and name ~ '^[0-9a-f]{64}\.pdf$' and public.has_staff_role(array['owner','instructor']));
create table ekms_enrollment_review.documents(
 id uuid primary key default gen_random_uuid(), digest text not null unique check(digest ~ '^[0-9a-f]{64}$'), student_id uuid not null references public.students(id),
 filename text not null, extraction jsonb not null, findings jsonb not null, imported_by uuid not null, imported_at timestamptz not null default now()
);
create table ekms_enrollment_review.decisions(
 id uuid primary key default gen_random_uuid(), document_id uuid not null references ekms_enrollment_review.documents(id), actor uuid not null, decision text not null check(decision in ('reviewed','follow_up')), note text not null, created_at timestamptz not null default now()
);
alter table ekms_enrollment_review.documents enable row level security;
alter table ekms_enrollment_review.decisions enable row level security;
revoke all on all tables in schema ekms_enrollment_review from public,anon,authenticated;
create function ekms_enrollment_review.run(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); d ekms_enrollment_review.documents%rowtype; h text; st uuid; note text; decision text; ref text; existing uuid;
begin
 if actor is null or not public.has_staff_role(array['owner','instructor']) then raise exception 'Instructor access required' using errcode='42501'; end if;
 if p_action='list' then
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.imported_at desc) from (select z.id,z.digest,z.student_id,z.filename,z.imported_at,s.first_name,s.last_name,s.active,(select x.decision from ekms_enrollment_review.decisions x where x.document_id=z.id order by x.created_at desc,x.id desc limit 1) as decision from ekms_enrollment_review.documents z join public.students s on s.id=z.student_id order by z.imported_at desc limit 500) q),'[]'::jsonb);
 elsif p_action='save' then
 if p_payload is null or octet_length(p_payload::text)>100000 then raise exception 'Invalid payload'; end if;
 h:=p_payload->>'digest';st:=(p_payload->>'student_id')::uuid;
 if h is null or h !~ '^[0-9a-f]{64}$' or not exists(select 1 from public.students s where s.id=st and s.retired_duplicate_of is null) or not exists(select 1 from storage.objects o where o.bucket_id='ekms-enrollment-review' and o.name=h||'.pdf') or length(coalesce(p_payload->>'filename','')) not between 1 and 255 or jsonb_typeof(p_payload->'extraction') is distinct from 'object' or jsonb_typeof(p_payload->'findings') is distinct from 'array' then raise exception 'Invalid document or student'; end if;
 perform pg_advisory_xact_lock(hashtextextended('enrollment-review:'||h,0));
 select * into d from ekms_enrollment_review.documents x where x.digest=h;
 if found then if d.student_id<>st then raise exception 'Document already linked to another student'; end if;return to_jsonb(d);end if;
 insert into ekms_enrollment_review.documents(digest,student_id,filename,extraction,findings,imported_by) values(h,st,p_payload->>'filename',p_payload->'extraction',p_payload->'findings',actor) returning * into d;
 return to_jsonb(d);
 elsif p_action in ('get','decide','queue') then
 select * into strict d from ekms_enrollment_review.documents x where x.id=(p_payload->>'id')::uuid;
 if p_action='get' then return to_jsonb(d)||jsonb_build_object('history',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from ekms_enrollment_review.decisions x where x.document_id=d.id),'[]'::jsonb));end if;
 if p_action='queue' then
 ref:='Enrollment review '||d.id::text;
 perform pg_advisory_xact_lock(hashtextextended(ref,0));
 select t.id into existing from task_workspace_private.tasks t where t.reference=ref and t.status<>'Closed' order by t.created_at limit 1;
 if found then return jsonb_build_object('existing',true,'id',existing);end if;
 return public.task_workspace('create',jsonb_build_object('request_id',gen_random_uuid(),'student_id',d.student_id,'category','Student Records','title','Review enrollment document discrepancies','due',(now() at time zone 'America/New_York')::date,'source','Manual task','reference',ref,'instructions','Review saved enrollment evidence and confirm current contact information. Preserve subjects, billing and pickup authorization.','verify_only',true,'actions',jsonb_build_array('Verify discrepancies against current family information.','Record approved changes through the student profile; retain original evidence.')));
 end if;
 note:=btrim(p_payload->>'note');decision:=p_payload->>'decision';
 if note is null or length(note) not between 3 and 2000 or decision is null or decision not in ('reviewed','follow_up') then raise exception 'Review note required';end if;
 insert into ekms_enrollment_review.decisions(document_id,actor,decision,note) values(d.id,actor,decision,note);
 return jsonb_build_object('ok',true);
 else raise exception 'Unknown action';end if;
end $$;
revoke all on function ekms_enrollment_review.run(text,jsonb) from public,anon,authenticated;
grant usage on schema ekms_enrollment_review to authenticated;
grant execute on function ekms_enrollment_review.run(text,jsonb) to authenticated;
create function public.ekms_enrollment_review(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select ekms_enrollment_review.run(p_action,p_payload)$$;
revoke all on function public.ekms_enrollment_review(text,jsonb) from public,anon,authenticated;
grant execute on function public.ekms_enrollment_review(text,jsonb) to authenticated;
commit;
