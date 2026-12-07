-- Rev21.28 isolated candidate ONLY. Requires documents.sql in a sandbox.
-- No authorization event, contact, attendance, enrollment, accounting or payment writes.
-- Review security, all existing storage policies, binary validation/DLP and rollback before deployment.
begin;
create table ekms_documents.intake_reservations(
 request_id uuid primary key,
 actor uuid not null,
 student_id uuid not null references public.students(id),
 kind text not null check(kind in ('enrollment','amendment','pickup','information','emergency','departure','corporate_media','center_media','revocation','other')),
 form_version text not null check(length(form_version) between 1 and 120),
 filename text not null check(length(filename) between 1 and 255),
 expected_size bigint not null check(expected_size between 5 and 20000000),
 claimed_digest text not null check(claimed_digest ~ '^[a-f0-9]{64}$'),
 storage_path text not null unique,
 created_at timestamptz not null default now(),
 document_id uuid unique references ekms_documents.documents(id)
);
alter table ekms_documents.intake_reservations enable row level security;
revoke all on ekms_documents.intake_reservations from public,anon,authenticated;
-- Narrow policy predicate: private staged path is reserved for current actor, not raw file name.
create function ekms_documents.can_upload_reserved(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.has_staff_role(array['owner','instructor'])
 and exists(select 1 from ekms_documents.intake_reservations r
 where r.storage_path=p_path and r.actor=auth.uid() and r.document_id is null and r.created_at>now()-interval '24 hours')
$$;
revoke all on function ekms_documents.can_upload_reserved(text) from public,anon,authenticated;
grant execute on function ekms_documents.can_upload_reserved(text) to authenticated;
create policy document_reserved_upload on storage.objects for insert to authenticated
 with check(bucket_id='ekms-student-documents' and ekms_documents.can_upload_reserved(name));
-- No UPDATE/DELETE policy: original cannot be replaced by client.
-- Narrow reads to registered originals; staged orphans remain inaccessible through direct download.
create function ekms_documents.can_read_registered(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.has_staff_role(array['owner','instructor'])
 and exists(select 1 from ekms_documents.documents d where d.storage_path=p_path)
$$;
revoke all on function ekms_documents.can_read_registered(text) from public,anon,authenticated;
grant execute on function ekms_documents.can_read_registered(text) to authenticated;
drop policy student_documents_read on storage.objects;
create policy student_documents_read on storage.objects for select to authenticated
 using(bucket_id='ekms-student-documents' and ekms_documents.can_read_registered(name));
create function ekms_documents.intake(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_request uuid; v_student uuid; v_row ekms_documents.intake_reservations%rowtype; v_doc uuid; v_size bigint;
begin
 if v_actor is null or not public.has_staff_role(array['owner','instructor']) then raise exception 'Instructor access required' using errcode='42501'; end if;
 if p_payload is null or octet_length(p_payload::text)>10000 then raise exception 'Invalid payload'; end if;
 v_request:=(p_payload->>'request_id')::uuid;
 if v_request is null then raise exception 'Request ID required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_request::text,0));
 select * into v_row from ekms_documents.intake_reservations where request_id=v_request;
 if found and v_row.actor<>v_actor then raise exception 'Request unavailable' using errcode='42501'; end if;
 if p_action='reserve' then
  v_student:=(p_payload->>'student_id')::uuid;
  if p_payload->>'classification' is distinct from 'ordinary' or p_payload->'reviewed' is distinct from 'true'::jsonb then raise exception 'Ordinary document assignment review required'; end if;
  if not exists(select 1 from public.students where id=v_student and retired_duplicate_of is null) then raise exception 'Student unavailable';end if;
  if v_row.request_id is null then
   insert into ekms_documents.intake_reservations(request_id,actor,student_id,kind,form_version,filename,expected_size,claimed_digest,storage_path)
   values(v_request,v_actor,v_student,p_payload->>'kind',p_payload->>'form_version',p_payload->>'filename',(p_payload->>'size')::bigint,p_payload->>'digest',gen_random_uuid()::text||'.pdf') returning * into v_row;
  elsif v_row.student_id is distinct from v_student or v_row.kind is distinct from p_payload->>'kind' or v_row.form_version is distinct from p_payload->>'form_version' or v_row.filename is distinct from p_payload->>'filename' or v_row.expected_size is distinct from (p_payload->>'size')::bigint or v_row.claimed_digest is distinct from p_payload->>'digest' then
   raise exception 'Request parameters changed; review a new request';
  end if;
 elsif p_action='finalize' then
  if v_row.request_id is null then raise exception 'Request unavailable';end if;
  if v_row.document_id is null then
   if not exists(select 1 from public.students where id=v_row.student_id and retired_duplicate_of is null) then raise exception 'Student unavailable';end if;
   select case when o.metadata->>'size' ~ '^[0-9]{1,9}$' then (o.metadata->>'size')::bigint else null end into v_size
    from storage.objects o where o.bucket_id='ekms-student-documents' and o.name=v_row.storage_path and o.owner_id=v_actor::text and o.metadata->>'mimetype'='application/pdf';
   if v_size is distinct from v_row.expected_size then raise exception 'Reserved original not available or size mismatch'; end if;
   -- Registration of evidence ONLY. Signer/date intentionally NULL; claimed digest is not verified bytes.
   insert into ekms_documents.documents(storage_path,filename,kind,form_version,created_by)
    values(v_row.storage_path,v_row.filename,v_row.kind,v_row.form_version,v_actor) returning id into v_doc;
   insert into ekms_documents.student_documents(document_id,student_id) values(v_doc,v_row.student_id);
   update ekms_documents.intake_reservations set document_id=v_doc where request_id=v_request returning * into v_row;
  end if;
 elsif p_action='status' then
  if v_row.request_id is null then raise exception 'Request unavailable';end if;
 else raise exception 'Unknown intake action';end if;
 return jsonb_build_object('request_id',v_row.request_id,'storage_path',v_row.storage_path,'document_id',v_row.document_id,'status',case when v_row.document_id is null then 'reserved' else 'registered_pending_review' end,'permission_granted',false);
end $$;
revoke all on function ekms_documents.intake(text,jsonb) from public,anon,authenticated;
grant execute on function ekms_documents.intake(text,jsonb) to authenticated;
create function public.ekms_document_intake_rpc(p_action text,p_payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$select ekms_documents.intake(p_action,p_payload)$$;
revoke all on function public.ekms_document_intake_rpc(text,jsonb) from public,anon,authenticated;
grant execute on function public.ekms_document_intake_rpc(text,jsonb) to authenticated;
commit;
