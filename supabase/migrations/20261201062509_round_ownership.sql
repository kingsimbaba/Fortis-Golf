-- Additive: historical records have NULL security_session_id and are not rewritten.
create table fortis_private.round_sessions(
 id bigint primary key, creator_id uuid not null, status text not null default 'draft' check(status in ('draft','finished','cancelled')),
 round_data jsonb not null, saved_round_id bigint, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table fortis_private.round_audit(
 id bigint generated always as identity primary key, session_id bigint not null, actor_id uuid not null,
 action text not null, before_data jsonb, after_data jsonb, changed_at timestamptz not null default now()
);
alter table fortis_private.round_sessions enable row level security;
alter table fortis_private.round_audit enable row level security;
grant select on fortis_private.round_sessions,fortis_private.round_audit to authenticated;
create policy own_sessions on fortis_private.round_sessions for select to authenticated using(creator_id=auth.uid() or fortis_private.is_admin());
create policy admin_audit on fortis_private.round_audit for select to authenticated using(fortis_private.is_admin());
alter table public.fortis_rounds add column security_session_id bigint unique references fortis_private.round_sessions(id);
create function fortis_private.round_editable(sid bigint) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from fortis_private.round_sessions where id=sid and status='draft' and (creator_id=auth.uid() or fortis_private.is_admin()))
$$;
revoke all on function fortis_private.round_editable(bigint) from public,anon;
grant execute on function fortis_private.round_editable(bigint) to authenticated;
create function fortis_private.round_command(action text,sid bigint,payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare s fortis_private.round_sessions; rid bigint; before_value jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if action='start' then
  insert into fortis_private.round_sessions(id,creator_id,round_data) values(sid,auth.uid(),payload) on conflict(id) do nothing;
 end if;
 select * into s from fortis_private.round_sessions where id=sid for update;
 if not found or (s.creator_id<>auth.uid() and not fortis_private.is_admin()) then raise exception 'Only the recorder or administrator can edit this round' using errcode='42501'; end if;
 before_value=s.round_data;
 if action='start' then
  if s.status<>'draft' then raise exception 'Round is locked'; end if;
 elsif action='inspect' then
  null;
 elsif action='update' then
  if s.status<>'draft' then raise exception 'Round is locked'; end if;
  update fortis_private.round_sessions set round_data=payload,updated_at=now() where id=sid;
  if (before_value->'scores',before_value->'putts') is distinct from (payload->'scores',payload->'putts') then
   insert into fortis_private.round_audit(session_id,actor_id,action,before_data,after_data) values(sid,auth.uid(),'draft_scores',jsonb_build_object('scores',before_value->'scores','putts',before_value->'putts'),jsonb_build_object('scores',payload->'scores','putts',payload->'putts'));
  end if;
 elsif action='finish' then
  select id into rid from public.fortis_rounds where security_session_id=sid;
  if rid is null then raise exception 'Save scores before finishing'; end if;
  if s.status='cancelled' then raise exception 'Round was cancelled'; end if;
  update fortis_private.round_sessions set status='finished',saved_round_id=rid,updated_at=now() where id=sid;
  if s.status<>'finished' then insert into fortis_private.round_audit(session_id,actor_id,action) values(sid,auth.uid(),'finished'); end if;
 elsif action='cancel' then
  if s.status<>'draft' or exists(select 1 from public.fortis_rounds where security_session_id=sid) then raise exception 'Saved round cannot be cancelled'; end if;
  update fortis_private.round_sessions set status='cancelled',updated_at=now() where id=sid;
 elsif action='reopen' then
  if not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  update fortis_private.round_sessions set status='draft',updated_at=now() where id=sid;
  insert into fortis_private.round_audit(session_id,actor_id,action) values(sid,auth.uid(),'admin_reopen');
 else raise exception 'Unknown round action'; end if;
 return jsonb_build_object('id',sid,'creator_id',s.creator_id,'status',(select status from fortis_private.round_sessions where id=sid),'audit',case when fortis_private.is_admin() then (select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from (select log.actor_id,log.action,log.before_data,log.after_data,log.changed_at from fortis_private.round_audit log where log.session_id=sid order by log.id desc limit 50) a) else '[]'::jsonb end);
end $$;
revoke all on function fortis_private.round_command(text,bigint,jsonb) from public,anon;
grant execute on function fortis_private.round_command(text,bigint,jsonb) to authenticated;
create function public.fortis_round_command(action text,sid bigint,payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select fortis_private.round_command(action,sid,payload) $$;
revoke all on function public.fortis_round_command(text,bigint,jsonb) from public,anon;
grant execute on function public.fortis_round_command(text,bigint,jsonb) to authenticated;
create function fortis_private.guard_round_write() returns trigger language plpgsql security definer set search_path='' as $$
declare sid bigint; oldsid bigint;
begin
 if TG_TABLE_NAME='fortis_rounds' then
  sid=case when TG_OP='DELETE' then OLD.security_session_id else NEW.security_session_id end;
  if TG_OP='UPDATE' and (OLD.security_session_id is distinct from NEW.security_session_id or (OLD.security_session_id is not null and OLD.id<>NEW.id)) then raise exception 'Round owner cannot be reassigned'; end if;
 elsif TG_TABLE_NAME='hole_scores' then
  select security_session_id into sid from public.fortis_rounds where id=case when TG_OP='DELETE' then OLD.round_id else NEW.round_id end;
  if TG_OP='UPDATE' then
   select security_session_id into oldsid from public.fortis_rounds where id=OLD.round_id;
   if oldsid is not null and OLD.round_id is distinct from NEW.round_id then raise exception 'Score cannot be moved'; end if;
  end if;
 else
  select security_session_id into sid from public.fortis_rounds where id=(case when TG_OP='DELETE' then OLD.round_data else NEW.round_data end->>'fortisRoundId')::bigint;
  if TG_OP='UPDATE' then
   select security_session_id into oldsid from public.fortis_rounds where id=(OLD.round_data->>'fortisRoundId')::bigint;
   if oldsid is not null and OLD.round_data->>'fortisRoundId' is distinct from NEW.round_data->>'fortisRoundId' then raise exception 'Snapshot cannot be moved'; end if;
  end if;
 end if;
 if sid is not null then
  perform 1 from fortis_private.round_sessions where id=sid for update;
  if not fortis_private.round_editable(sid) then raise exception 'Round is locked or belongs to another recorder' using errcode='42501'; end if;
  if TG_OP<>'INSERT' then insert into fortis_private.round_audit(session_id,actor_id,action,before_data,after_data) values(sid,auth.uid(),TG_TABLE_NAME||':'||TG_OP,to_jsonb(OLD),case when TG_OP='DELETE' then null else to_jsonb(NEW) end); end if;
 end if;
 if TG_OP='DELETE' then return OLD; end if;return NEW;
end $$;
revoke all on function fortis_private.guard_round_write() from public,anon,authenticated;
create trigger round_write_guard before insert or update or delete on public.fortis_rounds for each row execute function fortis_private.guard_round_write();
create trigger score_write_guard before insert or update or delete on public.hole_scores for each row execute function fortis_private.guard_round_write();
create trigger vegas_write_guard before insert or update or delete on public.golf_vegas_rounds for each row execute function fortis_private.guard_round_write();
create trigger high_low_write_guard before insert or update or delete on public.golf_high_low_rounds for each row execute function fortis_private.guard_round_write();
create function fortis_private.guard_live_write() returns trigger language plpgsql security definer set search_path='' as $$
declare s fortis_private.round_sessions;
begin
 if TG_OP='UPDATE' and NEW.id<>OLD.id and exists(select 1 from fortis_private.round_sessions where id=OLD.id) then raise exception 'Round cannot be moved'; end if;
 select * into s from fortis_private.round_sessions where id=NEW.id for update;
 if found then
  if auth.uid() is null or (s.creator_id<>auth.uid() and not fortis_private.is_admin()) then raise exception 'Only the recorder or administrator can edit' using errcode='42501'; end if;
  if s.status<>'draft' and (TG_OP='INSERT' or NEW.active or NEW.round_data is distinct from OLD.round_data) then raise exception 'Round is locked'; end if;
 end if;
 return NEW;
end $$;
revoke all on function fortis_private.guard_live_write() from public,anon,authenticated;
create trigger live_write_guard before insert or update on public.live_rounds for each row execute function fortis_private.guard_live_write();
