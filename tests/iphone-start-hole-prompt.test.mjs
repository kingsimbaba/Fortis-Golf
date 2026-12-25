import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const wrapper=html.slice(html.indexOf('function startRoundFromSetup(){'),html.indexOf('async function startRound(){'));
test('visible setup has all 18 starting holes and starts using its selection without an extra prompt',()=>{
 assert.match(html,/<button type="button" onclick="startRoundFromSetup\(\)">開始回合<\/button>/);
 const options=html.match(/<select id="roundStartHole">([\s\S]*?)<\/select>/)[1];
 assert.deepEqual([...options.matchAll(/<option value="(\d+)">第 (\d+) 洞<\/option>/g)].map(m=>[+m[1],+m[2]]),Array.from({length:18},(_,i)=>[i,i+1]));
 assert.match(html,/const startHoleIndex = Number\(document.getElementById\('roundStartHole'\).value\)/);
 for(let i=0;i<18;i++){
  const picker={value:String(i)},starts=[];
  const ctx=vm.createContext({roundActionPending:false,startRound:()=>starts.push(picker.value),prompt:()=>assert.fail('unexpected prompt')});
  vm.runInContext(wrapper,ctx);ctx.startRoundFromSetup();assert.deepEqual(starts,[String(i)]);
 }
});
test('pending start prevents creating another round',()=>{
 const ctx=vm.createContext({roundActionPending:true,startRound:()=>assert.fail('duplicate start')});
 vm.runInContext(wrapper,ctx);ctx.startRoundFromSetup();
});
