import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{create}=require('../scripts/incremental-sync.js');
test('initial load then edits, additions, deletions, no-change and account isolation',async()=>{
 const c=create();let revision=0,events=[],reads=0,fail=false;
 const data={courses:[{id:1,name:'Old'}],holes:[],course_combos:[],hole_scores:[{id:1,gross_score:4}]};
 const sb=async(path,opts)=>{if(fail)throw Error('offline');const after=JSON.parse(opts.body).after_revision;return {cursor:String(revision),changes:after===null?[]:events.filter(e=>e.rev>+after)};};
 const paged=async q=>{reads++;const t=q.split('?')[0],ids=q.match(/id=in\.\(([^)]+)\)/)?.[1].split(',');return data[t].filter(r=>!ids||ids.includes(String(r.id))).map(r=>({...r}));};
 assert.equal((await c.load('one',sb,paged)).hole_scores[0].gross_score,4);assert.equal(reads,4);
 await c.load('one',sb,paged);assert.equal(reads,4);
 data.hole_scores=[{id:2,gross_score:5}];data.courses[0].name='New';revision=1;events=[{rev:1,table:'hole_scores',id:'1'},{rev:1,table:'hole_scores',id:'2'},{rev:1,table:'courses',id:'1'}];
 const updated=await c.load('one',sb,paged);assert.deepEqual(updated.hole_scores,[{id:2,gross_score:5}]);assert.equal(updated.courses[0].name,'New');assert.equal(reads,6);
 updated.courses.length=0;assert.equal((await c.load('one',sb,paged)).courses.length,1);
 await c.load('two',sb,paged);assert.equal(reads,10);
 fail=true;await c.load('two',sb,paged);assert.equal(reads,14);
 fail=false;await c.load('two',sb,paged);assert.equal(reads,18);
});
