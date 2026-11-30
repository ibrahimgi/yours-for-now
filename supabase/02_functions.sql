-- Matching rules from the Checkpoint 3 test, now run by the database:
-- keep owners who have the item, are free the whole time, are within a 15-minute walk and fit the budget;
-- sort by walking time, then price; ask the closest 3; ask the next 3 after an hour (or when all 3 said no).

create or replace function public.out_of_scope(p_kind text) returns boolean
language sql immutable set search_path = public as $$
  select lower(coalesce(p_kind,'')) ~ '(costume|dress|shirt|jacket|shoes|clothes|clothing|makeup|make-up|face paint|lipstick|food|snack|drink|alcohol|toothbrush|razor)'
$$;

create or replace function public.rental_cents(p_type text, p_price int, p_starts timestamptz, p_ends timestamptz)
returns int language sql immutable set search_path = public as $$
  select case p_type
    when 'per_night' then p_price * greatest(1, ceil(extract(epoch from (p_ends - p_starts)) / 86400.0)::int)
    when 'flat' then p_price
    else 0 end
$$;

create or replace function public._candidates(p_borrower uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_budget int)
returns table (owner_id uuid, item_id uuid, walk_min int, total_cents int)
language sql stable security definer set search_path = public as $$
  select distinct on (o.id) o.id, i.id, w.minutes, public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends)
  from public.people b
  join public.items i on lower(i.kind) = lower(trim(p_kind))
  join public.people o on o.id = i.owner_id
  join public.walk_minutes w on w.from_building = b.building_id and w.to_building = o.building_id
  where b.id = p_borrower
    and o.id <> b.id
    and not o.paused
    and (i.paused_until is null or i.paused_until < now())
    and w.minutes <= 15
    and (p_budget is null or public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends) <= p_budget)
    and not exists (select 1 from public.owner_busy x where x.owner_id = o.id and x.starts_at < p_ends and x.ends_at > p_starts)
  order by o.id, w.minutes, public.rental_cents(i.price_type, i.price_cents, p_starts, p_ends)
$$;
revoke all on function public._candidates(uuid,text,timestamptz,timestamptz,int) from public, anon, authenticated;

-- What the New request screen shows before sending: how many owners, and the longest walk among them.
create or replace function public.count_matches(p_borrower uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_budget int)
returns json language plpgsql stable security definer set search_path = public as $$
declare n int; far int;
begin
  if p_ends <= p_starts then
    return json_build_object('owners', 0, 'max_walk', null, 'reason', 'bad_dates');
  end if;
  if public.out_of_scope(p_kind) then
    return json_build_object('owners', 0, 'max_walk', null, 'reason', 'out_of_scope');
  end if;
  select count(*), max(c.walk_min) into n, far from public._candidates(p_borrower, p_kind, p_starts, p_ends, p_budget) c;
  return json_build_object('owners', n, 'max_walk', far, 'reason', case when n = 0 then 'none_free' else null end);
end $$;

-- Popular near you: items that at least 2 owners within a 15-minute walk can lend.
create or replace function public.popular_near(p_borrower uuid)
returns table (kind text, owners int)
language sql stable security definer set search_path = public as $$
  select lower(i.kind), count(distinct o.id)::int
  from public.people b
  join public.walk_minutes w on w.from_building = b.building_id and w.minutes <= 15
  join public.people o on o.building_id = w.to_building and o.id <> b.id and not o.paused
  join public.items i on i.owner_id = o.id and (i.paused_until is null or i.paused_until < now())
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
    insert into public.asks (request_id, owner_id, item_id, owner_number, walk_min, total_cents, round)
    values (p_request, c.owner_id, c.item_id, start_no + n, c.walk_min, c.total_cents, p_round);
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
  insert into public.requests (borrower_id, kind, starts_at, ends_at, budget_cents, note)
  values (p_borrower, lower(trim(p_kind)), p_starts, p_ends, p_budget, nullif(trim(p_note),''))
  returning id into rid;
  n := public._ask_next(rid, 1);
  if n = 0 then
    raise exception 'No one nearby has this free then';
  end if;
  return rid;
end $$;

create or replace function public.ask_more(p_request uuid, p_borrower uuid)
returns int language plpgsql security definer set search_path = public as $$
declare r public.requests; n int; pending int;
begin
  select * into r from public.requests where id = p_request for update;
  if r.id is null or r.borrower_id <> p_borrower then raise exception 'Not your request'; end if;
  if r.status <> 'asking' then return 0; end if;
  select count(*) into pending from public.asks where request_id = p_request and round = r.round and status = 'waiting' and expires_at > now();
  if pending > 0 and now() < r.round_started_at + interval '1 hour' then return 0; end if;
  n := public._ask_next(p_request, r.round + 1);
  if n > 0 then
    update public.requests set round = r.round + 1, round_started_at = now() where id = p_request;
  elsif pending = 0 then
    update public.requests set status = 'no_match' where id = p_request
      and not exists (select 1 from public.asks where request_id = p_request and status = 'yes');
  end if;
  return n;
end $$;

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
    update public.items set paused_until = now() + interval '7 days' where id = a.item_id;
  else
    raise exception 'Unknown answer';
  end if;
  return p_answer;
end $$;

create or replace function public.accept_offer(p_ask uuid, p_borrower uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare a public.asks; r public.requests;
begin
  select * into a from public.asks where id = p_ask;
  select * into r from public.requests where id = a.request_id for update;
  if r.id is null or r.borrower_id <> p_borrower then raise exception 'Not your request'; end if;
  if a.status <> 'yes' then raise exception 'This offer is no longer open'; end if;
  if r.status = 'accepted' then raise exception 'You already accepted an offer'; end if;
  if r.status = 'cancelled' then raise exception 'This request was cancelled'; end if;
  update public.requests set status = 'accepted', accepted_ask_id = p_ask where id = r.id;
  update public.asks set status = 'closed' where request_id = r.id and status = 'waiting';
  return r.id;
end $$;

create or replace function public.cancel_request(p_request uuid, p_borrower uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.requests set status = 'cancelled' where id = p_request and borrower_id = p_borrower and status in ('asking','offer','no_match');
  if not found then raise exception 'This request can''t be cancelled'; end if;
  update public.asks set status = 'closed' where request_id = p_request and status = 'waiting';
end $$;

grant execute on function public.count_matches(uuid,text,timestamptz,timestamptz,int) to anon, authenticated;
grant execute on function public.popular_near(uuid) to anon, authenticated;
grant execute on function public.send_request(uuid,text,timestamptz,timestamptz,int,text) to anon, authenticated;
grant execute on function public.ask_more(uuid,uuid) to anon, authenticated;
grant execute on function public.answer_ask(uuid,uuid,text,timestamptz[]) to anon, authenticated;
grant execute on function public.accept_offer(uuid,uuid) to anon, authenticated;
grant execute on function public.cancel_request(uuid,uuid) to anon, authenticated;
