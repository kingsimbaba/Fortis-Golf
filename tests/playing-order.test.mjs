import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),M=require('../scripts/game-modes.js'),H=require('../scripts/high-low.js'),V=require('../scripts/vegas.js');
const fixture=()=>({players:['A','B','C','D'],initialRanks:[1,2,3,4],vegasDraw:[1,2,3,4],startHoleIndex:0,playingOrder:[0,1,5,6,2],course:Array.from({length:18},()=>({par:4})),scores:Array.from({length:18},()=>['','','',''])});
test('all four games follow 1,2,6,7,3 and preserve numbered rows and saved metadata',()=>{
 const r=fixture();for(const h of r.playingOrder)r.scores[h]=[3,5,4,4];
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const calc=html.slice(html.indexOf('function playerPoint('),html.indexOf('function eligibleStrokeHoles('));
 const ctx={FortisGameModes:M};vm.createContext(ctx);vm.runInContext(calc,ctx);
 const f=ctx.calcFortis(r);assert.equal(f.rows[5].team1.join(','),'0,1');
 for(const mode of ['highLow','highLowTotal']){r.gameMode=mode;assert.deepEqual(H.pairing(r,5).team1,[0,1]);assert.ok(H.calculate(r).rows[2]);}
 assert.deepEqual(V.pairing(r,5).team1,[0,1]);assert.ok(V.calculate(r).rows[2]);
 assert.deepEqual(M.metadata([{playingOrder:r.playingOrder}]).playingOrder,r.playingOrder);
 const old=fixture();delete old.playingOrder;old.startHoleIndex=9;assert.equal(M.playingOrder(old)[0],9);
 assert.equal(new Set(M.playingOrder(r)).size,18);
});
