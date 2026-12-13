-- Keep ceremony status aligned with the Tehran calendar. The scheduled job runs at 00:05 Tehran (20:35 UTC).
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.gregorian_to_jalali_key(p_date date)
returns integer
language plpgsql
immutable
strict
parallel safe
set search_path = pg_catalog
as $function$
declare
  gy integer := extract(year from p_date)::integer - 1600;
  gm integer := extract(month from p_date)::integer;
  gd integer := extract(day from p_date)::integer;
  gy2 integer;
  days integer;
  jy integer := 979;
  jm integer;
  jd integer;
  month_days integer[] := array[0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
begin
  gy2 := case when gm > 2 then gy + 1 else gy end;
  days := 365 * gy
    + (gy2 + 3) / 4
    - (gy2 + 99) / 100
    + (gy2 + 399) / 400
    - 80 + gd + month_days[gm];

  jy := jy + 33 * (days / 12053);
  days := days % 12053;
  jy := jy + 4 * (days / 1461);
  days := days % 1461;
  if days > 365 then
    jy := jy + (days - 1) / 365;
    days := (days - 1) % 365;
  end if;

  if days < 186 then
    jm := 1 + days / 31;
    jd := 1 + (days % 31);
  else
    jm := 7 + (days - 186) / 30;
    jd := 1 + ((days - 186) % 30);
  end if;

  return jy * 10000 + jm * 100 + jd;
end;
$function$;

create or replace function public.jalali_key_from_text(p_date_fa text)
returns integer
language plpgsql
stable
parallel safe
set search_path = pg_catalog, public
as $function$
declare
  normalized text;
  date_match text[];
  year_match text[];
  day_value integer;
  month_value integer;
  year_value integer;
begin
  normalized := translate(
    coalesce(p_date_fa, ''),
    '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩',
    '01234567890123456789'
  );
  date_match := regexp_match(
    normalized,
    '([0-9]{1,2})[[:space:]]+(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)'
  );
  if date_match is null then
    return null;
  end if;

  year_match := regexp_match(normalized, '(13[0-9]{2}|14[0-9]{2})');
  if year_match is null then
    year_value := public.gregorian_to_jalali_key((now() at time zone 'Asia/Tehran')::date) / 10000;
  else
    year_value := year_match[1]::integer;
  end if;

  day_value := date_match[1]::integer;
  month_value := array_position(
    array['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']::text[],
    date_match[2]
  );
  if month_value is null or day_value < 1 or day_value > (case when month_value <= 6 then 31 else 30 end) then
    return null;
  end if;

  return year_value * 10000 + month_value * 100 + day_value;
end;
$function$;

-- Safe public RPC for the Telegram webhook: it can only assign the date-derived status of one existing event.
create or replace function public.sync_event_status_for(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  today_key integer := public.gregorian_to_jalali_key((now() at time zone 'Asia/Tehran')::date);
  next_status text;
begin
  update public.events as e
  set status = case
    when public.jalali_key_from_text(e.date_fa) >= today_key then 'upcoming'
    else 'past'
  end
  where e.id = p_event_id
    and public.jalali_key_from_text(e.date_fa) is not null
  returning e.status into next_status;

  return next_status;
end;
$function$;

-- Safe webhook RPC. It may update only the date-derived status; if an existing date has no year,
-- it can add the current Persian year only when the supplied date has the same month/day.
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

-- Daily reconciliation: today's ceremony remains upcoming until the Tehran date changes.
create or replace function public.sync_event_statuses()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  today_key integer := public.gregorian_to_jalali_key((now() at time zone 'Asia/Tehran')::date);
  updated_count integer;
begin
  update public.events as e
  set status = case
    when public.jalali_key_from_text(e.date_fa) >= today_key then 'upcoming'
    else 'past'
  end
  where public.jalali_key_from_text(e.date_fa) is not null
    and e.status is distinct from case
      when public.jalali_key_from_text(e.date_fa) >= today_key then 'upcoming'
      else 'past'
    end;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$function$;

revoke all on function public.gregorian_to_jalali_key(date) from public, anon, authenticated;
revoke all on function public.jalali_key_from_text(text) from public, anon, authenticated;
revoke all on function public.sync_event_status_for(uuid) from public, anon, authenticated;
revoke all on function public.sync_event_for_date(uuid, text) from public, anon, authenticated;
revoke all on function public.sync_event_statuses() from public, anon, authenticated;
grant execute on function public.sync_event_status_for(uuid) to anon, authenticated;
grant execute on function public.sync_event_for_date(uuid, text) to anon, authenticated;

-- Replace the same named job if this migration is applied again.
do $schedule$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'fadak-sync-event-status-tehran'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;

  perform cron.schedule(
    'fadak-sync-event-status-tehran',
    '35 20 * * *',
    'select public.sync_event_statuses();'
  );
end;
$schedule$;
