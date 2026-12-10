import test from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/game-modes.js';
import '../scripts/high-low.js';
const G=globalThis.FortisHighLow;
const base={players:['A','B','C','D'],initialRanks:[1,2,3,4],course:Array.from({length:18},()=>({par:4})),scores:Array.from({length:18},()=>[3,4,5,4]),highLowPairingMethod:'666'};
for(const gameMode of ['highLow','highLowTotal'])test(gameMode+' fixed rotation follows actual playing order',()=>{const r={...base,gameMode,startHoleIndex:9,playingOrder:[12,9,10,11,13,14]};const order=G.playOrder(r);const expected=[[0,1],[0,2],[0,3]];order.forEach((h,i)=>assert.deepEqual(G.pairing(r,h).team1,expected[Math.floor(i/6)]));const result=G.calculate(r);assert.equal(result.totals.reduce((a,b)=>a+b,0),0);assert.equal(result.rows.filter(Boolean).length,18);assert.deepEqual(G.pairing({...r,highLowPairingMethod:undefined},order[0]).team1,[0,3]);assert.equal(G.bonus(2,4),3);assert.equal(G.bonus(2,5),5);});
