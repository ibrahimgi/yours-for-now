-- 08: anyone can put an item on their shelf (Lend > Add an item).
-- Same scope checks as asks: blocked kinds are refused, prices only apply to per-night and flat.
CREATE OR REPLACE FUNCTION public.add_item(p_owner uuid, p_kind text, p_name text, p_category text, p_price_type text, p_price_cents integer, p_deposit_cents integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; k text := lower(trim(coalesce(p_kind,'')));
begin
  if k = '' then raise exception 'Say what the item is'; end if;
  if length(coalesce(p_name,'')) > 60 then raise exception 'Keep the name under 60 characters'; end if;
  if public.out_of_scope(k) then raise exception 'We don''t lend this kind of item'; end if;
  if not exists (select 1 from public.people where id = p_owner) then raise exception 'Unknown person'; end if;
  if p_price_type not in ('per_night','flat','pwyw','free') then raise exception 'Pick how you charge'; end if;
  insert into public.items (owner_id, kind, name, category, price_type, price_cents, deposit_cents)
  values (p_owner, k, coalesce(nullif(trim(p_name),''), initcap(k)), coalesce(nullif(p_category,''),'Other'), p_price_type,
          case when p_price_type in ('per_night','flat') then greatest(0, p_price_cents) else 0 end, p_deposit_cents)
  returning id into v_id;
  return v_id;
end $function$;

grant execute on function public.add_item(uuid,text,text,text,text,int,int) to anon, authenticated;
