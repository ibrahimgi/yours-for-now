-- 10: remove items from your shelf, and quiet hours that really keep asks away. Both are per test space (09).

create table if not exists public.space_removed (
  space text not null,
  item_id uuid not null references public.items(id) on delete cascade,
  active boolean not null default true,         -- false = put back (undo)
  updated_at timestamptz not null default now(),
  primary key (space, item_id)
);
create table if not exists public.space_quiet (
  space text not null,
  person_id uuid not null references public.people(id) on delete cascade,
  is_on boolean not null default false,
  from_h int not null default 23 check (from_h between 0 and 23),
  to_h int not null default 8 check (to_h between 0 and 23),
  updated_at timestamptz not null default now(),
  primary key (space, person_id)
);
alter table public.space_removed enable row level security;
alter table public.space_quiet enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'space_removed' and policyname = 'read space removed') then
    create policy "read space removed" on public.space_removed for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'space_quiet' and policyname = 'read space quiet') then
    create policy "read space quiet" on public.space_quiet for select using (true);
  end if;
end $$;

-- On the shelf at all (seed or this space's own, and not removed here).
create or replace function public.item_visible(p_item uuid, p_space text) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_space is null or p_space = public.my_space())
     and not exists (select 1 from public.space_removed r where r.space = public.my_space() and r.item_id = p_item and r.active)
$$;

-- Visible and not paused: can be asked for.
create or replace function public.item_open(p_item uuid, p_space text, p_paused timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select public.item_visible(p_item, p_space)
     and (p_paused is null or p_paused < now())
     and not exists (select 1 from public.space_pauses sp where sp.space = public.my_space() and sp.item_id = p_item and sp.until > now())
$$;

-- Is this owner inside their quiet hours right now (campus time)?
create or replace function public.in_quiet(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.space_quiet q
    where q.space = public.my_space() and q.person_id = p_person and q.is_on
      and case when q.from_h = q.to_h then false
               when q.from_h < q.to_h then extract(hour from now() at time zone 'America/New_York') >= q.from_h
                                        and extract(hour from now() at time zone 'America/New_York') < q.to_h
               else extract(hour from now() at time zone 'America/New_York') >= q.from_h
                 or extract(hour from now() at time zone 'America/New_York') < q.to_h end)
$$;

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
    and not public.in_quiet(o.id)
    and public.item_open(i.id, i.space, i.paused_until)
    and w.minutes <= 15
    and (p_budget is null or public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends) <= p_budget)
    and not exists (select 1 from public.owner_busy x where x.owner_id = o.id and x.starts_at < p_ends and x.ends_at > p_starts)
  order by o.id, w.minutes, public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends)
$$;
revoke all on function public._candidates(uuid,text,timestamptz,timestamptz,int) from public, anon, authenticated;

-- An owner's shelf as this space sees it, with any pause.
create or replace function public.shelf(p_owner uuid)
returns table (id uuid, kind text, name text, price_type text, price_cents int, deposit_cents int, paused_until timestamptz, added boolean)
language sql stable security definer set search_path = public as $$
  select i.id, i.kind, i.name, i.price_type, i.price_cents, i.deposit_cents,
    nullif(greatest(coalesce(i.paused_until, '-infinity'),
      coalesce((select sp.until from public.space_pauses sp where sp.space = public.my_space() and sp.item_id = i.id), '-infinity')), '-infinity'::timestamptz),
    i.space is not null
  from public.items i
  where i.owner_id = p_owner and public.item_visible(i.id, i.space)
  order by i.space is not null desc, i.name
$$;

-- What people nearby can be asked for, with how many listings (for suggestions while typing).
create or replace function public.item_kinds()
returns table (kind text, listings int)
language sql stable security definer set search_path = public as $$
  select lower(i.kind), count(*)::int from public.items i where public.item_visible(i.id, i.space) group by lower(i.kind)
$$;

create or replace function public.remove_item(p_owner uuid, p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.items;
begin
  select * into i from public.items where id = p_item;
  if i.id is null or i.owner_id <> p_owner or not public.item_visible(i.id, i.space) then raise exception 'That item isn''t on your shelf'; end if;
  if exists (
    select 1 from public.requests r join public.asks a on a.id = r.accepted_ask_id
    where a.item_id = p_item and r.space = public.my_space() and r.status = 'accepted' and r.ends_at > now()
  ) then raise exception 'It''s out on a loan right now. You can remove it once it''s back.'; end if;
  insert into public.space_removed (space, item_id, active) values (public.my_space(), p_item, true)
  on conflict (space, item_id) do update set active = true, updated_at = now();
  update public.asks set status = 'closed' where item_id = p_item and space = public.my_space() and status = 'waiting';
end $$;

create or replace function public.restore_item(p_owner uuid, p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.items where id = p_item and owner_id = p_owner) then raise exception 'That item isn''t yours'; end if;
  update public.space_removed set active = false, updated_at = now() where space = public.my_space() and item_id = p_item;
end $$;

create or replace function public.set_quiet(p_person uuid, p_on boolean, p_from int, p_to int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.people where id = p_person) then raise exception 'Unknown person'; end if;
  if p_from not between 0 and 23 or p_to not between 0 and 23 then raise exception 'Pick hours from the list'; end if;
  insert into public.space_quiet (space, person_id, is_on, from_h, to_h) values (public.my_space(), p_person, p_on, p_from, p_to)
  on conflict (space, person_id) do update set is_on = excluded.is_on, from_h = excluded.from_h, to_h = excluded.to_h, updated_at = now();
end $$;

create or replace function public.get_quiet(p_person uuid)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(
    (select json_build_object('on', is_on, 'from', from_h, 'to', to_h, 'now', public.in_quiet(p_person)) from public.space_quiet where space = public.my_space() and person_id = p_person),
    json_build_object('on', false, 'from', 23, 'to', 8, 'now', false))
$$;

grant execute on function public.shelf(uuid) to anon, authenticated;
grant execute on function public.item_kinds() to anon, authenticated;
grant execute on function public.remove_item(uuid, uuid) to anon, authenticated;
grant execute on function public.restore_item(uuid, uuid) to anon, authenticated;
grant execute on function public.set_quiet(uuid, boolean, int, int) to anon, authenticated;
grant execute on function public.get_quiet(uuid) to anon, authenticated;
