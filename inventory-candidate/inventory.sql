-- Rev21.27 candidate. Additive, no existing student or accounting writes.
begin;
create schema ekms_inventory;
revoke all on schema ekms_inventory from public, anon, authenticated;
create table ekms_inventory.catalog (
 id uuid primary key default gen_random_uuid(), isbn text unique, title text not null check(length(title) between 1 and 300), author text, shelf text
);
create table ekms_inventory.slots (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('tablet','pencil','book')),
 number integer not null check(number between 1 and 9999), unique(kind,number)
);
create table ekms_inventory.assets (
 id uuid primary key default gen_random_uuid(), slot_id uuid not null references ekms_inventory.slots, generation integer not null default 1 check(generation>0),
 catalog_id uuid references ekms_inventory.catalog, serial text, state text not null default 'available' check(state in ('available','repair','lost','retired')),
 created_at timestamptz not null default now(), retired_at timestamptz, unique(slot_id,generation)
);
create unique index inventory_current_asset on ekms_inventory.assets(slot_id) where retired_at is null;
create table ekms_inventory.loans (
 id uuid primary key default gen_random_uuid(), asset_id uuid not null references ekms_inventory.assets,
 student_id uuid not null references public.students(id), issued_at timestamptz not null default now(), due_date date not null,
 issued_by uuid not null, issue_note text, closed_at timestamptz, closed_by uuid, close_reason text check(close_reason in ('returned','damaged','lost')), return_note text,
 check((closed_at is null and closed_by is null and close_reason is null) or (closed_at is not null and closed_by is not null and close_reason is not null))
);
create unique index inventory_one_open_loan on ekms_inventory.loans(asset_id) where closed_at is null;
create index inventory_student_loans on ekms_inventory.loans(student_id);
create table ekms_inventory.events (
 id uuid primary key default gen_random_uuid(), actor uuid not null, action text not null, asset_id uuid references ekms_inventory.assets, loan_id uuid references ekms_inventory.loans,
 occurred_at timestamptz not null default now(), detail jsonb not null default '{}'::jsonb
);
alter table ekms_inventory.catalog enable row level security;
alter table ekms_inventory.slots enable row level security;
alter table ekms_inventory.assets enable row level security;
alter table ekms_inventory.loans enable row level security;
alter table ekms_inventory.events enable row level security;
revoke all on all tables in schema ekms_inventory from public, anon, authenticated;
create function ekms_inventory.canonical_isbn(raw text) returns text
language plpgsql immutable set search_path='' as $$
declare n text:=regexp_replace(upper(coalesce(raw,'')),'[[:space:]-]','','g'); i integer; total integer:=0; b text;
begin
 if n ~ '^[0-9]{9}[0-9X]$' then
 for i in 1..10 loop total:=total+(case when substr(n,i,1)='X' then 10 else substr(n,i,1)::integer end)*(11-i); end loop;
 if total%11<>0 then return null; end if;
 b:='978'||substr(n,1,9); total:=0;
 for i in 1..12 loop total:=total+substr(b,i,1)::integer*(case when i%2=0 then 3 else 1 end); end loop;
 return b||((10-total%10)%10)::text;
 end if;
 if n !~ '^97[89][0-9]{10}$' then return null; end if;
 for i in 1..13 loop total:=total+substr(n,i,1)::integer*(case when i%2=0 then 3 else 1 end); end loop;
 if total%10<>0 then return null; end if; return n;
