-- Additive candidate only. Do not apply to production until device enrollment and local engine accepted.
begin;
create table ekms_document_vault.intake_devices (
 id uuid primary key default gen_random_uuid(),
 public_key jsonb not null check(public_key->>'kty'='EC' and public_key->>'crv'='P-256' and public_key?'x' and public_key?'y' and not (public_key?'d')),
 allowed_kinds text[] not null check(cardinality(allowed_kinds)>0 and allowed_kinds <@ array['policies_procedures','enrollment','direct_debit']),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create table ekms_document_vault.intake_nonces (
 nonce uuid primary key default gen_random_uuid(),
 device_id uuid not null references ekms_document_vault.intake_devices(id),
 actor_id uuid not null,
 request_id uuid not null,
 kind text not null check(kind in ('policies_procedures','enrollment','direct_debit')),
 expires_at timestamptz not null default (now()+interval '5 minutes'),
 used_at timestamptz,
 sha256 text check(sha256 ~ '^[a-f0-9]{64}$')
);
alter table ekms_document_vault.intake_devices enable row level security;
alter table ekms_document_vault.intake_nonces enable row level security;
revoke all on ekms_document_vault.intake_devices,ekms_document_vault.intake_nonces from public,anon,authenticated;
create function public.ekms_vault_consume_scan_nonce(p_device uuid,p_actor uuid,p_request uuid,p_nonce uuid,p_kind text,p_sha256 text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$' then return false;end if;
 update ekms_document_vault.intake_nonces t set used_at=clock_timestamp(),sha256=p_sha256
 where t.nonce=p_nonce and t.device_id=p_device and t.actor_id=p_actor and t.request_id=p_request and t.kind=p_kind
 and t.used_at is null and t.expires_at>clock_timestamp()
 and exists(select 1 from ekms_document_vault.intake_devices d where d.id=t.device_id and d.active and t.kind=any(d.allowed_kinds))
 and exists(select 1 from public.staff_profiles s where s.user_id=t.actor_id and s.active and (s.role='owner' or (s.role='instructor' and t.kind<>'direct_debit')));
 get diagnostics n=row_count; return n=1;
end $$;
revoke all on function public.ekms_vault_consume_scan_nonce(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.ekms_vault_consume_scan_nonce(uuid,uuid,uuid,uuid,text,text) to service_role;
-- Challenge issuance and public-key lookup are restricted to the authenticated server adapter.
create function public.ekms_vault_issue_scan_nonce(p_device uuid,p_actor uuid,p_request uuid,p_kind text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 insert into ekms_document_vault.intake_nonces(device_id,actor_id,request_id,kind)
 select d.id,p_actor,p_request,p_kind from ekms_document_vault.intake_devices d
 where d.id=p_device and d.active and p_kind=any(d.allowed_kinds)
 and exists(select 1 from public.staff_profiles s where s.user_id=p_actor and s.active and (s.role='owner' or (s.role='instructor' and p_kind<>'direct_debit')))
 returning nonce into result;
 return result;
end $$;
create function public.ekms_vault_scan_device(p_device uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active',d.active,'kinds',d.allowed_kinds,'public_key',d.public_key)
 from ekms_document_vault.intake_devices d where d.id=p_device
$$;
revoke all on function public.ekms_vault_issue_scan_nonce(uuid,uuid,uuid,text),public.ekms_vault_scan_device(uuid) from public,anon,authenticated;
grant execute on function public.ekms_vault_issue_scan_nonce(uuid,uuid,uuid,text),public.ekms_vault_scan_device(uuid) to service_role;
commit;
