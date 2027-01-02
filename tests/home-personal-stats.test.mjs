import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=name=>{
  const start=html.indexOf('function '+name+'(');
  assert.notEqual(start,-1,name);
  const end=html.indexOf('\n}',start);
  assert.notEqual(end,-1,name);
  return html.slice(start,end+2);
};
const make=(db)=>new Function('db','adminEscapeHtml',[
  'activeFortisSeason','completePlayerRoundRows','summaryPlayerRoundGroups','summaryHoleResult','summaryCardTotals','renderDashboardPersonalStats'
].map(source).join('\n')+'\nreturn renderDashboardPersonalStats;')(db,s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'));
const scores=(id,season,player,first,rest,count=18)=>Array.from({length:count},(_,i)=>({round_id:id,season_id:season,player_name:player,hole_number:i+1,par:4,gross_score:i===0?first:rest}));
const row=(markup,label,a,b)=>assert.ok(markup.includes('<th scope="row">'+label+'</th><td>'+a+'</td><td>'+b+'</td>'),label+' '+markup);
test('homepage compares identical stats for active season and lifetime; incomplete rounds and other golfers excluded',()=>{
  const db={seasons:[{id:1,active:false,season_name:'2026賽季'},{id:2,active:true,season_name:'2027賽季'}],scores:[...scores(1,1,'Paul',4,5),...scores(2,2,'Paul',3,4),...scores(3,2,'Paul',3,4,17),...scores(4,2,'Other',3,3)]};
  const render=make(db);
  const markup=render('Paul');
  assert.ok(markup.includes('2027賽季'));assert.ok(markup.includes('進行中'));
  row(markup,'回合數',1,2);
  row(markup,'平均桿數','71.0','80.0');
  row(markup,'最佳桿數',71,71);
  row(markup,'博蒂數',1,1);
  db.seasons=[{id:3,active:true,season_name:'2028賽季'}];
  const next=render('Paul');
  assert.ok(next.includes('2028賽季'));
  row(next,'回合數',0,2);row(next,'平均桿數','—','80.0');row(next,'博蒂數',0,1);
  db.seasons=[];
  const missing=render('Paul');
  assert.ok(missing.includes('賽季尚未確認'));
  row(missing,'回合數','—',2);
  row(missing,'最佳桿數','—',71);
  const empty=render('Unknown');row(empty,'回合數','—',0);row(empty,'平均桿數','—','—');
});
