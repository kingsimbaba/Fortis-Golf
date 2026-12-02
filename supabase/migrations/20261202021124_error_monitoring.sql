create table fortis_private.monitor_events(
 id bigint generated always as identity primary key,actor_id uuid not null,
 kind text not null check(kind in ('login_failed','session_expired','save_unconfirmed','sync_failed','runtime_error')),
 http_status integer not null check(http_status=0 or http_status between 100 and 599),
 app_version text not null check(app_version ~ '^[0-9.]{1,32}$'),
 first_seen timestamptz not null,last_seen timestamptz not null default now(),occurrences integer not null default 1,resolved boolean not null default false
);
create index monitor_actor_recent on fortis_private.monitor_events(actor_id,last_seen);
alter table fortis_private.monitor_events enable row level security;
-- No direct client table grants. Only allowlisted fields cross the RPC boundary.
create function fortis_private.monitor_record(kind text,http_status integer,app_version text,occurred_at timestamptz default null) returns boolean language plpgsql security definer set search_path='' as $$
declare existing_id bigint;
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if kind is null or kind not in ('login_failed','session_expired','save_unconfirmed','sync_failed','runtime_error') or http_status is null or not(http_status=0 or http_status between 100 and 599) or app_version is null or app_version !~ '^[0-9.]{1,32}$' then raise exception 'Invalid monitoring fields'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(auth.uid()::text),81421);
 if (select coalesce(sum(e.occurrences),0) from fortis_private.monitor_events e where e.actor_id=auth.uid() and e.last_seen>now()-interval '1 hour')>=20 then return false; end if;
 select e.id into existing_id from fortis_private.monitor_events e where e.actor_id=auth.uid() and e.kind=monitor_record.kind and e.http_status=monitor_record.http_status and e.app_version=monitor_record.app_version and e.last_seen>now()-interval '5 minutes' order by e.id desc limit 1;
 if existing_id is null then insert into fortis_private.monitor_events(actor_id,kind,http_status,app_version,first_seen) values(auth.uid(),kind,http_status,app_version,greatest(now()-interval '1 day',least(now(),coalesce(occurred_at,now()))));
 else update fortis_private.monitor_events set occurrences=occurrences+1,last_seen=now(),resolved=false where id=existing_id; end if;
 delete from fortis_private.monitor_events where last_seen<now()-interval '30 days';
 return true;
end $$;
revoke all on function fortis_private.monitor_record(text,integer,text,timestamptz) from public,anon;
grant execute on function fortis_private.monitor_record(text,integer,text,timestamptz) to authenticated;
create function public.fortis_monitor_record(kind text,http_status integer,app_version text,occurred_at timestamptz default null) returns boolean language sql security invoker set search_path='' as $$ select fortis_private.monitor_record(kind,http_status,app_version,occurred_at) $$;
revoke all on function public.fortis_monitor_record(text,integer,text,timestamptz) from public,anon;
grant execute on function public.fortis_monitor_record(text,integer,text,timestamptz) to authenticated;
create function fortis_private.monitor_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(e)),'[]'::jsonb) from (select id,kind,http_status,app_version,first_seen,last_seen,occurrences,resolved from fortis_private.monitor_events where last_seen>now()-interval '30 days' order by last_seen desc,id desc limit 100) e);
end $$;
revoke all on function fortis_private.monitor_list() from public,anon;
grant execute on function fortis_private.monitor_list() to authenticated;
create function public.fortis_monitor_list() returns jsonb language sql security invoker set search_path='' as $$ select fortis_private.monitor_list() $$;
revoke all on function public.fortis_monitor_list() from public,anon;
grant execute on function public.fortis_monitor_list() to authenticated;
