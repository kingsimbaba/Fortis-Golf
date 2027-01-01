import {wireRoundRuntime,fixtureSeason} from './round-runtime-fixture.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {createRequire} from 'node:module';const require=createRequire(import.meta.url),M=require('../scripts/game-modes.js'),Security=require('../scripts/round-security.js'),Save=require('../scripts/reliable-save.js');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),save=html.slice(html.indexOf('async function saveRound(){'),html.indexOf('function renderHeadToHead(){'));
const fixture=selectedGames=>({id:100,securityVersion:1,recorderId:'creator',reliableSaveVersion:1,selectedGames,gameMode:selectedGames[0],players:['A','B','C','D'],initialRanks:[1,2,3,4],courseName:'Test',course:Array.from({length:18},()=>({par:4})),scores:Array.from({length:18},()=>[3,4,5,4]),putts:Array.from({length:18},()=>[2,2,2,2])});
function context(r,sb){const alerts=[],state={clear:0,save:0};return {round:r,roundActionPending:false,errorMonitor:{report:()=>{}},roundSync:{pending:()=>{},saved:()=>{}},requireFortisPlayerNames:()=>true,requireRoundEditor:()=>!r.saveEnvelope,FortisRoundSecurity:Security,FortisReliableSave:Save,FortisGameModes:M,pendingLiveSyncs:new Set(),db:{seasons:[],scores:[]},currentUser:{id:'creator'},calcIndividual:()=>[],nextGive:()=>{},buildRoundAchievements:()=>({}),saveActiveRound:()=>state.save++,localRounds:[],endActiveScoringSession:async()=>{},loadAll:async()=>{},clearActiveRound:()=>state.clear++,renderSummary:()=>{},showPage:()=>{},showRoundAchievements:()=>{},setTimeout:()=>{},crypto:{randomUUID:()=> 'snapshot'},alert:m=>alerts.push(m),setProductionStatus:()=>{},sb,alerts,state};}
for(let mask=1;mask<16;mask++)test('lost response and retry preserve one save: '+mask,async()=>{
 const selected=M.MODES.filter((_,i)=>mask&(1<<i)),r=fixture(selected);let receipt=null,attempts=0,commits=0,updates=0;
 const c=context(r,async(path,opts)=>{const b=JSON.parse(opts.body);if(path==='rpc/fortis_round_command'){updates++;return {creator_id:'creator'};}assert.equal(path,'rpc/fortis_save_round');attempts++;if(!receipt){receipt=JSON.stringify(b.payload);commits++;throw Error('Connection dropped after commit');}assert.equal(JSON.stringify(b.payload),receipt);return {confirmed:true,round_id:12,already_saved:true};});
 wireRoundRuntime(c);vm.runInContext(save,c);await c.saveRound();assert.equal(c.state.clear,0);assert.equal(c.round,r);assert.ok(r.saveEnvelope);assert.ok(!Security.canEdit(r,'creator',false));const checkpoint=c.state.save;assert.ok(checkpoint>0);const before=updates;
 c.calcIndividual=()=>{throw Error('Must reuse frozen submission');};await c.saveRound();assert.equal(c.round,null);assert.equal(c.state.clear,1);assert.equal(commits,1);assert.equal(attempts,2);assert.equal(updates,before);
});
test('atomic payload preserves legacy score, putt and round fields',async()=>{
 for(const games of M.MODES.map(m=>[m]).concat([M.MODES])){
  const r=fixture(games);delete r.reliableSaveVersion;const requests=[];
  const c=context(r,async(path,opts)=>{requests.push({path,b:JSON.parse(opts.body)});return path==='fortis_rounds'?[{id:1}]:{creator_id:'creator'};});wireRoundRuntime(c);vm.runInContext(save,c);await c.saveRound();assert.equal(c.alerts.length,0);
  const payload=Save.build(r,fixtureSeason,()=>[],()=>{},M),expected=requests.find(x=>x.path==='fortis_rounds').b;delete expected.security_session_id;delete expected.played_at;delete payload.round.played_at;assert.deepEqual(payload.round,expected);
  const scores=requests.find(x=>x.path==='hole_scores').b.map(({round_id,...s})=>s);assert.deepEqual(payload.scores,scores);
 }
});
test('original award snapshot is frozen into the atomic envelope and reused after lost response',async()=>{
 const r=fixture(M.MODES),awards=[{icon:'🏆',label:'生涯新低桿',player:'A',value:'72 桿',best:true}];
 const original={title:'Original round',course:'Test',awards,unluckyTrend:{tied:true},gameRound:r};
 let receipt,shown,builds=0;
 const c=context(r,async(path,opts)=>{if(path==='rpc/fortis_round_command')return {creator_id:'creator'};const payload=JSON.parse(opts.body).payload;if(!receipt){receipt=payload;throw Error('response lost');}assert.deepEqual(payload,receipt);return {confirmed:true,round_id:12,already_saved:true};});
 c.buildRoundAchievements=()=>{builds++;return original};
 c.setTimeout=fn=>fn();c.showRoundAchievements=d=>shown=d;
 wireRoundRuntime(c);vm.runInContext(save,c);await c.saveRound();assert.deepEqual(receipt.round.course_data[0].roundAwards.awards,awards);
 c.buildRoundAchievements=()=>assert.fail('retry must not recompute awards');
 await c.saveRound();assert.equal(builds,1);assert.deepEqual(JSON.parse(JSON.stringify(shown.awards)),awards);assert.equal(shown.title,'Original round');assert.equal(shown.roundId,12);
 const history=html.slice(html.indexOf('async function openHistoricalRoundAchievements('),html.indexOf('function historicalSafeFileName('));
 c.historicalRoundData=async()=>({rec:{id:12,course_name:'Test',course_data:receipt.round.course_data},reconstructed:r,title:'Changed title'});
 vm.runInContext(history,c);await c.openHistoricalRoundAchievements(12);assert.equal(shown.originalSnapshot,true);assert.equal(shown.title,'Original round');assert.deepEqual(JSON.parse(JSON.stringify(shown.awards)),awards);
 // Old rounds can still be reconstructed and are explicitly labeled as such.
 c.historicalRoundData=async()=>({rec:{id:11,course_name:'Test',course_data:[]},reconstructed:r,title:'Legacy'});
 c.buildRoundAchievements=()=>({...original,title:'Legacy'});
 await c.openHistoricalRoundAchievements(11);assert.equal(shown.originalSnapshot,false);assert.equal(shown.title,'Legacy');
});

test('update and rollover guards block saves; unverified season retains draft until verified',async()=>{
 const r=fixture(['individual8421']);let submitted=0,verified=0;
 const c=context(r,async(path,opts)=>{
  const b=JSON.parse(opts.body);
  if(path==='rpc/fortis_round_command')return {creator_id:'creator'};
  assert.equal(path,'rpc/fortis_save_round');submitted++;
  assert.equal(b.payload.round.season_id,fixtureSeason.id);
  assert.ok(b.payload.scores.every(s=>s.season_id===fixtureSeason.id));
  return {confirmed:true,round_id:12};
 });
 wireRoundRuntime(c);vm.runInContext(save,c);
 c.refreshFortisSeasons=async()=>{verified++;return null;};
 c.fortisUpdateReloading=true;await c.saveRound();assert.equal(verified,0);assert.equal(c.round,r);
 c.fortisUpdateReloading=false;c.seasonRolloverPending=true;await c.saveRound();assert.equal(verified,0);assert.equal(c.round,r);
 c.seasonRolloverPending=false;await c.saveRound();
 assert.equal(verified,1);assert.equal(submitted,0);assert.equal(c.round,r);assert.ok(c.state.save>0);
 assert.match(c.alerts.at(-1),/無法確認目前賽季/);assert.equal(c.roundActionPending,false);
 c.refreshFortisSeasons=async()=>fixtureSeason;await c.saveRound();
 assert.equal(submitted,1);assert.equal(c.round,null);
});
