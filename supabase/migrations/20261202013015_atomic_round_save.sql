-- New saving path only. Existing rows and scoring functions are untouched.
create table fortis_private.round_save_receipts(
 session_id bigint primary key references fortis_private.round_sessions(id),
 round_id bigint not null references public.fortis_rounds(id),
 payload_hash text not null, saved_at timestamptz not null default now()
);
alter table fortis_private.round_save_receipts enable row level security;
create function fortis_private.save_round_atomic(sid bigint,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s fortis_private.round_sessions; receipt fortis_private.round_save_receipts;
 r jsonb; item jsonb; rid bigint; hash text; affected integer;
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 select * into s from fortis_private.round_sessions where id=sid for update;
 if not found or (s.creator_id<>auth.uid() and not fortis_private.is_admin()) then raise exception 'Only recorder or administrator can save' using errcode='42501'; end if;
 hash=md5(payload::text);
 select * into receipt from fortis_private.round_save_receipts where session_id=sid;
 if found then
  if receipt.payload_hash<>hash then raise exception 'This round is already saved with a different submission'; end if;
  return jsonb_build_object('round_id',receipt.round_id,'confirmed',true,'already_saved',true);
 end if;
 if s.status<>'draft' then raise exception 'Round is locked'; end if;
 if exists(select 1 from public.fortis_rounds where security_session_id=sid) then raise exception 'An earlier save needs reconciliation; existing records were preserved'; end if;
 r=payload->'round';
 if jsonb_typeof(r) is distinct from 'object' or jsonb_typeof(payload->'scores') is distinct from 'array' or jsonb_array_length(payload->'scores')=0 then raise exception 'Invalid save submission'; end if;
 if r->'players' is distinct from s.round_data->'players' then raise exception 'Player list differs from registered round'; end if;
 insert into public.fortis_rounds(round_name,course_name,course_combo,played_at,season_id,players,initial_ranks,matchups,course_data,start_hole_index,security_session_id)
 values(r->>'round_name',r->>'course_name',r->>'course_combo',(r->>'played_at')::timestamptz,(r->>'season_id')::bigint,r->'players',r->'initial_ranks',r->'matchups',r->'course_data',(r->>'start_hole_index')::int,sid) returning id into rid;
 insert into public.hole_scores(round_id,season_id,player_name,hole_number,gross_score,putts,par,handicap_index,course_hole,course_label,score_type)
 select rid,x.season_id,x.player_name,x.hole_number,x.gross_score,x.putts,x.par,x.handicap_index,x.course_hole,x.course_label,x.score_type
 from jsonb_to_recordset(payload->'scores') as x(season_id bigint,player_name text,hole_number int,gross_score int,putts smallint,par int,handicap_index int,course_hole text,course_label text,score_type text);
 for item in select value from jsonb_array_elements(coalesce(payload->'battles','[]'::jsonb)) loop
  if item->>'id' is not null then
   update public.matchups set giver=item->'next'->>'giver',receiver=item->'next'->>'receiver',holes_given=(item->'next'->>'holes_given')::int,updated_at=now() where id=(item->>'id')::bigint;
   get diagnostics affected=row_count;
   if affected<>1 then raise exception 'Matchup changed or was removed; refresh and retry'; end if;
  else
   insert into public.matchups(giver,receiver,holes_given) values(item->'next'->>'giver',item->'next'->>'receiver',(item->'next'->>'holes_given')::int);
  end if;
  insert into public.matchup_history(giver,receiver,before_holes,after_holes,result_holes,course)
  values(item->'history'->>'giver',item->'history'->>'receiver',(item->'history'->>'before_holes')::int,(item->'history'->>'after_holes')::int,(item->'history'->>'result_holes')::int,item->'history'->>'course');
 end loop;
 for item in select value from jsonb_array_elements(coalesce(payload->'snapshots','[]'::jsonb)) loop
  if item->>'mode'='vegas' then
   insert into public.golf_vegas_rounds(id,owner_id,round_data) values('fortis:'||rid,auth.uid(),(item->'data')||jsonb_build_object('fortisRoundId',rid));
  elsif item->>'mode' in ('highLow','highLowTotal') then
   insert into public.golf_high_low_rounds(id,owner_id,game_kind,round_data) values(item->>'id',auth.uid(),item->>'mode',(item->'data')||jsonb_build_object('fortisRoundId',rid));
  else raise exception 'Invalid game snapshot'; end if;
 end loop;
 -- Finish only after all writes succeed; any exception rolls the entire call back.
 update public.live_rounds set active=false,updated_at=now() where id=sid;
 update fortis_private.round_sessions set status='finished',saved_round_id=rid,updated_at=now() where id=sid;
 insert into fortis_private.round_audit(session_id,actor_id,action) values(sid,auth.uid(),'atomic_save_finished');
 insert into fortis_private.round_save_receipts(session_id,round_id,payload_hash) values(sid,rid,hash);
 return jsonb_build_object('round_id',rid,'confirmed',true,'already_saved',false);
end $$;
revoke all on function fortis_private.save_round_atomic(bigint,jsonb) from public,anon;
grant execute on function fortis_private.save_round_atomic(bigint,jsonb) to authenticated;
create function public.fortis_save_round(sid bigint,payload jsonb) returns jsonb language sql security invoker set search_path='' as $$ select fortis_private.save_round_atomic(sid,payload) $$;
revoke all on function public.fortis_save_round(bigint,jsonb) from public,anon;
grant execute on function public.fortis_save_round(bigint,jsonb) to authenticated;
