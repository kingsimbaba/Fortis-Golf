import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=source.indexOf('function eligibleStrokeHoles(');
const end=source.indexOf('function bonusForScore(',start);
const allocate=Function(source.slice(start,end)+';return eligibleStrokeHoles')();
const course=Array.from({length:18},(_,i)=>({roundHole:i+1,hcp:18-i,par:i<10?4:i<14?5:3,strokeEligible:i<14,individualStrokeRuleVersion:2}));
test('par priority uses stroke index within each par and ignores starting nine',()=>{
 const order=[10,9,8,7,6,5,4,3,2,1,14,13,12,11,18,17,16,15];
 for(const n of [0,1,5,10,12,14,16,18]){
  for(const start of [0,9])assert.deepEqual(allocate(course,n,start,false,'taipei'),order.slice(0,n));
 }
});
test('more than 18 strokes repeats priority',()=>{
 const strokes=allocate(course,20,0,false,'taipei');
 assert.equal(strokes.length,20);
 assert.equal(strokes.filter(h=>h===10).length,2);
 assert.equal(strokes.filter(h=>h===9).length,2);
 assert.equal(strokes.filter(h=>h===18).length,1);
});
test('other modes keep existing allocation',()=>{
 assert.equal(allocate(course,18,0,false).length,18);
 assert.deepEqual(allocate(course,3,0,true),[18,17,16]);
});
test('new label and scoring integration',()=>{
 assert.ok(source.includes('<option value="taipei">先讓4桿再讓5桿最後讓3桿洞</option>'));
 assert.ok(source.includes('r.individualBattleMode==="scorecard",r.individualBattleMode)'));
 assert.ok(source.includes('strokeHoles.filter(n=>Number(n)===h+1).length'));
});
