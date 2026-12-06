-- Apply only to Miami Shores QuickBooks Production, after migration approval.
-- No QBO API calls, no accounting changes, no changes to existing records.
begin;
create schema ekms_deposit_private;
revoke all on schema ekms_deposit_private from public, anon, authenticated;
create table ekms_deposit_private.snapshots(
 id uuid primary key default gen_random_uuid(),
 effective_date date not null, digest text not null, ledger jsonb not null,
 imported_by uuid not null, imported_at timestamptz not null default now(),
 unique(effective_date,digest)
);
alter table ekms_deposit_private.snapshots enable row level security;
revoke all on ekms_deposit_private.snapshots from public,anon,authenticated;
create function ekms_deposit_private.run(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); d date; snapshot ekms_deposit_private.snapshots%rowtype; l jsonb; g jsonb; tx jsonb; n bigint:=0; total bigint:=0; pos integer:=0; neg integer:=0; zero_count integer:=0; pt bigint:=0; nt bigint:=0; dp integer:=0; dt bigint:=0; subtotal bigint; row_count integer:=0; h text;
begin
 if actor is null or coalesce(auth.jwt()->>'aal','')<>'aal2' or not exists(select 1 from public.quickbooks_administrators a where a.user_id=actor and a.enabled) then raise exception 'Administrator MFA required' using errcode='42501'; end if;
 if p_action='latest' then
 select * into snapshot from ekms_deposit_private.snapshots order by effective_date desc, imported_at desc limit 1;
 if not found then return null; end if;
 return jsonb_build_object('id',snapshot.id,'effective_date',snapshot.effective_date,'ledger',snapshot.ledger,'imported_at',snapshot.imported_at);
 elsif p_action='save' then
 if p_payload is null or octet_length(p_payload::text)>6000000 then raise exception 'Invalid payload size'; end if;
 d:=(p_payload->>'effective_date')::date; l:=p_payload->'ledger';
 if d is null or d>(now() at time zone 'America/New_York')::date or d<'2000-01-01' or jsonb_typeof(l->'groups') is distinct from 'array' or jsonb_array_length(l->'groups') not between 1 and 10000 then raise exception 'Invalid report'; end if;
 for g in select value from jsonb_array_elements(l->'groups') loop
 if jsonb_typeof(g->'name') is distinct from 'string' or length(g->>'name') not between 1 and 300 or jsonb_typeof(g->'lines') is distinct from 'array' or jsonb_array_length(g->'lines')<1 or coalesce(g->>'balance','') !~ '^-?[0-9]{1,12}$' then raise exception 'Invalid group'; end if;
 subtotal:=0;
 for tx in select value from jsonb_array_elements(g->'lines') loop
 if coalesce(tx->>'amount','') !~ '^-?[0-9]{1,12}$' or coalesce(tx->>'date','') !~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' then raise exception 'Invalid transaction'; end if;
 subtotal:=subtotal+(tx->>'amount')::bigint;row_count:=row_count+1;
 if row_count>100000 then raise exception 'Report too large'; end if;
 end loop;
 if subtotal<>(g->>'balance')::bigint then raise exception 'Group total mismatch'; end if;
 total:=total+subtotal;n:=n+1;
 if subtotal>0 then pos:=pos+1;pt:=pt+subtotal;if (g->>'name') ~ '\(deleted\)$' then dp:=dp+1;dt:=dt+subtotal; end if; elsif subtotal<0 then neg:=neg+1;nt:=nt+subtotal; else zero_count:=zero_count+1; end if;
 if (g->>'deleted')::boolean is distinct from ((g->>'name') ~ '\(deleted\)$') or (g->>'unassigned')::boolean is distinct from (g->>'name'='--') then raise exception 'Invalid group classification'; end if;
 end loop;
 if total is distinct from (l->>'total')::bigint or row_count is distinct from (l->>'count')::integer then raise exception 'Grand total mismatch'; end if;
 l:=l||jsonb_build_object('positive',pos,'negative',neg,'zero',zero_count,'positiveTotal',pt,'negativeTotal',nt,'deletedPositive',dp,'deletedTotal',dt);
 h:=encode(sha256(convert_to(l::text,'UTF8')),'hex');
 insert into ekms_deposit_private.snapshots(effective_date,digest,ledger,imported_by) values(d,h,l,actor) on conflict(effective_date,digest) do nothing;
 select * into strict snapshot from ekms_deposit_private.snapshots where effective_date=d and digest=h;
 return jsonb_build_object('id',snapshot.id,'effective_date',snapshot.effective_date,'imported_at',snapshot.imported_at);
 else raise exception 'Unknown action'; end if;
end $$;
revoke all on function ekms_deposit_private.run(text,jsonb) from public,anon,authenticated;
grant usage on schema ekms_deposit_private to authenticated;
grant execute on function ekms_deposit_private.run(text,jsonb) to authenticated;
create function public.ekms_deposit_snapshot(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$ select ekms_deposit_private.run(p_action,p_payload) $$;
revoke all on function public.ekms_deposit_snapshot(text,jsonb) from public,anon,authenticated;
grant execute on function public.ekms_deposit_snapshot(text,jsonb) to authenticated;
commit;
