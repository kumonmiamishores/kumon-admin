-- Isolated candidate; not deployed. No writes to existing operational tables.
begin;
create schema ekms_documents;
revoke all on schema ekms_documents from public,anon,authenticated;
create table ekms_documents.documents(
 id uuid primary key default gen_random_uuid(), storage_path text not null unique,
 filename text not null check(length(filename) between 1 and 255),
 kind text not null check(kind in ('enrollment','amendment','pickup','information','emergency','departure','corporate_media','center_media','revocation','other')),
 form_version text not null, signed_on date, signer text, created_by uuid not null, created_at timestamptz not null default now()
);
create table ekms_documents.student_documents(
 document_id uuid not null references ekms_documents.documents(id), student_id uuid not null references public.students(id), primary key(document_id,student_id)
);
create table ekms_documents.authorization_events(
 id bigint generated always as identity primary key, student_id uuid not null references public.students(id),
 contact_id uuid references public.student_contacts(id),
 permission text not null check(permission in ('pickup','academic_information','financial_information','emergency','departure','corporate_media','center_photo','center_video','center_achievement','center_testimonial','center_first_name','center_full_name')),
 state text not null check(state in ('pending','granted','declined','suspended','revoked')),
 document_id uuid references ekms_documents.documents(id), effective_on date not null,
 expires_on date, actor uuid not null, reason text not null, created_at timestamptz not null default now(),
 check((permission in ('pickup','academic_information','financial_information','emergency'))=(contact_id is not null)),
 check(state not in ('granted','declined','revoked') or document_id is not null),
 check(expires_on is null or expires_on>=effective_on)
);
create index authorization_history on ekms_documents.authorization_events(student_id,contact_id,permission,effective_on desc,id desc);
alter table ekms_documents.documents enable row level security;
alter table ekms_documents.student_documents enable row level security;
alter table ekms_documents.authorization_events enable row level security;
revoke all on all tables in schema ekms_documents from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ekms-student-documents','ekms-student-documents',false,20000000,array['application/pdf']);
create policy student_documents_read on storage.objects for select to authenticated
 using(bucket_id='ekms-student-documents' and public.has_staff_role(array['owner','instructor']));
create policy student_documents_upload on storage.objects for insert to authenticated
 with check(bucket_id='ekms-student-documents' and name ~ '^[0-9a-f-]{36}\.pdf$' and public.has_staff_role(array['owner','instructor']));
create function ekms_documents.run(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_student uuid; v_doc uuid; v_contact uuid; v_permission text; v_state text; v_kind text; v_path text; v_effective date; v_expires date; v_reason text;
begin
 if v_actor is null or not public.has_staff_role(array['owner','instructor']) then raise exception 'Instructor access required' using errcode='42501'; end if;
 if p_payload is null or octet_length(p_payload::text)>20000 then raise exception 'Invalid payload'; end if;
 v_student:=(p_payload->>'student_id')::uuid;
 if not exists(select 1 from public.students s where s.id=v_student and s.retired_duplicate_of is null) then raise exception 'Student unavailable'; end if;
 if p_action='list' then
 return jsonb_build_object(
 'documents',coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from ekms_documents.documents d join ekms_documents.student_documents sd on sd.document_id=d.id where sd.student_id=v_student),'[]'),
 'enrollment',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'filename',e.filename,'storage_path',e.digest||'.pdf','created_at',e.imported_at) order by e.imported_at desc) from ekms_enrollment_review.documents e where e.student_id=v_student),'[]'),
 'history',coalesce((select jsonb_agg(to_jsonb(a) order by a.effective_on desc,a.id desc) from ekms_documents.authorization_events a where a.student_id=v_student),'[]'),
 'contacts',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.full_name,'relationship',c.relationship,'active',c.active) order by c.full_name) from public.student_contacts c where c.student_id=v_student),'[]'));
 elsif p_action='register' then
 v_path:=p_payload->>'storage_path'; v_kind:=p_payload->>'kind';
 if not exists(select 1 from storage.objects o where o.bucket_id='ekms-student-documents' and o.name=v_path) then raise exception 'PDF unavailable'; end if;
 if v_path is null or v_path !~ '^[0-9a-f-]{36}\.pdf$' then raise exception 'Invalid path'; end if;
 insert into ekms_documents.documents(storage_path,filename,kind,form_version,signed_on,signer,created_by)
 values(v_path,p_payload->>'filename',v_kind,coalesce(nullif(p_payload->>'form_version',''),'Unspecified'),nullif(p_payload->>'signed_on','')::date,nullif(p_payload->>'signer',''),v_actor) returning id into v_doc;
 insert into ekms_documents.student_documents values(v_doc,v_student);
 return jsonb_build_object('id',v_doc);
 elsif p_action='event' then
 v_doc:=nullif(p_payload->>'document_id','')::uuid; v_contact:=nullif(p_payload->>'contact_id','')::uuid;
 v_permission:=p_payload->>'permission'; v_state:=p_payload->>'state'; v_effective:=coalesce(nullif(p_payload->>'effective_on','')::date,(now() at time zone 'America/New_York')::date);
 v_expires:=nullif(p_payload->>'expires_on','')::date; v_reason:=btrim(p_payload->>'reason');
 if v_reason is null or length(v_reason) not between 3 and 2000 then raise exception 'Review reason required';end if;
 if v_contact is not null and not exists(select 1 from public.student_contacts c where c.id=v_contact and c.student_id=v_student and (c.active or v_state in ('revoked','suspended'))) then raise exception 'Contact not eligible for this student';end if;
 if v_doc is not null and not exists(select 1 from ekms_documents.student_documents sd join ekms_documents.documents d on d.id=sd.document_id where sd.student_id=v_student and sd.document_id=v_doc and d.signed_on is not null and nullif(btrim(d.signer),'') is not null and (d.kind='enrollment' or d.kind='amendment' or (d.kind='revocation' and v_state='revoked') or (d.kind='pickup' and v_permission='pickup') or (d.kind='information' and v_permission in ('academic_information','financial_information')) or (d.kind='emergency' and v_permission='emergency') or (d.kind='departure' and v_permission='departure') or (d.kind='corporate_media' and v_permission='corporate_media') or (d.kind='center_media' and v_permission like 'center_%'))) then raise exception 'Signed compatible document required';end if;
 if v_state in ('revoked','suspended') then v_effective:=(now() at time zone 'America/New_York')::date; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_student::text||':'||coalesce(v_contact::text,'')||':'||v_permission,0));
 insert into ekms_documents.authorization_events(student_id,contact_id,permission,state,document_id,effective_on,expires_on,actor,reason)
 values(v_student,v_contact,v_permission,v_state,v_doc,v_effective,v_expires,v_actor,v_reason);
 return jsonb_build_object('ok',true,'operational_change',false);
 else raise exception 'Unknown action'; end if;
end $$;
revoke all on function ekms_documents.run(text,jsonb) from public,anon,authenticated;
grant usage on schema ekms_documents to authenticated;
grant execute on function ekms_documents.run(text,jsonb) to authenticated;
create function public.ekms_documents_rpc(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select ekms_documents.run(p_action,p_payload)$$;
revoke all on function public.ekms_documents_rpc(text,jsonb) from public,anon,authenticated;
grant execute on function public.ekms_documents_rpc(text,jsonb) to authenticated;
commit;
