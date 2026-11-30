-- You tab: change the building you live in. Walking times (and so who gets asked) come from it.
-- home_building remembers the seed value so the demo reset can move everyone back.
alter table public.people add column if not exists home_building text;
update public.people set home_building = building_id where home_building is null;

create or replace function public.set_building(p_person uuid, p_building text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.buildings where id = p_building) then raise exception 'Pick one of the listed buildings'; end if;
  update public.people set building_id = p_building where id = p_person;
  if not found then raise exception 'Unknown person'; end if;
end $$;
grant execute on function public.set_building(uuid, text) to anon, authenticated;

-- demo_reset (04) now also runs:
--   update public.people set building_id = home_building where home_building is not null and building_id <> home_building;
