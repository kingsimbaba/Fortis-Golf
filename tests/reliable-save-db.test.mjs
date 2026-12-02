import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {PGlite} from '@electric-sql/pglite';import {createRequire} from 'node:module';const require=createRequire(import.meta.url),Save=require('../scripts/reliable-save.js'),Modes=require('../scripts/game-modes.js');
const sql=n=>fs.readFileSync(new URL('../supabase/migrations/'+n,import.meta.url),'utf8');
test('atomic commit, rollback, duplicate retry, permission and historical preservation',async()=>{
 const d=new PGlite();await d.exec(`create role authenticated;create role anon;create schema auth;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;create schema fortis_private;grant usage on schema fortis_private to authenticated;create function fortis_private.is_admin() returns boolean language sql stable as $$ select auth.uid()='00000000-0000-0000-0000-000000000003'::uuid $$;
 create table fortis_rounds(id bigint generated always as identity primary key,round_name text,course_name text,course_combo text,played_at timestamptz,season_id bigint,players jsonb,initial_ranks jsonb,matchups jsonb,course_data jsonb,start_hole_index int);
 create table hole_scores(id bigint generated always as identity primary key,round_id bigint,season_id bigint,player_name text,hole_number int,gross_score int,putts smallint,par int,handicap_index int,course_hole text,course_label text,score_type text);
 create table matchups(id bigint generated always as identity primary key,giver text,receiver text,holes_given int,updated_at timestamptz);
 create table matchup_history(id bigint generated always as identity primary key,giver text,receiver text,before_holes int,after_holes int,result_holes int,course text,played_at timestamptz default now());
 create table golf_vegas_rounds(id text,owner_id uuid,round_data jsonb,primary key(owner_id,id));create table golf_high_low_rounds(id text,owner_id uuid,game_kind text,round_data jsonb,primary key(owner_id,id));create table live_rounds(id bigint primary key,round_data jsonb,active boolean,updated_at timestamptz);
 insert into fortis_rounds(players,round_name) values('["Legacy"]','Keep');insert into matchups(giver,receiver,holes_given) values('A','B',1);grant select,insert,update,delete on all tables in schema public to authenticated;`);
 const before=(await d.query('select to_jsonb(r) as r from fortis_rounds r')).rows[0].r;
 await d.exec(sql('20261201062509_round_ownership.sql'));await d.exec(sql('20261202013015_atomic_round_save.sql'));
 // Exercise the real High-Low score validator as well as the security guards.
 const high=sql('20261127055542_high_low_games.sql');await d.exec(high.slice(high.indexOf('create function public.validate_high_low_round()'),high.indexOf("notify pgrst")));
 const as=async n=>d.exec(`set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000${n}',false)`);
 const fixture=id=>({id,gameMode:'individual8421',selectedGames:['individual8421','vegas','highLow','highLowTotal'],players:['A','B','C','D'],initialRanks:[1,2,3,4],vegasDraw:[1,2,3,4],startHoleIndex:0,courseName:'Test',course:Array.from({length:18},()=>({par:4,hcp:1})),scores:Array.from({length:18},()=>[3,4,5,4]),putts:Array.from({length:18},()=>[2,2,2,2])});
 const build=r=>Save.build(r,null,()=>[{id:1,giver:'A',receiver:'B',a:'A',strokes:1,totalResult:1}],()=>({giver:'A',receiver:'B',strokes:2}),Modes);
 const commit=(id,p)=>d.query('select public.fortis_save_round($1,$2::jsonb) as result',[id,JSON.stringify(p)]);
 await as(1);const r=fixture(100);await d.query("select fortis_round_command('start',$1,$2::jsonb)",[r.id,JSON.stringify(r)]);const p=build(r);
 const broken=structuredClone(p);broken.snapshots.at(-1).mode='invalid';await assert.rejects(commit(r.id,broken));
 await d.exec('reset role');let counts=await d.query('select (select count(*) from fortis_rounds)::int rounds,(select count(*) from hole_scores)::int scores,(select count(*) from matchup_history)::int history,(select holes_given from matchups where id=1) handicap');assert.deepEqual(counts.rows[0],{rounds:1,scores:0,history:0,handicap:1});
 await as(1);const first=(await commit(r.id,p)).rows[0].result;assert.equal(first.confirmed,true);assert.equal(first.already_saved,false);
 const retry=(await commit(r.id,p)).rows[0].result;assert.equal(retry.round_id,first.round_id);assert.equal(retry.already_saved,true);
 const changed=structuredClone(p);changed.scores[0].gross_score=9;await assert.rejects(commit(r.id,changed));await as(2);await assert.rejects(commit(r.id,p));await d.exec('set role anon');await assert.rejects(commit(r.id,p));
 await d.exec('reset role');counts=await d.query('select (select count(*) from fortis_rounds)::int rounds,(select count(*) from hole_scores)::int scores,(select count(*) from matchup_history)::int history,(select count(*) from golf_high_low_rounds)::int highlow,(select count(*) from golf_vegas_rounds)::int vegas,(select status from fortis_private.round_sessions where id=100) status');assert.deepEqual(counts.rows[0],{rounds:2,scores:72,history:1,highlow:2,vegas:1,status:'finished'});
 assert.deepEqual((await d.query("select to_jsonb(r)-'security_session_id' as r from fortis_rounds r where id=1")).rows[0].r,before);await d.close();
});
