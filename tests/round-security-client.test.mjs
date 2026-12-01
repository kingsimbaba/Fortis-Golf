import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';const require=createRequire(import.meta.url),S=require('../scripts/round-security.js');
test('new recorder assignment, serialized snapshots, lock and legacy behavior',async()=>{
 const calls=[];const sb=async(path,opts)=>{const b=JSON.parse(opts.body);calls.push(b);return {creator_id:'creator',status:'draft'};};
 const r=await S.start(sb,{id:12,scores:[[4]],gameMode:'individual8421'});
 assert.equal(r.recorderId,'creator');assert.ok(S.canEdit(r,'creator',false));assert.ok(!S.canEdit(r,'other',false));assert.ok(S.canEdit(r,'admin',true));
 const a=S.sync(sb,r);r.scores[0][0]=3;const b=S.sync(sb,r);await Promise.all([a,b]);assert.equal(calls[1].payload.scores[0][0],4);assert.equal(calls[2].payload.scores[0][0],3);
 await S.finish(sb,r);assert.equal(calls.at(-1).action,'finish');assert.ok(!S.canEdit(r,'creator',false));
 const legacy={id:9};assert.ok(S.canEdit(legacy,'other',false));const n=calls.length;await S.sync(sb,legacy);await S.finish(sb,legacy);assert.equal(calls.length,n);
});
