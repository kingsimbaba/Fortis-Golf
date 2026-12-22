(function(root){
'use strict';
let generation=0;
function clearMemory(){generation++;const box=document.getElementById('highLowHistory');if(box)box.innerHTML='';}
const G=()=>root.FortisHighLow;
const title=r=>root.FortisGameModes.title(r);
const battles=r=>typeof individualBattleHtml==='function'?individualBattleHtml(r):'';
const gross=r=>root.FortisGameModes.gross(r,esc);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sign=n=>n>0?'+'+n:String(n);
function setup(){
 const modes=root.FortisGameModes.choices(document),standalone=modes.some(m=>G().isMode(m)||m==='vegas');
 document.getElementById('gameMode').value=modes[0]||'individual8421';
 document.getElementById('vegasDrawSetup').hidden=!modes.includes('vegas');
 document.getElementById('individualMatchupCard').hidden=false;
 const count=document.getElementById('playerCount');
 if(standalone&&count.value!=='4'){count.value='4';makePlayers();renderMatchups();}
 for(const id of ['useIndividualMatchups','countPar3Strokes','enableCrossGroup']){const e=document.getElementById(id);if(e){e.disabled=count.value==='1'||(standalone&&id==='enableCrossGroup');if(standalone&&id==='enableCrossGroup')e.checked=false;}}
 count.disabled=standalone;
 pairingSetup();
}
function pairingSetup(){
 const selected=root.FortisGameModes.choices(document),vegas=selected.includes('vegas');
 const methodSelect=document.getElementById('vegasPairingMethod'),soloVegas=vegas&&selected.length===1;
 if(!soloVegas&&methodSelect)methodSelect.value='distance';
 const method=methodSelect?.value||'distance',drawing=soloVegas&&method==='draw';
 const toggle=(id,hidden)=>{const e=document.getElementById(id);if(e)e.hidden=hidden;};
 toggle('vegasDrawSetup',!soloVegas);toggle('vegasPairingChoice',!soloVegas);toggle('vegasManualPairing',!drawing);toggle('vegasDistanceNote',drawing);
 const fixedOnly=selected.length>0&&selected.every(m=>G().isMode(m))&&document.getElementById('highLowPairingMethod')?.value==='666';
 document.querySelectorAll('[data-driving-distance]').forEach(e=>{e.hidden=drawing||fixedOnly;});
 const heading=document.getElementById('playerSetupHeading');if(heading)heading.textContent=(drawing||fixedOnly)?'球員':'球員 + 第一洞開球距離';
 const names=[0,1,2,3].map(i=>document.getElementById('p'+i)?.value?.trim()||'球員 '+(i+1));
 names.forEach((name,i)=>{const label=document.getElementById('rankName'+i);if(label)label.textContent=name;});
 for(const id of ['vegasTeamA0','vegasTeamA1']){const select=document.getElementById(id);if(!select)continue;const value=select.value||'';select.innerHTML='<option value="">請選擇球員</option>'+names.map((name,i)=>`<option value="${i}">${esc(name)}</option>`).join('');select.value=value;}
 const hl=selected.some(m=>G().isMode(m)),hlMethod=document.getElementById('highLowPairingMethod');
 toggle('highLowPairingSetup',!hl);if(!hl&&hlMethod)hlMethod.value='distance';
 const fixed=hl&&hlMethod?.value==='666';toggle('highLowFixedPartners',!fixed);
 const anchor=document.getElementById('p0')?.value?.trim()||'第一位球員';
 for(const [id,stage] of [['highLowPartnerFirstLabel','前六洞'],['highLowPartnerSecondLabel','中六洞']]){const label=document.getElementById(id);if(label)label.textContent=stage+'：'+anchor+' 的搭檔';}
 const first=document.getElementById('highLowPartnerFirst'),second=document.getElementById('highLowPartnerSecond');
 let partners=[1,2,3];
 if(fixed&&first&&second){
  const a=[1,2,3].includes(Number(first.value))?Number(first.value):1;
  const remaining=[1,2,3].filter(i=>i!==a),b=remaining.includes(Number(second.value))?Number(second.value):remaining[0];
  first.innerHTML=[1,2,3].map(i=>`<option value="${i}">${esc(names[i])}</option>`).join('');first.value=String(a);
  second.innerHTML=remaining.map(i=>`<option value="${i}">${esc(names[i])}</option>`).join('');second.value=String(b);
  partners=G().fixedPartners(a,b);
 }
 const preview=document.getElementById('highLowPairingPreview');if(preview)preview.textContent=fixed?partners.map((p,i)=>`${i*6+1}–${i*6+6}：${names[0]} + ${names[p]} vs ${[1,2,3].filter(j=>j!==p).map(j=>names[j]).join(' + ')}`).join('；'):'';
 const a=[document.getElementById('vegasTeamA0')?.value,document.getElementById('vegasTeamA1')?.value],teamB=document.getElementById('vegasTeamB');
 if(teamB)teamB.textContent=a.every(v=>v!==''&&v!=null)&&a[0]!==a[1]?'第二隊：'+names.filter((_,i)=>!a.includes(String(i))).join(' + '):'第二隊：選好第一隊後顯示';
}
function board(r,h,part='all'){
 if(r.gameMode==='individual8421'){
  const c=calcFortis(r),row=c.rows[h],names=t=>t.map(i=>esc(r.players[i])).join(' + ');
  const pairing=row?`<p><b>本洞配對：</b>${names(row.team1)} vs ${names(row.team2)}</p>`:'';
  if(part==='pairing')return pairing;
  return `<h2>8421 點數</h2><div class="grid">${r.players.map((p,i)=>`<div><b>${esc(p)}</b><div class="score">${sign(c.totals[i])}</div></div>`).join('')}</div>${part==='all'?pairing:''}`;
 }
 if(r.gameMode==='vegas')return vegasLiveScoreboardHtml(r,h,part);
 const result=G().calculate(r),pair=G().pairing(r,h),row=result.rows[h];
 const names=team=>team.map(i=>esc(r.players[i])).join(' + ');
 const pairs=p=>names(p.team1)+' vs '+names(p.team2);
 const holes=G().playOrder(r),position=holes.indexOf(h),next=position<17?G().pairing(r,holes[position+1]):null;
 const pairing=`<p><b>本洞配對：</b>${pair?pairs(pair):'請先完成之前各洞四人的桿數'}</p>
 ${position<17?`<p><b>下一洞（${holes[position+1]+1}）配對：</b>${next?pairs(next):'本洞完成後顯示'}</p>`:''}`;
 if(part==='pairing')return pairing;
 const total= r.gameMode==='highLowTotal',fixed=r.highLowPairingMethod==='666';
 const segments=Array.from({length:3},()=>[0,0,0,0]);if(fixed)holes.forEach((hole,i)=>{const v=result.rows[hole];if(v){v.team1.forEach(p=>segments[Math.floor(i/6)][p]+=v.points);v.team2.forEach(p=>segments[Math.floor(i/6)][p]-=v.points);}});
 const segmentHtml=fixed?`<p><b>6-6-6（每六洞換搭檔）</b> · 第 ${Math.floor(position/6)+1} 階段</p><div class="scroll"><table><tr><th>球員</th><th>前六洞</th><th>中六洞</th><th>後六洞</th><th>總分</th></tr>${r.players.map((name,i)=>`<tr><td>${esc(name)}</td>${segments.map(a=>`<td>${sign(a[i])}</td>`).join('')}<td>${sign(result.totals[i])}</td></tr>`).join('')}</table></div>`:'';
 return `<h2>${G().title(r.gameMode)} 點數</h2><p class="small">獨立玩法 · 實際桿數 · 隊伍點數與個人對戰分開計算</p>
 <div class="grid">${r.players.map((name,i)=>`<div><b>${esc(name)}</b><div class="score">${sign(result.totals[i])}</div><span class="small">${r.scores.reduce((s,row)=>s+(Number.isInteger(row[i])?row[i]:0),0)} 桿 · ${r.scores.filter(row=>Number.isInteger(row[i])).length}/18 洞</span></div>`).join('')}</div>
 ${segmentHtml}${part==='all'?pairing:''}
 ${row?`<p>${names(row.team1)}：Low ${sign(row.low)} · High ${sign(row.high)}${total?' · Total '+sign(row.total):''} · 淨獎勵 ${sign(row.bonuses)} = 每人 ${sign(row.points)}<br>${names(row.team2)}：每人 ${sign(-row.points)}</p>`:'<p>完成本洞及之前各洞四人的桿數後計算。</p>'}
 <details><summary>規則與逐洞明細</summary><p>${fixed?'依開賽前指定的搭檔，每六洞依實際打球順序輪替。':'第一個打的洞依開球距離順序 1+4 對 2+3；之後依前洞桿數低到高排序，同桿保留前次順序。'}Low、High${total?'、Total':''} 各 1 點，平手 0 點。Birdie +1、Eagle +3、Albatross（含更低桿）+5；雙方逐人獎勵相減，隊友獎勵可疊加。</p>
 <div class="scroll"><table><thead><tr><th>洞</th><th>配對</th><th>Low</th><th>High</th>${total?'<th>Total</th>':''}<th>淨獎勵</th><th>第一隊每人</th></tr></thead><tbody>${holes.map(i=>{const v=result.rows[i];return `<tr><td>${i+1}</td><td>${v?pairs(v)+' · '+v.a.join('/')+' vs '+v.b.join('/'):'待完成'}</td><td>${v?sign(v.low):'—'}</td><td>${v?sign(v.high):'—'}</td>${total?'<td>'+(v?sign(v.total):'—')+'</td>':''}<td>${v?sign(v.bonuses):'—'}</td><td>${v?sign(v.points):'—'}</td></tr>`;}).join('')}</tbody></table></div></details>`;
}
function allBoards(r,h,part='all'){return root.FortisGameModes.selected(r).map(mode=>`<section class="card" data-game-result="${mode}">${board(root.FortisGameModes.forMode(r,mode),h,part)}</section>`).join('');}
function pairings(r,h){
 const modes=root.FortisGameModes.selected(r);
 return modes.map(mode=>{
  const game=root.FortisGameModes.forMode(r,mode),html=board(game,h,'pairing');
  return html?`<div class="live-hole-pairing">${modes.length>1?`<h4>${esc(title(game))}</h4>`:''}${html}</div>`:'';
 }).join('');
}
function render(){
 const share=typeof FortisSpectator!=='undefined'&&FortisSpectator.eligible(round),linked=share&&FortisSpectator.get(round);
 const h=roundHole,r=round,gameTitle=root.FortisGameModes.selected(r).map(m=>title({gameMode:m})).join(' + '),holes=G().playOrder(r),p=holes.indexOf(h);
 if(!Array.isArray(r.putts))r.putts=Array.from({length:18},()=>Array(r.players.length).fill(2));
 document.getElementById('scoreContent').innerHTML=`<div class="card score-hole-header"><div class="live-score-header-row"><div><h2>第 ${h+1} 洞 · Par ${r.course[h].par} · HCP ${esc(r.course[h].hcp??"—")}</h2><div class="small">${esc(gameTitle)}</div></div><div class="live-score-actions">${share?`<button class="btn2" onclick="toggleSpectatorShare()">分享</button>${linked?`<button class="btn2" onclick="toggleSpectatorShare(true)">停止分享</button>`:''}`:''}</div></div><div class="small">${[r.courseName,r.combo,r.note].filter(Boolean).map(esc).join(' · ')}</div><details class="score-hole-picker"><summary>選擇球洞</summary><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${holes.map(i=>`<button class="btn2" style="${i===h?'outline:2px solid #38a169;':''}" onclick="selectPlayingHole(${i})">${i+1}${r.scores[i].every(Number.isInteger)?' ✓':''}</button>`).join('')}</div></details></div>
 <section id="sharedGrossBoard">${gross(r)}</section><div class="card" id="scoreStrokeEntry"><div id="liveHolePairings">${pairings(r,h)}</div><h3>本洞實際桿數</h3>${r.players.map((name,i)=>`<div class="multi-score-player"><label data-stroke-player for="highLowScore${i}">${esc(name)}</label><div style="display:flex;align-items:center;gap:8px"><button class="btn2" style="width:auto" aria-label="${esc(name)} 減一桿" onclick="FortisHighLowUI.adjust(${h},${i},-1)">−</button><input data-high-low-score id="highLowScore${i}" type="number" inputmode="numeric" min="1" max="999" step="1" required placeholder="${r.course[h].par}" value="${r.scores[h][i]}" oninput="FortisHighLowUI.score(${h},${i},this)"><button class="btn2" style="width:auto" aria-label="${esc(name)} 加一桿" onclick="FortisHighLowUI.adjust(${h},${i},1)">＋</button></div><div class="small">推桿 <button class="btn2" style="width:auto" aria-label="${esc(name)} 減少推桿" onclick="changePutts(${h},${i},-1)">−</button><b>${r.putts[h][i]}</b><button class="btn2" style="width:auto" aria-label="${esc(name)} 增加推桿" onclick="changePutts(${h},${i},1)">＋</button></div></div>`).join('')}
 <button onclick="FortisHighLowUI.next()">${p===17?'查看完成結果':'確認本洞並前往下一洞'}</button><p class="small">空白不會自動補標準桿；完成四人桿數後再前往下一洞。</p></div><details class="card score-disclosure"><summary>各遊戲輸贏</summary><section id="highLowBoard">${allBoards(r,h,'scores')}</section></details><details class="card score-disclosure"><summary>個人對戰</summary><section id="individualBattleBoard">${battles(r)}</section></details><div class="card score-round-actions"><button class="btn2" onclick="FortisHighLowUI.save()">${r.saveEnvelope?'重試儲存':'儲存回合'}</button><button class="btn2" onclick="cancelLiveRound()">取消回合</button></div>`;
}
function adjust(h,i,delta){
 if(typeof requireRoundEditor==='function'&&!requireRoundEditor())return;
 if(roundActionPending||!round)return;
 if(round.vegasFortisRoundId){alert('總桿與個人對戰已儲存，請再次按儲存以完成玩法紀錄。');return;}
 const current=round.scores[h][i];round.scores[h][i]=Math.max(1,Math.min(999,(current===''?round.course[h].par:current)+delta));saveActiveRound();if(typeof syncLiveRound==='function')syncLiveRound();render();
}
function score(h,i,input){
 if(typeof requireRoundEditor==='function'&&!requireRoundEditor())return;
 if(roundActionPending||!round)return;
 if(round.vegasFortisRoundId){input.value=round.scores[h][i];alert('總桿與個人對戰已儲存，請再次按儲存以完成玩法紀錄。');return;}
 const v=input.value===''?'':Number(input.value);
 if(v!==''&&(!Number.isInteger(v)||v<1||v>999)){input.setCustomValidity('請輸入 1–999 的整數桿數');input.reportValidity();return;}
 input.setCustomValidity('');round.scores[h][i]=v;saveActiveRound();if(typeof syncLiveRound==='function')syncLiveRound();document.getElementById('sharedGrossBoard').innerHTML=gross(round);document.getElementById('highLowBoard').innerHTML=allBoards(round,roundHole,'scores');const pairingBox=document.getElementById('liveHolePairings');if(pairingBox)pairingBox.innerHTML=pairings(round,roundHole);document.getElementById('individualBattleBoard').innerHTML=battles(round);
}
function inputsValid(){return [...document.querySelectorAll('[data-high-low-score]')].every(e=>e.reportValidity());}
async function next(){
 if(typeof requireRoundEditor==='function'&&!requireRoundEditor())return;
 if(roundActionPending||!round||scoreAnimationPlaying)return;
 if(round.vegasFortisRoundId){alert('總桿與個人對戰已儲存，請再次按儲存以完成玩法紀錄。');return;}
 if(round.tournament?.locked){alert('賽事已結算並鎖定。');return;}
 if(!inputsValid()||!round.scores[roundHole].every(Number.isInteger)){alert('請先完成本洞四位球員的桿數。');return;}
 const activeRound=round,h=roundHole,holes=G().playOrder(round),p=holes.indexOf(h),par=round.course[h].par;
 const results=round.players.map((player,i)=>({player,score:+round.scores[h][i],diff:+round.scores[h][i]-par}));
 const goodScores=results.filter(r=>r.diff<0);
 // Match the existing 8421 gross-score selection, independent of game points or handicaps.
 const animationResult=goodScores.length?goodScores.sort((a,b)=>a.score-b.score)[0]:results.sort((a,b)=>b.score-a.score)[0];
 scoreAnimationPlaying=true;
 try{
  const completion=playScoreAnimation(animationResult);
  saveActiveRound();if(typeof syncLiveRound==='function')syncLiveRound();
  if(completion)await completion;else await new Promise(resolve=>setTimeout(resolve,2200));
  if(round!==activeRound)return;
  if(p<17)roundHole=holes[p+1];else alert('本洞已完成；請按儲存回合，保存本玩法的結果。');
  saveActiveRound();if(typeof syncLiveRound==='function')syncLiveRound();render();
 }catch(e){alert('動畫播放失敗，桿數已保留，請再次確認本洞。');}finally{scoreAnimationPlaying=false;}
}
async function save(){
 if(roundActionPending||!round)return;
 if(!inputsValid())return;
 await saveRound();
}
async function history(mode){
 if(!G().isMode(mode))return;const accessGeneration=generation;
 try{
  const rows=await loadPaged('golf_high_low_rounds?select=*&game_kind=eq.'+mode+'&order=created_at.desc,id');
  if(accessGeneration!==generation)return;
  document.getElementById('highLowHistory').innerHTML=`<h2>${G().title(mode)} 回合紀錄</h2>`+(rows.map(rec=>`<div class="card"><h3>${esc(rec.round_data.note||G().title(mode))}</h3><p>${esc(rec.round_data.created)} · ${esc(rec.round_data.courseName)} ${esc(rec.round_data.combo||'')}</p>${gross(rec.round_data)}${board(rec.round_data,G().playOrder(rec.round_data).at(-1))}${battles(rec.round_data)}</div>`).join('')||'<p>尚無此玩法的已儲存回合。</p>');
 }catch(e){alert('無法讀取回合紀錄：'+e.message);}
}
root.FortisHighLowUI={setup,pairingSetup,board,allBoards,render,adjust,score,next,save,history,clearMemory};
})(window);
