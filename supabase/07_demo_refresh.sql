-- Keeps the demo data current whatever day it is tested (called daily by api/keepalive on Vercel):
-- moves Priya's busy window to start now, closes asks whose hour ran out long ago,
-- clears open requests older than two days, and lifts pauses that have ended.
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
  update public.items set paused_until = null where paused_until is not null and paused_until < now();
  return json_build_object('ok', true, 'closed_asks', n_ask, 'cleared_requests', n_req, 'at', now());
end $$;
grant execute on function public.demo_refresh() to anon, authenticated;
