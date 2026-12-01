-- 09: private test spaces, so people testing the demo at the same time never see or change each other's data.
--
-- Every browser gets its own space id (src/lib/supabase.js) and sends it with each request as the
-- x-yfn-space header. The seed (people, items, busy times) stays shared and read-only. Everything a tester
-- creates or changes is stored against their space: requests and asks, "not this week" pauses, building
-- changes and items they add. A share link (?space=...) puts a second phone in the same space.
-- A new visitor always starts clean, so nobody has to press reset between testers.

-- ---------- which space is calling ----------
create or replace function public.my_space() returns text
language sql stable set search_path = public as $$
  select coalesce(
    substring(coalesce(current_setting('request.headers', true)::json ->> 'x-yfn-space', '') from '^[a-z0-9-]{6,40}$'),
    'shared')
$$;
grant execute on function public.my_space() to anon, authenticated;

-- ---------- columns and tables ----------
alter table public.requests add column if not exists space text not null default 'shared';
alter table public.asks add column if not exists space text not null default 'shared';
alter table public.items add column if not exists space text;            -- null = seed item, visible to every space
create index if not exists requests_space_idx on public.requests (space, borrower_id);
create index if not exists asks_space_idx on public.asks (space, owner_id);
create index if not exists items_space_idx on public.items (space);

create table if not exists public.space_pauses (
  space text not null,
  item_id uuid not null references public.items(id) on delete cascade,
  until timestamptz not null,
  primary key (space, item_id)
);
create table if not exists public.space_buildings (
  space text not null,
  person_id uuid not null references public.people(id) on delete cascade,
  building_id text not null references public.buildings(id),
  updated_at timestamptz not null default now(),
  primary key (space, person_id)
);
alter table public.space_pauses enable row level security;
alter table public.space_buildings enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'space_pauses' and policyname = 'read space pauses') then
    create policy "read space pauses" on public.space_pauses for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'space_buildings' and policyname = 'read space buildings') then
    create policy "read space buildings" on public.space_buildings for select using (true);
  end if;
end $$;

-- Undo changes earlier versions made to the shared seed (building moves, pauses), once.
update public.people set building_id = home_building where home_building is not null and building_id <> home_building;
update public.items set paused_until = null where paused_until is not null and space is null;

-- ---------- helpers ----------
-- The building a person lives in, as seen from the calling space.
create or replace function public.bld(p_person uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select building_id from public.space_buildings where space = public.my_space() and person_id = p_person),
    (select building_id from public.people where id = p_person))
$$;

-- Seed items and the caller's own items, minus anything the caller paused this week.
create or replace function public.item_open(p_item uuid, p_space text, p_paused timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_space is null or p_space = public.my_space())
     and (p_paused is null or p_paused < now())
     and not exists (select 1 from public.space_pauses sp where sp.space = public.my_space() and sp.item_id = p_item and sp.until > now())
$$;

-- ---------- matching rules (same as 02, scoped to the space) ----------
create or replace function public._candidates(p_borrower uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_budget int)
returns table (owner_id uuid, item_id uuid, walk_min int, total_cents int)
language sql stable security definer set search_path = public as $$
  select distinct on (o.id) o.id, i.id, w.minutes, public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends)
  from public.people b
  join public.items i on lower(i.kind) = lower(trim(p_kind))
  join public.people o on o.id = i.owner_id
  join public.walk_minutes w on w.from_building = public.bld(b.id) and w.to_building = public.bld(o.id)
  where b.id = p_borrower
    and o.id <> b.id
    and not o.paused
    and public.item_open(i.id, i.space, i.paused_until)
    and w.minutes <= 15
    and (p_budget is null or public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends) <= p_budget)
    and not exists (select 1 from public.owner_busy x where x.owner_id = o.id and x.starts_at < p_ends and x.ends_at > p_starts)
  order by o.id, w.minutes, public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends)
$$;
revoke all on function public._candidates(uuid,text,timestamptz,timestamptz,int) from public, anon, authenticated;