end $$;
revoke all on function ekms_inventory.canonical_isbn(text) from public,anon,authenticated;
create function ekms_inventory.run(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid(); role_name text; today date := (now() at time zone 'America/New_York')::date;
 a ekms_inventory.assets%rowtype; l ekms_inventory.loans%rowtype; sl ekms_inventory.slots%rowtype;
 student uuid; due date; aid uuid; cid uuid; kind text; n integer; qty integer; i integer; reason text; note text; isbn text; t text;
begin
 select role into role_name from public.staff_profiles where user_id=actor and active;
 if actor is null or role_name is null or role_name not in ('owner','instructor','main_assistant','front_desk') then raise exception 'Staff access required'; end if;
 if p_action='catalog_lookup' then
 if role_name not in ('owner','instructor','main_assistant') then raise exception 'Inventory manager required'; end if;
 isbn:=ekms_inventory.canonical_isbn(p_payload->>'isbn');
 if isbn is null then raise exception 'Invalid ISBN'; end if;
 return (select jsonb_build_object('isbn',c.isbn,'title',c.title,'author',c.author,'shelf',c.shelf) from ekms_inventory.catalog c where c.isbn=run.isbn);
 elsif p_action='list' then
 return jsonb_build_object('today',today,'can_manage',role_name in ('owner','instructor','main_assistant'),
 'students',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.last_name||', '||s.first_name) order by s.last_name,s.first_name),'[]') from public.students s where s.active and s.retired_duplicate_of is null),
 'items',(select coalesce(jsonb_agg(to_jsonb(v) order by v.kind,v.number),'[]') from (
 select a.id,sl.kind,sl.number,a.generation,a.state,c.title,c.author,c.isbn,c.shelf,l.id as loan_id,l.student_id,s.active as student_active,
 s.last_name||', '||s.first_name as student_name,l.issued_at,l.due_date,
 today-(l.issued_at at time zone 'America/New_York')::date as elapsed_days
 from ekms_inventory.assets a join ekms_inventory.slots sl on sl.id=a.slot_id left join ekms_inventory.catalog c on c.id=a.catalog_id
 left join ekms_inventory.loans l on l.asset_id=a.id and l.closed_at is null left join public.students s on s.id=l.student_id where a.retired_at is null) v));
 elsif p_action='history' then
 return (select coalesce(jsonb_agg(to_jsonb(v) order by v.issued_at desc),'[]') from (
 select l.id, sl.kind,sl.number,a.generation,c.title,s.last_name||', '||s.first_name as student_name,l.issued_at,l.due_date,l.closed_at,l.close_reason,l.issue_note,l.return_note
 from ekms_inventory.loans l join ekms_inventory.assets a on a.id=l.asset_id join ekms_inventory.slots sl on sl.id=a.slot_id
 join public.students s on s.id=l.student_id left join ekms_inventory.catalog c on c.id=a.catalog_id
 where (p_payload->>'student_id' is null or l.student_id=(p_payload->>'student_id')::uuid)
 and (p_payload->>'asset_id' is null or a.slot_id=(select slot_id from ekms_inventory.assets where id=(p_payload->>'asset_id')::uuid))
 order by l.issued_at desc limit 500) v);
 elsif p_action='add' then
 if role_name not in ('owner','instructor','main_assistant') then raise exception 'Inventory manager required'; end if;
 kind:=p_payload->>'kind'; qty:=coalesce((p_payload->>'quantity')::integer,1); n:=(p_payload->>'number')::integer;
 if kind is null or kind not in ('tablet','pencil','book') or qty not between 1 and 100 then raise exception 'Invalid inventory type or quantity'; end if;
 perform pg_advisory_xact_lock(hashtext('ekms_inventory_add'),hashtext(kind));
 if kind='book' then
 t:=nullif(trim(p_payload->>'title'),''); isbn:=ekms_inventory.canonical_isbn(p_payload->>'isbn');
 if nullif(trim(p_payload->>'isbn'),'') is not null and isbn is null then raise exception 'Invalid ISBN'; end if;
 if isbn is not null then select id into cid from ekms_inventory.catalog c where c.isbn=run.isbn; end if;
 if cid is null then
 if t is null then raise exception 'Book title required'; end if;
 insert into ekms_inventory.catalog(isbn,title,author,shelf) values(isbn,t,nullif(trim(p_payload->>'author'),''),nullif(trim(p_payload->>'shelf'),'')) returning id into cid;
 end if;
 end if;
 if n is null then select coalesce(max(s.number),0)+1 into n from ekms_inventory.slots s where s.kind=run.kind; end if;
 for i in 0..qty-1 loop
 insert into ekms_inventory.slots(kind,number) values(kind,n+i) returning * into sl;
 insert into ekms_inventory.assets(slot_id,catalog_id,serial) values(sl.id,cid,case when qty=1 then nullif(trim(p_payload->>'serial'),'') else null end) returning id into aid;
 insert into ekms_inventory.events(actor,action,asset_id) values(actor,'add',aid);
 end loop;
 elsif p_action='issue' then
 student:=(p_payload->>'student_id')::uuid; due:=coalesce((p_payload->>'due_date')::date,today+14);
 if due<today or not exists(select 1 from public.students where id=student and active and retired_duplicate_of is null) then raise exception 'Active student and valid due date required'; end if;
 if jsonb_typeof(p_payload->'asset_ids') is distinct from 'array' or jsonb_array_length(p_payload->'asset_ids') not between 1 and 30 then raise exception 'Select 1–30 items'; end if;
 for aid in select value::uuid from jsonb_array_elements_text(p_payload->'asset_ids') order by value loop
 select * into a from ekms_inventory.assets where id=aid for update;
 if not found or a.retired_at is not null or a.state<>'available' or exists(select 1 from ekms_inventory.loans where asset_id=aid and closed_at is null) then raise exception 'Item unavailable; refresh and retry'; end if;
 insert into ekms_inventory.loans(asset_id,student_id,due_date,issued_by,issue_note) values(aid,student,due,actor,left(p_payload->>'note',500)) returning * into l;
 insert into ekms_inventory.events(actor,action,asset_id,loan_id) values(actor,'issue',aid,l.id);
 end loop;
 elsif p_action in ('return','extend','state','replace') then
 aid:=(p_payload->>'asset_id')::uuid;
 select * into a from ekms_inventory.assets where id=aid for update;
 if not found or a.retired_at is not null then raise exception 'Current asset required'; end if;
 select * into l from ekms_inventory.loans where asset_id=aid and closed_at is null for update;
 note:=left(p_payload->>'note',500);
 if p_action='extend' then
 due:=(p_payload->>'due_date')::date;
 if l.id is null or l.id is distinct from (p_payload->>'loan_id')::uuid or due is null or due<=l.due_date or due<today then raise exception 'Current loan and later date required'; end if;
 update ekms_inventory.loans set due_date=due where id=l.id;
 insert into ekms_inventory.events(actor,action,asset_id,loan_id,detail) values(actor,'extend',aid,l.id,jsonb_build_object('old_due',l.due_date,'new_due',due,'note',note));
 elsif p_action='return' then
 reason:=p_payload->>'reason';
 if l.id is null or l.id is distinct from (p_payload->>'loan_id')::uuid or reason is null or reason not in ('returned','damaged','lost') then raise exception 'Current loan and return condition required'; end if;
 if reason<>'returned' and nullif(trim(note),'') is null then raise exception 'Exception note required'; end if;
 update ekms_inventory.loans set closed_at=now(),closed_by=actor,close_reason=reason,return_note=note where id=l.id;
 update ekms_inventory.assets set state=case reason when 'damaged' then 'repair' when 'lost' then 'lost' else 'available' end where id=aid;
 insert into ekms_inventory.events(actor,action,asset_id,loan_id,detail) values(actor,reason,aid,l.id,jsonb_build_object('note',note));
 else
 if role_name not in ('owner','instructor','main_assistant') or l.id is not null then raise exception 'Manager and no open loan required'; end if;
 if nullif(trim(note),'') is null then raise exception 'Reason required'; end if;
 if p_action='state' then
 reason:=p_payload->>'state';
 if reason is null or reason not in ('available','repair','lost','retired') then raise exception 'Invalid state'; end if;
 update ekms_inventory.assets set state=reason where id=aid;
 insert into ekms_inventory.events(actor,action,asset_id,detail) values(actor,'state',aid,jsonb_build_object('prior',a.state,'new',reason,'note',note));
 else
 if a.state not in ('lost','repair','retired') then raise exception 'Record loss, repair or retirement first'; end if;
 update ekms_inventory.assets set retired_at=now() where id=aid;
 insert into ekms_inventory.assets(slot_id,generation,catalog_id,serial) values(a.slot_id,a.generation+1,a.catalog_id,nullif(trim(p_payload->>'serial'),'')) returning id into cid;
 insert into ekms_inventory.events(actor,action,asset_id,detail) values(actor,'replace',cid,jsonb_build_object('prior_asset',aid,'note',note));
 end if;
 end if;
 else raise exception 'Unknown inventory action'; end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function ekms_inventory.run(text,jsonb) from public,anon,authenticated;
grant usage on schema ekms_inventory to authenticated;
grant execute on function ekms_inventory.run(text,jsonb) to authenticated;
create function public.ekms_inventory_rpc(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select ekms_inventory.run(p_action,p_payload) $$;
revoke all on function public.ekms_inventory_rpc(text,jsonb) from public,anon,authenticated;
grant execute on function public.ekms_inventory_rpc(text,jsonb) to authenticated;
commit;
