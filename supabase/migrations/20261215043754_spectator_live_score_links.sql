-- Explicit, time-limited spectator sharing. Does not broaden legacy live_rounds access.
begin;
create schema fortis_spectator_private;
revoke all on schema fortis_spectator_private from public;
grant usage on schema fortis_spectator_private to anon, authenticated;
create table fortis_spectator_private.links(
 session_id bigint primary key references fortis_private.round_sessions(id) on delete cascade,
 token uuid unique not null default gen_random_uuid(),
 expires_at timestamptz not null default (now()+interval '12 hours'),
 updated_at timestamptz not null default now(),
 snapshot jsonb not null
);
alter table fortis_spectator_private.links enable row level security;
revoke all on fortis_spectator_private.links from public, anon, authenticated;

create function fortis_spectator_private.publish(action text,sid bigint,link_token uuid,snapshot jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare safe jsonb; answer uuid; eligible boolean; participant_count int;
begin
 if auth.uid() is null then raise exception 'Recorder sign-in required' using errcode='42501'; end if;
 select s.round_data->>'gameMode' in ('vegas','highLow','highLowTotal') or
        (case when jsonb_typeof(s.round_data->'selectedGames')='array' then jsonb_array_length(s.round_data->'selectedGames') else 0 end)>1
 into eligible from fortis_private.round_sessions s
 where s.id=$2 and s.status='draft' and s.creator_id=auth.uid()
   and coalesce(jsonb_typeof(s.round_data->'tournament'),'null')='null'
 for update;
 if not found or eligible is distinct from true then raise exception 'Only the active recorder can share this game' using errcode='42501'; end if;
 if $1='stop' then
  delete from fortis_spectator_private.links l where l.session_id=$2 and l.token=$3;
  return jsonb_build_object('closed',true);
 end if;
 if $1 is null or $1 not in ('start','update') then raise exception 'Invalid share action'; end if;
 if $4 is null or octet_length($4::text)>10000
     or jsonb_typeof($4->'players') is distinct from 'array' or jsonb_typeof($4->'games') is distinct from 'array'
     or coalesce(($4->>'hole')::int,0) not between 1 and 18 then raise exception 'Invalid spectator scores'; end if;
 participant_count:=jsonb_array_length($4->'players');
 if participant_count<>4 or jsonb_array_length($4->'games') not between 1 and 4 then raise exception 'Invalid spectator scores'; end if;
 if exists(select 1 from jsonb_array_elements($4->'games') g(x)
   where coalesce(x->>'mode','') not in ('vegas','highLow','highLowTotal','individual8421')
     or case when jsonb_typeof(x->'points')='array' then jsonb_array_length(x->'points')<>participant_count else true end)
 then raise exception 'Invalid spectator games'; end if;
 safe:=jsonb_build_object('course',left(coalesce($4->>'course',''),200),'hole',($4->>'hole')::int,
 'players',(select jsonb_agg(jsonb_build_object('name',left(p.x->>'name',200),'gross',(p.x->>'gross')::int,'holes',(p.x->>'holes')::int,'strokes',(p.x->>'strokes')::int) order by p.n)
            from jsonb_array_elements($4->'players') with ordinality p(x,n)),
 'games',(select jsonb_agg(jsonb_build_object('mode',g.x->>'mode','points',(select jsonb_agg((q.x #>> '{}')::int order by q.n) from jsonb_array_elements(g.x->'points') with ordinality q(x,n))) order by g.n)
          from jsonb_array_elements($4->'games') with ordinality g(x,n)));
 if $1='start' then
  delete from fortis_spectator_private.links l where l.session_id=$2 and l.expires_at<=now();
  insert into fortis_spectator_private.links(session_id,snapshot) values($2,safe)
  on conflict(session_id) do update set snapshot=excluded.snapshot,updated_at=now()
  returning token into answer;
 else
  update fortis_spectator_private.links l set snapshot=safe,updated_at=now()
   where l.session_id=$2 and l.token=$3 and l.expires_at>now() returning l.token into answer;
 end if;
 return jsonb_build_object('token',answer);
end $$;
revoke all on function fortis_spectator_private.publish(text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function fortis_spectator_private.publish(text,bigint,uuid,jsonb) to authenticated;

create function fortis_spectator_private.score(link_token uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select l.snapshot||jsonb_build_object('updated_at',l.updated_at)
 from fortis_spectator_private.links l
 join fortis_private.round_sessions s on s.id=l.session_id
 where l.token=$1 and l.expires_at>now() and s.status='draft'
$$;
revoke all on function fortis_spectator_private.score(uuid) from public,anon,authenticated;
grant execute on function fortis_spectator_private.score(uuid) to anon,authenticated;

create function fortis_spectator_private.close_ended()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from fortis_spectator_private.links l where l.session_id=new.id;
 return new;
end $$;
revoke all on function fortis_spectator_private.close_ended() from public,anon,authenticated;
create trigger close_spectator_link after update of status on fortis_private.round_sessions
 for each row when(old.status='draft' and new.status<>'draft')
 execute function fortis_spectator_private.close_ended();

create function public.fortis_spectator_publish(action text,sid bigint,link_token uuid,snapshot jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select fortis_spectator_private.publish($1,$2,$3,$4)
$$;
revoke all on function public.fortis_spectator_publish(text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fortis_spectator_publish(text,bigint,uuid,jsonb) to authenticated;
create function public.fortis_spectator_score(link_token uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select fortis_spectator_private.score($1)
$$;
revoke all on function public.fortis_spectator_score(uuid) from public,anon,authenticated;
grant execute on function public.fortis_spectator_score(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
