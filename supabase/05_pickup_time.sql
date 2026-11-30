-- The borrower picks one of the owner's pickup times when accepting.
alter table public.requests add column if not exists pickup_at timestamptz;

create or replace function public.accept_offer_at(p_ask uuid, p_borrower uuid, p_pickup timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare a public.asks; r public.requests;
begin
  select * into a from public.asks where id = p_ask;
  select * into r from public.requests where id = a.request_id for update;
  if r.id is null or r.borrower_id <> p_borrower then raise exception 'Not your request'; end if;
  if a.status <> 'yes' then raise exception 'This offer is no longer open'; end if;
  if r.status = 'accepted' then raise exception 'You already accepted an offer'; end if;
  if r.status = 'cancelled' then raise exception 'This request was cancelled'; end if;
  if p_pickup is null or not (p_pickup = any(a.pickup_times)) then raise exception 'Pick one of the pickup times'; end if;
  update public.requests set status = 'accepted', accepted_ask_id = p_ask, pickup_at = p_pickup where id = r.id;
  update public.asks set status = 'closed' where request_id = r.id and status = 'waiting';
  return r.id;
end $$;
grant execute on function public.accept_offer_at(uuid,uuid,timestamptz) to anon, authenticated;
