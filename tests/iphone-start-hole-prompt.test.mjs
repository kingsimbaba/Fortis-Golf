import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const wrapper=html.slice(html.indexOf('function startRoundFromSetup(){'),html.indexOf('async function startRound(){'));
const setup=(answer,{valid=true,pending=false}={})=>{
 const picker={value:'9'},prompts=[],alerts=[],starts=[];
 const ctx=vm.createContext({roundActionPending:pending,currentPlayers:()=>['Alpha'],requireFortisPlayerNames:()=>valid,
  document:{getElementById:id=>{assert.equal(id,'roundStartHole');return picker;}},
  prompt:(message,initial)=>{prompts.push({message,initial});return answer;},
  alert:message=>alerts.push(message),startRound:()=>starts.push(picker.value)});
 vm.runInContext(wrapper,ctx);ctx.startRoundFromSetup();return {picker,prompts,alerts,starts};
};
test('the visible Start Round button asks before creating the round',()=>{
 assert.match(html,/<button type="button" onclick="startRoundFromSetup\(\)">開始回合<\/button>/);
 for(let n=1;n<=18;n++){
  const {starts,prompts,alerts}=setup(String(n));
  assert.deepEqual(starts,[String(n-1)]);assert.equal(prompts[0].initial,'10');assert.deepEqual(alerts,[]);
 }
 assert.deepEqual(setup(' １８ ').starts,['17']);
});
test('cancelling or entering an invalid hole does not start or overwrite the selection',()=>{
 assert.deepEqual(setup(null).starts,[]);
 for(const answer of ['','0','19','3.2','1e1','wrong']){
  const {picker,starts,alerts}=setup(answer);
  assert.equal(picker.value,'9');assert.deepEqual(starts,[]);assert.equal(alerts.length,1);
 }
 for(const options of [{valid:false},{pending:true}]){
  const {prompts,starts}=setup('18',options);
  assert.deepEqual(prompts,[]);assert.deepEqual(starts,[]);
 }
});