create or replace function public.popular_near(p_borrower uuid)
returns table (kind text, owners int)
language sql stable security definer set search_path = public as $$
  select lower(i.kind), count(distinct o.id)::int
  from public.people b
  join public.people o on o.id <> b.id and not o.paused
  join public.walk_minutes w on w.from_building = public.bld(b.id) and w.to_building = public.bld(o.id) and w.minutes <= 15
  join public.items i on i.owner_id = o.id and public.item_open(i.id, i.space, i.paused_until)
  where b.id = p_borrower
  group by lower(i.kind)
  having count(distinct o.id) >= 2
  order by 2 desc, 1
$$;

create or replace function public._ask_next(p_request uuid, p_round int)
returns int language plpgsql security definer set search_path = public as $$
declare r public.requests; n int := 0; c record; start_no int;
begin
  select * into r from public.requests where id = p_request;
  select coalesce(max(owner_number), 0) into start_no from public.asks where request_id = p_request;
  for c in
    select * from public._candidates(r.borrower_id, r.kind, r.starts_at, r.ends_at, r.budget_cents) x
    where x.owner_id not in (select owner_id from public.asks where request_id = p_request)
    order by x.walk_min, x.total_cents
    limit 3
  loop
    n := n + 1;
    insert into public.asks (request_id, owner_id, item_id, owner_number, walk_min, total_cents, round, space)
    values (p_request, c.owner_id, c.item_id, start_no + n, c.walk_min, c.total_cents, p_round, r.space);
  end loop;
  return n;
end $$;
revoke all on function public._ask_next(uuid,int) from public, anon, authenticated;

