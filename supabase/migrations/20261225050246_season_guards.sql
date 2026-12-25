-- Keep all existing rounds intact. Rollovers and draft cleanup are admin-only.
create function fortis_private.draft_has_scores(data jsonb) returns boolean
language sql immutable set search_path='' as $$
 select exists(select 1 from jsonb_array_elements(case when jsonb_typeof(data->'scores')='array' then data->'scores' else '[]'::jsonb end) h
 cross join lateral jsonb_array_elements(case when jsonb_typeof(h)='array' then h else '[]'::jsonb end) v
 where v not in ('""'::jsonb,'null'::jsonb))
$$;
revoke all on function fortis_private.draft_has_scores(jsonb) from public,anon,authenticated;

create function fortis_private.start_season_guarded(p_expected_season_id bigint) returns text
language plpgsql security definer set search_path='' as $$
declare previous_name text; next_name text; switched_at timestamptz:=statement_timestamp();
begin
 if auth.uid() is null or not fortis_private.is_admin() then raise exception '只有管理員可以開始新賽季。' using errcode='42501'; end if;
 -- Prevent new drafts and concurrent saves from crossing the check.
 lock table fortis_private.round_sessions in share row exclusive mode;
 lock table public.live_rounds in share row exclusive mode;
 if exists(select 1 from fortis_private.round_sessions where status='draft') or
    exists(select 1 from public.live_rounds where active is true and updated_at>now()-interval '90 seconds') then
  raise exception '仍有未完成回合，請先完成儲存或取消草稿。';
 end if;
 update public.seasons set active=false,ended_at=switched_at
 where id=p_expected_season_id and active is true returning season_name into previous_name;
 if not found then raise exception '目前賽季已變更，請先重新同步。'; end if;
 if previous_name ~ '^[0-9]{4}賽季$' then next_name:=(left(previous_name,4)::integer+1)::text||'賽季';
 else next_name:='Season '||(select count(*)+1 from public.seasons); end if;
 insert into public.seasons(season_name,active,started_at) values(next_name,true,switched_at);
 return next_name;
end $$;
revoke all on function fortis_private.start_season_guarded(bigint) from public,anon;
grant execute on function fortis_private.start_season_guarded(bigint) to authenticated;
create or replace function public.fortis_start_new_season(p_expected_season_id bigint) returns text
language sql security invoker set search_path='' as $$ select fortis_private.start_season_guarded(p_expected_season_id) $$;

create function fortis_private.unfinished_rounds() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id::text,'course',s.round_data->>'courseName','updated_at',s.updated_at,
 'holes_with_scores',(select count(*) from jsonb_array_elements(case when jsonb_typeof(s.round_data->'scores')='array' then s.round_data->'scores' else '[]'::jsonb end) h
 where exists(select 1 from jsonb_array_elements(case when jsonb_typeof(h)='array' then h else '[]'::jsonb end) v where v not in ('""'::jsonb,'null'::jsonb))),
 'can_cancel',not fortis_private.draft_has_scores(s.round_data) and s.updated_at<now()-interval '90 seconds'
 and not exists(select 1 from public.fortis_rounds r where r.security_session_id=s.id)) order by s.updated_at desc),'[]'::jsonb)
 into result from fortis_private.round_sessions s where s.status='draft';
 return result;
end $$;
revoke all on function fortis_private.unfinished_rounds() from public,anon;
grant execute on function fortis_private.unfinished_rounds() to authenticated;
create function public.fortis_unfinished_rounds() returns jsonb language sql security invoker set search_path='' as $$ select fortis_private.unfinished_rounds() $$;
revoke all on function public.fortis_unfinished_rounds() from public,anon;
grant execute on function public.fortis_unfinished_rounds() to authenticated;

create function fortis_private.cancel_empty_draft(p_session_id bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare s fortis_private.round_sessions;
begin
 if auth.uid() is null or not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into s from fortis_private.round_sessions where id=p_session_id for update;
 if not found or s.status<>'draft' or s.updated_at>=now()-interval '90 seconds' or fortis_private.draft_has_scores(s.round_data)
    or exists(select 1 from public.fortis_rounds r where r.security_session_id=p_session_id) then
   raise exception '草稿已更新、有桿數或已儲存；請由記分員處理。';
 end if;
 update public.live_rounds set active=false,updated_at=now() where id=p_session_id;
 update fortis_private.round_sessions set status='cancelled',updated_at=now() where id=p_session_id;
 insert into fortis_private.round_audit(session_id,actor_id,action) values(p_session_id,auth.uid(),'admin_cancel_empty_draft');
 return true;
end $$;
revoke all on function fortis_private.cancel_empty_draft(bigint) from public,anon;
grant execute on function fortis_private.cancel_empty_draft(bigint) to authenticated;
create function public.fortis_cancel_empty_draft(p_session_id bigint) returns boolean language sql security invoker set search_path='' as $$ select fortis_private.cancel_empty_draft(p_session_id) $$;
revoke all on function public.fortis_cancel_empty_draft(bigint) from public,anon;
grant execute on function public.fortis_cancel_empty_draft(bigint) to authenticated;

-- A stale cached season on a client cannot misfile a newly saved protected round.
-- Existing records are untouched; new hole rows inherit their saved parent season.
create function fortis_private.assign_protected_round_season() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.security_session_id is not null then
  select id into strict new.season_id from public.seasons where active is true;
 end if;
 return new;
end $$;
revoke all on function fortis_private.assign_protected_round_season() from public,anon,authenticated;
create trigger assign_protected_round_season before insert on public.fortis_rounds for each row execute function fortis_private.assign_protected_round_season();
create function fortis_private.inherit_protected_round_season() returns trigger
language plpgsql security definer set search_path='' as $$
declare sid bigint; parent_season bigint;
begin
 select security_session_id,season_id into sid,parent_season from public.fortis_rounds where id=new.round_id;
 if sid is not null then new.season_id=parent_season;end if;
 return new;
end $$;
revoke all on function fortis_private.inherit_protected_round_season() from public,anon,authenticated;
create trigger inherit_protected_round_season before insert on public.hole_scores for each row execute function fortis_private.inherit_protected_round_season();
