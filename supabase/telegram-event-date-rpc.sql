-- Allow the Telegram webhook to reconcile an existing same-day event without public UPDATE RLS.
-- It can only set the date-derived status. It may add a Persian year only to a yearless row,
-- only for the same month/day and only for the current Persian year.
create or replace function public.sync_event_for_date(p_event_id uuid, p_event_date_fa text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  today_key integer := public.gregorian_to_jalali_key((now() at time zone 'Asia/Tehran')::date);
  stored_date text;
  stored_normalized text;
  requested_normalized text;
  stored_key integer;
  requested_key integer;
  stored_has_year boolean;
  requested_has_year boolean;
  effective_key integer;
  next_status text;
begin
  select e.date_fa, public.jalali_key_from_text(e.date_fa)
  into stored_date, stored_key
  from public.events as e
  where e.id = p_event_id
  for update;

  if not found or stored_key is null then
    return null;
  end if;

  requested_key := public.jalali_key_from_text(p_event_date_fa);
  if requested_key is null or requested_key % 10000 <> stored_key % 10000 then
    return null;
  end if;

  stored_normalized := translate(coalesce(stored_date, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789');
  requested_normalized := translate(coalesce(p_event_date_fa, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789');
  stored_has_year := stored_normalized ~ '(13[0-9]{2}|14[0-9]{2})';
  requested_has_year := requested_normalized ~ '(13[0-9]{2}|14[0-9]{2})';

  if stored_has_year then
    if requested_key <> stored_key then
      return null;
    end if;
    effective_key := stored_key;
  else
    if not requested_has_year or requested_key / 10000 <> today_key / 10000 then
      return null;
    end if;
    effective_key := requested_key;
  end if;

  next_status := case when effective_key >= today_key then 'upcoming' else 'past' end;
  update public.events as e
  set date_fa = case when stored_has_year then e.date_fa else p_event_date_fa end,
      status = next_status
  where e.id = p_event_id
  returning e.status into next_status;

  return next_status;
end;
$function$;

revoke all on function public.sync_event_for_date(uuid, text) from public, anon, authenticated;
grant execute on function public.sync_event_for_date(uuid, text) to anon, authenticated;
