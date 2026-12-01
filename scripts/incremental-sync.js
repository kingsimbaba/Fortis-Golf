(function(root){
'use strict';
const queries={courses:'courses?select=*&order=id',holes:'holes?select=*&order=course_id,hole_number',course_combos:'course_combos?select=*&order=id',hole_scores:'hole_scores?select=*&order=round_id.desc,hole_number'};
function create(){
 let owner=null,cursor=null,cache=null,pending=null;
 const rpc=(sb,after)=>sb('rpc/fortis_sync_changes',{method:'POST',body:JSON.stringify({after_revision:after})});
 async function run(user,sb,paged){
  if(owner!==user){owner=user;cursor=null;cache=null;}
  try{
   let next=cache?Object.fromEntries(Object.entries(cache).map(([t,rows])=>[t,[...rows]])):null;
   let mark=cursor;
   if(!next){mark=(await rpc(sb,null)).cursor;next={};for(const [t,q] of Object.entries(queries))next[t]=await paged(q);}
   for(let page=0;page<100;page++){
    const delta=await rpc(sb,mark);
    if(!/^\d+$/.test(delta.cursor)||!Array.isArray(delta.changes))throw Error('Invalid sync response');
    for(const t of Object.keys(queries)){
     const ids=[...new Set(delta.changes.filter(c=>c.table===t).map(c=>String(c.id)))];
     if(ids.some(id=>!/^\d+$/.test(id)))throw Error('Invalid row identifier');
     if(!ids.length)continue;
     const updates=[];for(let i=0;i<ids.length;i+=100)updates.push(...await paged(`${t}?select=*&id=in.(${ids.slice(i,i+100).join(',')})&order=id`));
     const changed=new Set(ids);next[t]=next[t].filter(r=>!changed.has(String(r.id))).concat(updates);
    }
    mark=delta.cursor;
    if(delta.changes.length<500){next.courses.sort((a,b)=>a.id-b.id);next.course_combos.sort((a,b)=>a.id-b.id);next.holes.sort((a,b)=>a.course_id-b.course_id||a.hole_number-b.hole_number);next.hole_scores.sort((a,b)=>b.round_id-a.round_id||a.hole_number-b.hole_number);cache=next;cursor=mark;return Object.fromEntries(Object.entries(next).map(([t,rows])=>[t,[...rows]]));}
   }
   throw Error('Sync backlog');
  }catch{
   // Do not mark failed deltas consumed. A full read also handles older servers.
   cache=null;cursor=null;const full={};for(const [t,q] of Object.entries(queries))full[t]=await paged(q);return full;
  }
 }
 return {load(user,sb,paged){if(pending)return pending.then(()=>this.load(user,sb,paged));pending=run(user,sb,paged).finally(()=>{pending=null;});return pending;}};
}
root.FortisIncrementalSync={create};
if(typeof module!=='undefined')module.exports=root.FortisIncrementalSync;
})(typeof window==='undefined'?globalThis:window);
