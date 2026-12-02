(function(root){
'use strict';
let queue=Promise.resolve();
function protectedRound(r){return r?.securityVersion===1;}
function canEdit(r,user,admin){return !protectedRound(r)||(!r.saveEnvelope&&!r.securityFinished&&(r.recorderId===user||admin));}
function command(sb,action,r,payload={}){return sb('rpc/fortis_round_command',{method:'POST',body:JSON.stringify({action,sid:r.id,payload})});}
async function start(sb,r){const draft={...r,reliableSaveVersion:1};const result=await command(sb,'start',draft,draft);return {...draft,securityVersion:1,recorderId:result.creator_id};}
function sync(sb,r){
 if(!protectedRound(r))return Promise.resolve();
 const snapshot=JSON.parse(JSON.stringify(r));
 const task=queue.catch(()=>{}).then(()=>command(sb,'update',snapshot,snapshot));queue=task;return task;
}
async function finish(sb,r){if(!protectedRound(r))return;await queue;await command(sb,'finish',r);r.securityFinished=true;}
root.FortisRoundSecurity={protectedRound,canEdit,start,sync,finish};
if(typeof module!=='undefined')module.exports=root.FortisRoundSecurity;
})(typeof window==='undefined'?globalThis:window);
