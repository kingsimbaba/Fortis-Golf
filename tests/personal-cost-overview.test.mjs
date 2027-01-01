import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const P=createRequire(import.meta.url)('../scripts/personal-round-amounts.js');
const report={year:2027,as_of:'2027-02-02',tracking_start_date:'2027-01-01',ytd:{fee_total:'12000',game_total:'1000',cost_total:'11000',cost_average:'5500',record_count:3,cost_count:2},all_time:{fee_total:'12000'}};
const row=(date,fields)=>({fortis_rounds:{played_at:date},...fields});
const rows=[
 row('2026-12-31T15:59:59Z',{green_fee:1000,fortis_amount:10}),
 row('2026-12-31T16:00:00Z',{green_fee:7000,fortis_amount:2000,individual_amount:-500}),
 row('2027-01-31T16:00:00Z',{green_fee:4000,fortis_amount:-1000,other_amount:500}),
 row('2027-02-01T12:00:00Z',{green_fee:1000}),
 row('2027-02-01T13:00:00Z',{green_fee:0,fortis_amount:0}),
 row('2027-02-03T00:00:00Z',{green_fee:1000,fortis_amount:1000})
];
test('monthly and annual stats use Taipei date boundary and omit incomplete net cost',()=>{
 const annual=P.ledgerStats(P.scopedLedger(rows,report,'year'));
 assert.equal(annual.record_count,4);assert.equal(annual.fee_total,'12000.00');assert.equal(annual.game_total,'1000.00');
 assert.equal(annual.cost_count,3);assert.equal(annual.cost_total,'10000.00');assert.equal(annual.cost_average,'3333.33');
 assert.equal(annual.fortis_amount_total,'1000.00');assert.equal(annual.individual_amount_total,'-500.00');assert.equal(annual.other_amount_total,'500.00');
 const monthly=P.ledgerStats(P.scopedLedger(rows,report,'month'));
 assert.equal(monthly.record_count,3);assert.equal(monthly.fee_total,'5000.00');assert.equal(monthly.game_total,'-500.00');assert.equal(monthly.cost_average,'2250.00');
 assert.equal(monthly.individual_amount_total,null);assert.equal(monthly.fortis_amount_count,2);
 assert.deepEqual(P.scopedLedger(rows,report,'all'),P.scopedLedger(rows,report,'year'));
 assert.equal(P.ledgerStats([]).cost_average,null);
});
test('overview defaults to server year totals and exposes period filters and category results',()=>{
 const html=P.overviewHtml(report,'year',rows);
 assert.match(html,/本月/);assert.match(html,/本年度/);assert.match(html,/歷年累計/);
 assert.match(html,/累計果嶺費/);assert.match(html,/平均每場淨成本/);assert.match(html,/5,500/);
 assert.match(html,/個人恩怨/);assert.match(html,/−500/);
 assert.match(P.overviewHtml(report,'month',null,true),/暫時無法讀取/);
 const full=P.reportHtml({...report,recent:[],annual_years:[]});
 assert.ok(full.indexOf('收支總覽')<full.indexOf('最近五場'));
 assert.ok(full.indexOf('收支總覽')<full.indexOf('年度固定費用'));
});
test('ledger paging uses private user filter, date window and increasing round cursor',async()=>{
 const paths=[],ctx={api:async path=>{paths.push(path);return paths.length===1?[{round_id:1}]:paths.length===2?[{round_id:2}]:[];}};
 const result=await P.loadLedger(ctx,'my-user',report,()=>true);
 assert.equal(result.length,2);assert.equal(paths.length,3);
 assert.match(paths[0],/user_id=eq.my-user/);assert.match(paths[0],/fortis_rounds!inner/);
 assert.match(paths[1],/round_id=gt.1/);assert.match(paths[2],/round_id=gt.2/);
 assert.equal(await P.loadLedger(ctx,'my-user',report,()=>false),null);
});
