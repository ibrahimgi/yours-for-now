-- Demo helper: close every open request and put the seed back to its starting state.
-- Anyone using the demo can call it (there is no sign-in in the class build).
create or replace function public.demo_reset()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.asks set status = 'closed' where status = 'waiting';
  update public.requests set status = 'cancelled' where status in ('asking','offer','no_match');
  update public.items set paused_until = null where paused_until is not null;
  update public.people set paused = false where paused;
  update public.people set building_id = home_building where home_building is not null and building_id <> home_building; -- needs 06
  -- Priya is busy for the next 3 days, so the "free the whole time" rule has something to filter.
  update public.owner_busy set starts_at = now(), ends_at = now() + interval '3 days'
  where owner_id = 'aaaaaaaa-0000-4000-8000-000000000006';
  if not found then
    insert into public.owner_busy (owner_id, starts_at, ends_at)
    values ('aaaaaaaa-0000-4000-8000-000000000006', now(), now() + interval '3 days');
  end if;
end $$;
grant execute on function public.demo_reset() to anon, authenticated;
