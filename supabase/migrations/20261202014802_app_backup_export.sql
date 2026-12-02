-- A read-only, consistent application-data export. Auth secrets and private finances are excluded.
create function fortis_private.export_app_backup() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare entry text; sch text; tbl text; data jsonb; cols jsonb; result jsonb='{}';
begin
 if not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 foreach entry in array array[
 'public.courses','public.holes','public.course_combos','public.players','public.matchups','public.matchup_history','public.fortis_rounds','public.hole_scores','public.seasons','public.profiles','public.live_rounds','public.golf_vegas_rounds','public.golf_high_low_rounds','public.golf_events','public.golf_event_groups','public.golf_event_members','public.golf_cross_secrets','public.peoria_events','public.peoria_days','fortis_private.round_sessions','fortis_private.round_audit','fortis_private.round_save_receipts'
 ] loop
  sch=split_part(entry,'.',1);tbl=split_part(entry,'.',2);
  execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),''[]''::jsonb) from %I.%I r',sch,tbl) into data;
  select jsonb_agg(jsonb_build_object('name',a.attname,'type',pg_catalog.format_type(a.atttypid,a.atttypmod)) order by a.attnum) into cols from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid=a.attrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname=sch and c.relname=tbl and a.attnum>0 and not a.attisdropped;
  result=result||jsonb_build_object(entry,jsonb_build_object('rows',data,'jsonText',data::text,'columns',cols,'count',jsonb_array_length(data),'md5',md5(data::text)));
 end loop;
 return jsonb_build_object('format','fortis-golf-backup','schemaVersion',2,'createdAt',now(),'coverage','shared application data, profiles and scoring security records','excluded',jsonb_build_array('Auth passwords and sessions','private personal finances','Storage photo and video bytes','rebuildable sync journal'),'tables',result);
end $$;
revoke all on function fortis_private.export_app_backup() from public,anon;
grant execute on function fortis_private.export_app_backup() to authenticated;
create function public.fortis_export_backup() returns jsonb language sql stable security invoker set search_path='' as $$ select fortis_private.export_app_backup() $$;
revoke all on function public.fortis_export_backup() from public,anon;
grant execute on function public.fortis_export_backup() to authenticated;

create function public.fortis_verify_backup(payload jsonb) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare entry record; total bigint=0; tables integer=0;
begin
 if not fortis_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 if payload->>'format'<>'fortis-golf-backup' or payload->>'schemaVersion'<>'2' or jsonb_typeof(payload->'tables') is distinct from 'object' then raise exception 'Unsupported backup'; end if;
 for entry in select * from jsonb_each(payload->'tables') loop
  if entry.value->>'md5' is distinct from md5(entry.value->>'jsonText') or (entry.value->>'jsonText')::jsonb is distinct from entry.value->'rows' or jsonb_array_length(entry.value->'rows') is distinct from (entry.value->>'count')::int then raise exception 'Backup integrity check failed'; end if;
  total=total+jsonb_array_length(entry.value->'rows');tables=tables+1;
 end loop;
 if tables=0 then raise exception 'Empty backup'; end if;
 return jsonb_build_object('verified',true,'tables',tables,'rows',total,'live_records_changed',false);
end $$;
revoke all on function public.fortis_verify_backup(jsonb) from public,anon;
grant execute on function public.fortis_verify_backup(jsonb) to authenticated;
