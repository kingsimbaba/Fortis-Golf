create function public.fortis_start_new_season(p_expected_season_id bigint)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  previous_name text;
  next_name text;
  switched_at timestamptz := statement_timestamp();
begin
  update public.seasons
  set active = false, ended_at = switched_at
  where id = p_expected_season_id and active is true
  returning season_name into previous_name;

  if not found then
    raise exception '目前賽季已變更，或您沒有管理權限。';
  end if;

  if previous_name ~ '^[0-9]{4}賽季$' then
    next_name := (left(previous_name, 4)::integer + 1)::text || '賽季';
  else
    next_name := 'Season ' || (select count(*) + 1 from public.seasons);
  end if;

  insert into public.seasons (season_name, active, started_at)
  values (next_name, true, switched_at);
  return next_name;
end;
$$;
revoke all on function public.fortis_start_new_season(bigint) from public, anon;
grant execute on function public.fortis_start_new_season(bigint) to authenticated;
