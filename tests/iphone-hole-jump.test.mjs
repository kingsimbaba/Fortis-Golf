import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const M=require('../scripts/game-modes.js'),V=require('../scripts/vegas.js'),H=require('../scripts/high-low.js');
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const html=read('../index.html');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
const scores=()=>Array.from({length:18},()=>['','','','']);
const plain=x=>JSON.parse(JSON.stringify(x));
for(const games of [['vegas'],['highLow'],['highLowTotal'],M.MODES])test('score-screen buttons jump and return in actual order: '+games.join(', '),()=>{
 const box={innerHTML:''},changes=[];
 const round={id:2027,gameMode:games[0],separateGame:games[0]==='vegas',selectedGames:games,players:['A','B','C','D'],startHoleIndex:17,initialRanks:[1,2,3,4],vegasDraw:[1,2,3,4],matchups:[],scores:scores(),course:Array.from({length:18},()=>({par:4}))};
 const boards={scoreContent:box};
 let allow=false;
 const ctx=vm.createContext({round,roundHole:17,FortisGameModes:M,FortisVegas:V,FortisHighLow:H,adminEscapeHtml:String,individualHtml:()=>'',individualBattleHtml:()=>'',requireRoundEditor:()=>true,confirm:msg=>{changes.push(msg);return allow;},saveActiveRound(){},syncLiveRound(){},document:{getElementById:id=>boards[id]??={innerHTML:''}},renderScore(){ctx.FortisHighLowUI.render();}});
 ctx.window=ctx;
 vm.runInContext(part('function playerPoint(','function eligibleStrokeHoles('),ctx);
 vm.runInContext(part('function vegasLiveScoreboardHtml(','function vegasScoreboardHtml('),ctx);
 vm.runInContext(part('function selectPlayingHole(','function confirmHoleScores('),ctx);
 vm.runInContext(read('../scripts/high-low-ui.js'),ctx);
 const clickHole=num=>{
  ctx.renderScore();
  const match=[...box.innerHTML.matchAll(/onclick="([^"]+)">(\d+)(?: ✓)?<\/button>/g)].find(m=>+m[2]===num);
  assert.ok(match,'visible hole button '+num);
  vm.runInContext(match[1],ctx);
 };
 // Start on 18, skip 1 and play 2 next; cancelling doesn't alter the order.
 round.playingOrder=M.playingOrder(round);
 round.scores[17]=[4,5,4,7];
 clickHole(2);assert.equal(ctx.roundHole,17);assert.equal(changes.length,1);
 allow=true;clickHole(2);assert.equal(ctx.roundHole,1);
 assert.deepEqual(Array.from(round.playingOrder).slice(0,3),[17,1,0]);
 if(games.includes('vegas'))assert.match(box.innerHTML,/本洞配對：<\/b>A \+ D vs C \+ B/);
 round.scores[1]=[4,4,4,4];
 clickHole(1);assert.equal(ctx.roundHole,0);
 assert.deepEqual(Array.from(round.playingOrder).slice(0,3),[17,1,0]);
 round.scores[0]=[5,5,5,5];
 const restored={...round,...M.metadata([{playingOrder:plain(round.playingOrder),gameMode:round.gameMode,selectedGames:games,vegasDraw:[1,2,3,4]}])};
 if(games.includes('vegas')){
  assert.deepEqual(V.calculate(restored).totals,[-2,2,2,-2]);
  const board=ctx.vegasLiveScoreboardHtml(restored,17);
  assert.match(board,/第 2 洞配對：<\/b>A \+ D vs C \+ B/);
  assert.match(board,/<td>18<\/td>[\s\S]*?<td>2<\/td>[\s\S]*?<td>1<\/td>/);
  assert.doesNotMatch(ctx.vegasLiveScoreboardHtml(restored,16),/第 \d+ 洞配對：/);
 }
 for(const mode of games.filter(m=>m.startsWith('highLow')))assert.deepEqual(H.pairing({...restored,gameMode:mode},1).order,[0,2,1,3]);
 if(games.includes('individual8421')){
  const result=ctx.calcFortis(restored);
  assert.deepEqual(Array.from(result.totals),[-2,2,2,-2]);
  assert.deepEqual(Array.from(result.rows[1].team1),[0,3]);
 }
});
