-- Store only changed row identifiers; records are fetched through existing RLS.
create table fortis_private.sync_changes(
 revision bigint generated always as identity primary key,
 table_name text not null,
 row_id bigint not null
);
alter table fortis_private.sync_changes enable row level security;
create policy sync_read on fortis_private.sync_changes for select to authenticated using(true);
grant select on fortis_private.sync_changes to authenticated;
create function fortis_private.sync_lock() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(744021,1);
 return null;
end $$;
create function fortis_private.sync_record() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into fortis_private.sync_changes(table_name,row_id) values(TG_TABLE_NAME,case when TG_OP='DELETE' then OLD.id else NEW.id end);
 return null;
end $$;
revoke all on function fortis_private.sync_lock() from public;
revoke all on function fortis_private.sync_record() from public;
do $$ declare t text; begin
 foreach t in array array['courses','holes','course_combos','hole_scores'] loop
 execute format('create trigger sync_lock before insert or update or delete on public.%I for each statement execute function fortis_private.sync_lock()',t);
 execute format('create trigger sync_record after insert or update or delete on public.%I for each row execute function fortis_private.sync_record()',t);
 end loop;
end $$;
create function public.fortis_sync_changes(after_revision bigint default null) returns jsonb language sql stable security invoker set search_path='' as $$
 select case when after_revision is null then jsonb_build_object('cursor',coalesce(max(revision),0)::text,'changes','[]'::jsonb)
 else (select jsonb_build_object('cursor',coalesce(max(p.revision),after_revision)::text,'changes',coalesce(jsonb_agg(jsonb_build_object('table',p.table_name,'id',p.row_id::text) order by p.revision),'[]'::jsonb)) from (select * from fortis_private.sync_changes where revision>after_revision order by revision limit 500) p) end
 from fortis_private.sync_changes
$$;
revoke all on function public.fortis_sync_changes(bigint) from public,anon;
grant execute on function public.fortis_sync_changes(bigint) to authenticated;
