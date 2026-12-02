(function(root){
'use strict';
const KINDS=['login_failed','session_expired','save_unconfirmed','sync_failed','runtime_error'];
function create({send,ready,version,now=()=>Date.now()}){
 const queue=[],last=new Map();let busy=false;
 async function flush(){if(busy||!ready())return;busy=true;try{while(queue.length&&ready()){try{await send(queue[0]);queue.shift();}catch{break;}}}finally{busy=false;}}
 function report(kind,status=0){if(!KINDS.includes(kind))return;const code=Number.isInteger(status)&&(status===0||(status>=100&&status<=599))?status:0;const key=kind+':'+code,time=now();if(last.has(key)&&time-last.get(key)<60000)return;last.set(key,time);if(queue.length===20)queue.shift();queue.push({kind,http_status:code,app_version:/^[0-9.]{1,32}$/.test(version)?version:'0',occurred_at:new Date(time).toISOString()});void flush();}
 return {report,flush};
}
root.FortisErrorMonitor={create};if(typeof module!=='undefined')module.exports=root.FortisErrorMonitor;
})(typeof window==='undefined'?globalThis:window);
