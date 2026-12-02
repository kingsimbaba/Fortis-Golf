// Isolated logical restore rehearsal only; never connects to a hosted database.
import fs from 'node:fs';import {PGlite} from '@electric-sql/pglite';import {createRequire} from 'node:module';const require=createRequire(import.meta.url),V=require('../backup-validation.js');
const input=process.argv[2],output=process.argv[3];if(!input||!output)throw Error('Provide backup JSON and report path');
const b=JSON.parse(fs.readFileSync(input,'utf8'));const summary=V.validate(b),d=new PGlite(),checks=[];
const ident=x=>'"'+String(x).replaceAll('"','""')+'"';
const allowed=/^(bigint|integer|smallint|text|uuid|jsonb|json|boolean|date|real|double precision|numeric(?:\(\d+(?:,\d+)?\))?|character varying(?:\(\d+\))?|timestamp(?:\(\d+\))? (?:with|without) time zone|time(?:\(\d+\))? (?:with|without) time zone)(\[\])*$/;
try{
 await d.exec('create schema fortis_private');
 for(const [name,t] of Object.entries(b.tables)){
  if(t.columns.some(c=>!allowed.test(c.type)))throw Error('Unsupported type in '+name);
  const [schema,table]=name.split('.'),target=ident(schema)+'.'+ident(table),cols=t.columns.map(c=>ident(c.name)).join(',');
  await d.exec('create table '+target+'('+t.columns.map(c=>ident(c.name)+' '+c.type).join(',')+')');
  await d.query('insert into '+target+'('+cols+') select '+cols+' from jsonb_populate_recordset(null::'+target+',$1::jsonb)',[t.jsonText]);
  const result=(await d.query('select count(*)::int as count,md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),\'[]\'::jsonb)::text) as hash from '+target+' r')).rows[0];
  if(result.count!==t.count||result.hash!==t.md5)throw Error('Restore verification failed: '+name);
  checks.push({table:name,rows:result.count,verified:true});
 }
 const report={backupCreatedAt:b.createdAt,verifiedAt:new Date().toISOString(),tables:summary.tables,rows:summary.rows,method:'Isolated PostgreSQL-compatible typed logical restore, comparing row counts and canonical data checksums',productionModified:false,limitations:b.excluded,checks};
 fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({tables:summary.tables,rows:summary.rows,verified:true}));
}finally{await d.close();}
