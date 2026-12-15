// Optional Chromium smoke test. Install playwright-core and @supabase/supabase-js;
// set CHROMIUM_BIN to a working Chromium executable. All requests are intercepted.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,extname,sep} from 'node:path';
import {stat} from 'node:fs/promises';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const origin='http://127.0.0.1:8999';
const all=['individual8421','vegas','highLowTotal','highLow'];
const user={id:'00000000-0000-4000-8000-000000002027',email:'scorer@example.test',aud:'authenticated',role:'authenticated'};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:user.id,exp:1800000000,role:user.role})+'.synthetic';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox']});
try{
for(const [label,selected,first,fixed] of [['Vegas draw',['vegas'],17,false],['All four',all,9,false],['6-6-6',['highLowTotal','highLow'],0,true],['High-Low',['highLow'],6,false],['High-Low-Total',['highLowTotal'],11,false],['8421',['individual8421'],8,false]]){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const course={id:1,course_name:'TEST2027',display_name:'January Course',country:'Taiwan'};
 const holes=Array.from({length:18},(_,i)=>({id:i+1,course_id:1,hole_number:i+1,par:4,handicap_index:i+1,stroke_eligible:true}));
 let receipt,attempts=0,logins=0,starts=0,cancelStart=true,shares=0,spectatorLink=null,declineSharing=true;
 const liveToken=n=>'791fd0df-cd6b-4444-89c0-00000000000'+n;
 const handler=async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.hostname==='cdn.jsdelivr.net'&&path==='/npm/@supabase/supabase-js@2'){
   return route.fulfill({path:resolve(root,'node_modules/@supabase/supabase-js/dist/umd/supabase.js'),contentType:'text/javascript'});
  }
  if(url.origin!==origin)return route.abort();
  if(path==='/api/config')return route.fulfill({json:{supabaseUrl:origin,supabaseAnonKey:'synthetic'}});
  if(path==='/auth/v1/token'){
   logins++; assert.equal(req.postDataJSON().email,user.email);
   return route.fulfill({json:{user,access_token:token,token_type:'bearer',refresh_token:'synthetic',expires_in:2592000,expires_at:1800000000}});
  }
  if(path==='/auth/v1/user')return route.fulfill({json:user});
  if(path.startsWith('/rest/v1/')){
   if(path.endsWith('/fortis_spectator_score')){
    assert.equal(req.headers().authorization,'Bearer synthetic');
    return route.fulfill({json:spectatorLink?.token===req.postDataJSON().link_token?spectatorLink.snapshot:null});
   }
   assert.equal(req.headers().authorization,'Bearer '+token);
   const body=req.postDataJSON();
   if(path.endsWith('/fortis_spectator_publish')){
    if(body.action==='stop'){spectatorLink=null;return route.fulfill({json:{closed:true}});}
    if(body.action==='start'&&!spectatorLink)spectatorLink={token:liveToken(++shares)};
    if(!spectatorLink||body.action==='update'&&body.link_token!==spectatorLink.token)return route.fulfill({json:{token:null}});
    assert.deepEqual(Object.keys(body.snapshot).sort(),['course','games','hole','players']);
    assert.doesNotMatch(JSON.stringify(body.snapshot),/only-for-this-fixture|recorderId|matchups|putts|2027 Vegas draw/);
    spectatorLink.snapshot=body.snapshot;
    return route.fulfill({json:{token:spectatorLink.token}});
   }
   if(path.endsWith('/fortis_round_command')){if(body.action==='start')starts++;return route.fulfill({json:{creator_id:user.id}});}
   if(path.endsWith('/fortis_sync_changes'))return route.fulfill({json:{cursor:'1',changes:[]}});
   if(path.endsWith('/fortis_save_round')){
    attempts++; if(attempts===1){receipt=body;return route.fulfill({status:503,body:'Simulated response loss'});}
    assert.deepEqual(body,receipt);
    spectatorLink=null;
    return route.fulfill({json:{round_id:2027,confirmed:true,already_saved:true}});
   }
   if(receipt&&(path.endsWith('/golf_vegas_rounds')||path.endsWith('/golf_high_low_rounds'))){
    const mode=path.endsWith('/golf_vegas_rounds')?'vegas':url.searchParams.get('game_kind')?.slice(3);
    return route.fulfill({json:receipt.payload.snapshots.filter(s=>s.mode===mode).map(s=>({id:s.id,round_data:s.data}))});
   }
   const fixtures={profiles:[{...user,display_name:'Test Scorer',role:'player',active:true}],courses:[course],holes,players:[]};
   return route.fulfill({json:fixtures[path.split('/').at(-1)]||[]});
  }
  const asset=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!asset.startsWith(root+sep)||!(await stat(asset).catch(()=>null))?.isFile())return route.fulfill({status:404,body:''});
  const contentType=({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(asset)];
  return route.fulfill({path:asset,...(contentType?{contentType}:{})});
 };
 await context.route('**/*',handler);
 const guestContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
 await guestContext.route('**/*',handler);
 const page=await context.newPage();page.setDefaultTimeout(10000);
 const dialogs=[],errors=[];
 page.on('dialog',async d=>{
  dialogs.push(d.message());
  if(d.type()==='prompt'){
   if(cancelStart)await d.dismiss();
   else await d.accept(String(first+1));
  }else if(d.type()==='confirm'&&d.message().startsWith('開啟即時分享')&&declineSharing)await d.dismiss();
  else await d.accept();
 });
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(origin);
 await page.locator('[id="auth電子郵件"]').fill(user.email);
 await page.locator('[id="auth密碼"]').fill('only-for-this-fixture');
 await page.locator('button[onclick="signInUser()"]').click();
 const homeStart=page.locator('button[onclick="openNewRoundFromHome()"]');
 await homeStart.waitFor();
 const submit=page.locator('button[onclick="startRoundFromSetup()"]');
 assert.equal(await submit.count(),1);
 assert.equal(await submit.isVisible(),false,'Start Round must not cover the home screen');
 assert.equal(await submit.evaluate(e=>e.closest('.page')?.id),'setup');
 assert.equal(await page.locator('#setup .setup-start').evaluate(e=>getComputedStyle(e).position),'static');
 await homeStart.click();
 await submit.waitFor();
 const layout=await page.locator('#setup').evaluate(el=>{
  const ids=['individualMatchupCard','gameChoices','playerInputs','roundNote','themeSelector','setupDrivingRanks'];
  return ids.map((id,i)=>i===0||Boolean(el.querySelector('#'+ids[i-1]).compareDocumentPosition(el.querySelector('#'+id))&Node.DOCUMENT_POSITION_FOLLOWING));
 });
 assert.deepEqual(layout,[true,true,true,true,true,true]);
 assert.equal(await page.locator('#setupPlayers .setup-player-options input#roundNote').count(),1);
 assert.equal(await page.locator('#setupPlayers .setup-player-options select#themeSelector').count(),1);
 assert.equal(await page.locator('#setupOrder [data-driving-distance]').count(),4);
 assert.notEqual(await submit.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 await page.locator('#course').selectOption('TEST2027');
 await page.locator('#roundStartHole').selectOption(String((first+1)%18));
 assert.equal(await page.locator('#roundStartHole option').count(),18);
 await page.locator('#gameChoices').locator('..').locator('summary').tap();
 for(const game of all)await page.locator(`[data-game-choice][value=${game}]`).setChecked(selected.includes(game));
 const names=['Alpha','Bravo','Charlie','Delta'];
 assert.deepEqual(await page.locator('#setupDrivingRanks select').evaluateAll(e=>e.map(x=>x.value)),['1','2','3','4']);
 for(const [i,name] of names.entries())await page.locator('#p'+i).fill(name);
 const rankNames=page.locator('#setupDrivingRanks label');
 assert.deepEqual(await rankNames.allTextContents(),names);
 await page.locator('#r0').selectOption('2');
 await page.locator('#r1').selectOption('1');
 await page.locator('#p0').fill('小陳');
 assert.equal(await rankNames.first().textContent(),'小陳');
 assert.deepEqual(await page.locator('#setupDrivingRanks select').evaluateAll(e=>e.map(x=>x.value)),['2','1','3','4']);
 await page.locator('#p0').fill(names[0]);
 await page.locator('#countPar3Strokes').evaluate(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
 assert.equal(await page.locator('#countPar3Strokes option').count(),4);
 await page.locator('#countPar3Strokes').selectOption('taipei');
 const legacy=selected.length===1&&selected.includes('individual8421');
 const vegasDraw=selected.length===1&&selected.includes('vegas');
 if(vegasDraw||fixed){
  if(!(await page.locator('#setupPairing').evaluate(e=>e.open)))await page.locator('#setupPairing summary').tap();
  if(fixed){
   await page.locator('#highLowPairingMethod').selectOption('666');
   await page.locator('#highLowPartnerFirst').selectOption('2');
   await page.locator('#highLowPartnerSecond').selectOption('3');
  }else{
   await page.locator('#vegasPairingMethod').selectOption('draw');
   await page.locator('#vegasTeamA0').selectOption('0');
   await page.locator('#vegasTeamA1').selectOption('3');
  }
 }
 if(!vegasDraw&&!fixed)assert.deepEqual(await page.locator('#setupDrivingRanks select').evaluateAll(e=>e.map(x=>x.value)),['2','1','3','4']);
 else assert.equal(await page.locator('#setupOrder [data-driving-distance]:visible').count(),0);
 await page.locator('#roundNote').evaluate(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
 await page.locator('#roundNote').fill('2027 '+label);
 await submit.tap();
 assert.match(dialogs.at(-1),/從第幾洞開始/);
 assert.equal(await page.evaluate(()=>round),null);
 assert.equal(starts,0);
 cancelStart=false;
 await submit.tap();
 const header=page.locator('#scoreContent .score-hole-header');
 await header.waitFor();
 assert.deepEqual(await page.locator('#scoreContent [data-stroke-player]').allTextContents(),names);
 await page.waitForFunction(()=>window.scrollY===0);
 assert.match(await header.innerText(),new RegExp('第 '+(first+1)+' 洞'));
 assert.equal(await header.getByRole('button',{name:/儲存/}).and(header.locator('button:not([onclick="cancelLiveRound()"])')).count(),1);
 const picker=header.locator('.score-hole-picker');
 assert.equal(await picker.evaluate(el=>el.open),false);
 if(legacy){
  const headings=await page.locator('#scoreContent h2').allTextContents();
  const order=headings.filter(t=>['目前總桿','8421 即時排行榜','本洞實際桿數','個人對戰即時戰況'].includes(t));
  assert.deepEqual(order,['目前總桿','8421 即時排行榜','本洞實際桿數','個人對戰即時戰況']);
  await picker.locator('summary').tap();
  await picker.locator('button').nth((first+2)%18).tap();
  assert.equal(await page.evaluate(()=>roundHole),(first+2)%18);
  assert.deepEqual(errors,[]);
  console.log(label+': PASS (mobile scoring section order and hole picker)');
  await guestContext.close();
  await context.close();
  continue;
 }
 const sections=await page.locator('#scoreContent').evaluate(el=>[...el.children].map(child=>child.id||child.className));
 assert.deepEqual(sections,['card score-hole-header','sharedGrossBoard','highLowBoard','scoreStrokeEntry','individualBattleBoard']);
 assert.deepEqual(await page.locator('#highLowBoard > [data-game-result]').evaluateAll(els=>els.map(el=>el.dataset.gameResult)),selected);
 assert.match(await page.locator('#scoreStrokeEntry > #liveHolePairings').innerText(),/本洞配對/);
 assert.doesNotMatch(await page.locator('#highLowBoard').innerText(),/本洞配對：/);
 const grossPlayers=page.locator('#sharedGrossBoard .grid > div');
 assert.ok(await grossPlayers.evaluateAll(els=>els.every(el=>el.offsetTop===els[0].offsetTop)),'all four cumulative totals share one row on mobile');
 assert.ok(await header.getByRole('button',{name:'儲存回合',exact:true}).evaluate(el=>el.getBoundingClientRect().bottom<window.innerHeight));
 if(process.env.SCORE_SCREENSHOT&&label==='Vegas draw')await page.screenshot({path:process.env.SCORE_SCREENSHOT});
 await page.locator('#highLowScore0').waitFor();
 assert.equal(shares,0,'opening a scorecard must not share it');
 const share=header.getByRole('button',{name:'分享',exact:true});
 await share.tap();assert.equal(shares,0,'declining must not share');
 declineSharing=false;
 await share.tap();
 await header.getByRole('button',{name:'停止分享'}).waitFor();
 assert.equal(shares,1);
 const spectator=await guestContext.newPage();
 await spectator.goto(origin+'/?live='+liveToken(1));
 await spectator.getByRole('heading',{name:/即時戰況/}).waitFor();
 assert.equal(await spectator.locator('#liveViewerContent button,#liveViewerContent input').count(),0);
 for(const mode of selected)await spectator.getByRole('heading',{name:({individual8421:'8421',vegas:'Vegas',highLow:'High-Low',highLowTotal:'High-Low-Total'})[mode]+' 點數',exact:true}).waitFor();
 if(label==='Vegas draw'){
  await page.locator('#highLowScore0').fill('4');
  await spectator.getByText('4 桿 · 1/18 洞',{exact:true}).waitFor();
  await header.getByRole('button',{name:'停止分享'}).tap();
  await spectator.getByRole('heading',{name:/分享已結束/}).waitFor();
  await share.tap();
  await header.getByRole('button',{name:'停止分享'}).waitFor();
  assert.equal(shares,2);
  await spectator.goto(origin+'/?live='+liveToken(2));
  await spectator.getByRole('heading',{name:/即時戰況/}).waitFor();
 }
 const muted=()=>page.evaluate(()=>{playScoreAnimation=()=>Promise.resolve();});
 await muted();
 const order=[first,(first+2)%18,(first+1)%18,...Array.from({length:15},(_,i)=>(first+i+3)%18)];
 for(const [i,h] of order.entries()){
  if(i===1){await picker.locator('summary').tap();await picker.locator(`button[onclick="selectPlayingHole(${h})"]`).tap();}
  assert.equal(await page.evaluate(()=>roundHole),h);
  assert.deepEqual(await page.locator('#scoreContent [data-stroke-player]').allTextContents(),names);
  const strokes=i===0?[4,5,4,7]:i===1?[4,4,4,4]:[4,4,4,5];
  for(const [p,s] of strokes.entries())await page.locator('#highLowScore'+p).fill(String(s));
  if(i===1){
   assert.match(dialogs.at(-1),/跳洞/);
   assert.deepEqual(await page.evaluate(()=>round.playingOrder.slice(0,3)),order.slice(0,3));
   if(selected.includes('vegas'))assert.match(await page.locator('#liveHolePairings').innerText(),/Alpha \+ Delta vs Charlie \+ Bravo/);
   await page.reload();
   await page.locator('#highLowScore0').waitFor();
   assert.equal(await page.evaluate(()=>roundHole),h);
   assert.deepEqual(await page.evaluate(()=>round.scores[roundHole]),strokes);
   await muted();
  }
  if(i===0)await page.getByRole('button',{name:'Alpha 減少推桿'}).tap();
  await page.locator('button[onclick="FortisHighLowUI.next()"]').tap();
 }
 await page.locator('button[onclick="FortisHighLowUI.save()"]').tap();
 await page.waitForFunction(()=>round?.saveEnvelope&&!roundActionPending);
 await page.reload();
 await page.locator('#highLowScore0').waitFor();
 await header.getByRole('button',{name:'重試儲存',exact:true}).tap();
 await page.waitForFunction(()=>round===null);
 await spectator.getByRole('heading',{name:/分享已結束/}).waitFor();
 await guestContext.close();
 await page.locator('#roundAchievementOverlay').getByRole('button',{name:'完成',exact:true}).tap();
 assert.equal(attempts,2);assert.equal(logins,1);assert.equal(starts,1);
 assert.equal(receipt.payload.scores.length,72);
 assert.equal(receipt.payload.scores[first*4].putts,1);
 assert.deepEqual(receipt.payload.round.course_data[0].playingOrder,order);
 assert.deepEqual(receipt.payload.snapshots.map(s=>s.mode),selected.filter(g=>g!=='individual8421'));
 await page.locator('#navHome').tap();
 for(const [mode,title] of [['vegas','Vegas'],['highLowTotal','High-Low-Total'],['highLow','High-Low']])if(selected.includes(mode)){
  await page.getByRole('button',{name:title+' 回合紀錄',exact:true}).tap();
  await page.locator(mode==='vegas'?'#vegasHistory':'#highLowHistory').getByText('2027 '+label,{exact:true}).waitFor();
 }
 assert.deepEqual(errors,[]);
 console.log(label+': PASS (sign-in flow, 18 holes, skip/return, reload, save retry, reopen)');
 await context.close();
}
}finally{await browser.close();}
