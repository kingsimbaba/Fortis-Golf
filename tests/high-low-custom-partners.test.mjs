import test from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/game-modes.js';
import '../scripts/high-low.js';
import '../scripts/reliable-save.js';
const G=globalThis.FortisHighLow,M=globalThis.FortisGameModes;
test('custom 666 partners persist and rotate for all permutations',()=>{for(const a of [1,2,3])for(const b of [1,2,3].filter(x=>x!==a)){const partners=G.fixedPartners(a,b);for(const gameMode of ['highLow','highLowTotal']){const r={gameMode,selectedGames:[gameMode],players:['A','B','C','D'],initialRanks:[1,2,3,4],course:Array.from({length:18},()=>({par:4})),scores:Array.from({length:18},()=>[4,4,4,4]),startHoleIndex:9,highLowPairingMethod:'666',highLowPartners:partners,matchups:[]};G.playOrder(r).forEach((h,i)=>assert.deepEqual(G.pairing(r,h).team1,[0,partners[Math.floor(i/6)]]));const saved=globalThis.FortisReliableSave.build(r,null,()=>[],()=>{},M);assert.deepEqual(M.metadata(saved.round.course_data).highLowPartners,partners);assert.deepEqual(saved.snapshots[0].data.highLowPartners,partners);}}assert.throws(()=>G.fixedPartners(1,1));});
