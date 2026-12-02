(function(root){
'use strict';
function create(notify=()=>{}){
 let id=null,revision=0,acked=0,stored=false,error=false,phase='idle',online=true;
 const state=()=>({id,revision,acked,stored,error,phase,online});
 const emit=()=>{notify(state());return state();};
 return {state,local(roundId){if(id!==roundId){id=roundId;revision=0;acked=0;}revision++;stored=true;error=false;phase='draft';emit();return {id,revision};},ticket(){return {id,revision};},ack(t){if(t.id!==id)return;if(t.revision>acked)acked=t.revision;error=false;emit();},fail(t){if(t.id===id&&t.revision>=acked){error=true;emit();}},pending(){phase='pending';emit();},saved(){phase='saved';emit();},network(value){online=value;emit();}};
}
function message(s){if(s.phase==='pending')return '儲存待確認，草稿已保留；請按儲存重試。';if(s.phase==='saved')return '回合已完整儲存';if(!s.stored)return '';if(!s.online)return '離線，草稿已保存在本機';if(s.error)return '同步失敗，草稿已保存在本機';if(s.acked<s.revision)return '已保存在本機，等待同步';return '已同步';}
root.FortisSyncStatus={create,message};if(typeof module!=='undefined')module.exports=root.FortisSyncStatus;
})(typeof window==='undefined'?globalThis:window);