create or replace function public.send_request(p_borrower uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_budget int, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid; n int;
begin
  if not exists (select 1 from public.people where id = p_borrower) then raise exception 'Unknown person'; end if;
  if trim(coalesce(p_kind,'')) = '' then raise exception 'Say what you need'; end if;
  if public.out_of_scope(p_kind) then raise exception 'We don''t lend this kind of item'; end if;
  if p_ends <= p_starts then raise exception 'Pick an end time after the start'; end if;
  if p_ends - p_starts > interval '7 days' then raise exception 'Loans can be up to 7 days'; end if;
  if char_length(coalesce(p_note,'')) > 140 then raise exception 'Notes can be up to 140 characters'; end if;
  insert into public.requests (borrower_id, kind, starts_at, ends_at, budget_cents, note, space)
  values (p_borrower, lower(trim(p_kind)), p_starts, p_ends, p_budget, nullif(trim(p_note),''), public.my_space())
  returning id into rid;
  n := public._ask_next(rid, 1);
  if n = 0 then
    raise exception 'No one nearby has this free then';
  end if;
  return rid;
end $$;

-- "Not this week" pauses the item for this space only.
create or replace function public.answer_ask(p_ask uuid, p_owner uuid, p_answer text, p_times timestamptz[])
returns text language plpgsql security definer set search_path = public as $$
declare a public.asks; r public.requests;
begin
  select * into a from public.asks where id = p_ask for update;
  if a.id is null or a.owner_id <> p_owner then raise exception 'Not your request to answer'; end if;
  select * into r from public.requests where id = a.request_id for update;
  if a.status <> 'waiting' then raise exception 'You already answered this request'; end if;
  if r.status in ('cancelled','accepted') or a.expires_at <= now() then raise exception 'This request has closed'; end if;
  if p_answer = 'yes' then
    if p_times is null or array_length(p_times,1) is null then raise exception 'Pick at least one pickup time'; end if;
    update public.asks set status = 'yes', pickup_times = p_times, answered_at = now() where id = p_ask;
    update public.requests set status = 'offer' where id = r.id and status = 'asking';
  elsif p_answer = 'no' then
    update public.asks set status = 'no', answered_at = now() where id = p_ask;
  elsif p_answer = 'not_this_week' then
    update public.asks set status = 'not_this_week', answered_at = now() where id = p_ask;
    insert into public.space_pauses (space, item_id, until) values (a.space, a.item_id, now() + interval '7 days')
    on conflict (space, item_id) do update set until = excluded.until;
  else
    raise exception 'Unknown answer';
  end if;
  return p_answer;
end $$;

create or replace function public.set_building(p_person uuid, p_building text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.buildings where id = p_building) then raise exception 'Pick one of the listed buildings'; end if;
  if not exists (select 1 from public.people where id = p_person) then raise exception 'Unknown person'; end if;
  insert into public.space_buildings (space, person_id, building_id) values (public.my_space(), p_person, p_building)
  on conflict (space, person_id) do update set building_id = excluded.building_id, updated_at = now();
end $$;

create or replace function public.add_item(p_owner uuid, p_kind text, p_name text, p_category text, p_price_type text, p_price_cents integer, p_deposit_cents integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; k text := lower(trim(coalesce(p_kind,'')));
begin
  if k = '' then raise exception 'Say what the item is'; end if;
  if length(coalesce(p_name,'')) > 60 then raise exception 'Keep the name under 60 characters'; end if;
  if public.out_of_scope(k) then raise exception 'We don''t lend this kind of item'; end if;
  if not exists (select 1 from public.people where id = p_owner) then raise exception 'Unknown person'; end if;
  if p_price_type not in ('per_night','flat','pwyw','free') then raise exception 'Pick how you charge'; end if;
  if (select count(*) from public.items where space = public.my_space()) >= 30 then raise exception 'That''s a full shelf for one test. Start over to add more.'; end if;
  insert into public.items (owner_id, kind, name, category, price_type, price_cents, deposit_cents, space)
  values (p_owner, k, coalesce(nullif(trim(p_name),''), initcap(k)), coalesce(nullif(p_category,''),'Other'), p_price_type,
          case when p_price_type in ('per_night','flat') then greatest(0, p_price_cents) else 0 end, p_deposit_cents, public.my_space())
  returning id into v_id;
  return v_id;
end $$;

-- "Start over" in the app gives the browser a fresh space id, so nothing needs deleting.
-- demo_reset is kept for older builds and only touches the calling space.
create or replace function public.demo_reset()
returns void language plpgsql security definer set search_path = public as $$
declare s text := public.my_space();
begin
  update public.requests set status = 'cancelled' where space = s and status in ('asking','offer','no_match');
  update public.asks set status = 'closed' where space = s and status = 'waiting';
  update public.space_pauses set until = now() where space = s and until > now();
  update public.space_buildings sb set building_id = p.building_id, updated_at = now()
    from public.people p where sb.space = s and p.id = sb.person_id and sb.building_id <> p.building_id;
  update public.items set space = s || '-retired' where space = s;
  update public.owner_busy set starts_at = now(), ends_at = now() + interval '3 days'
  where owner_id = 'aaaaaaaa-0000-4000-8000-000000000006';
end $$;

-- Daily (api/keepalive) and on every app load: keep the seed current and close stale tests.
-- Old spaces need no cleanup to stay out of the way: nothing outside a space can see them.
create or replace function public.demo_refresh()
returns json language plpgsql security definer set search_path = public as $$
declare n_req int; n_ask int;
begin
  update public.owner_busy set starts_at = now(), ends_at = now() + interval '3 days'
  where owner_id = 'aaaaaaaa-0000-4000-8000-000000000006';
  if not found then
    insert into public.owner_busy (owner_id, starts_at, ends_at)
    values ('aaaaaaaa-0000-4000-8000-000000000006', now(), now() + interval '3 days');
  end if;
  update public.asks set status = 'closed' where status = 'waiting' and expires_at < now() - interval '1 day';
  get diagnostics n_ask = row_count;
  update public.requests set status = 'cancelled'
  where status in ('asking','offer','no_match') and created_at < now() - interval '2 days';
  get diagnostics n_req = row_count;
  return json_build_object('ok', true, 'closed_asks', n_ask, 'cleared_requests', n_req, 'at', now());
end $$;

grant execute on function public.popular_near(uuid) to anon, authenticated;
grant execute on function public.send_request(uuid,text,timestamptz,timestamptz,int,text) to anon, authenticated;
grant execute on function public.answer_ask(uuid,uuid,text,timestamptz[]) to anon, authenticated;
grant execute on function public.set_building(uuid, text) to anon, authenticated;
grant execute on function public.add_item(uuid,text,text,text,text,int,int) to anon, authenticated;
grant execute on function public.demo_reset() to anon, authenticated;
grant execute on function public.demo_refresh() to anon, authenticated;
