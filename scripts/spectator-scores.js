(function(root){
'use strict';
const TOKEN=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const titles={individual8421:'8421',vegas:'Vegas',highLow:'High-Low',highLowTotal:'High-Low-Total'};
const key='fortisSpectatorLink';
const isToken=value=>typeof value==='string'&&TOKEN.test(value);
const eligible=r=>!r?.tournament&&(r?.selectedGames?.length>1||['vegas','highLow','highLowTotal'].includes(r?.gameMode));
function get(r){
 try{const item=JSON.parse(root.localStorage.getItem(key));return item?.sid===r?.id&&isToken(item?.token)?item.token:null;}catch{return null;}
}
function set(r,token){
 try{if(isToken(token))root.localStorage.setItem(key,JSON.stringify({sid:r.id,token}));else if(get(r))root.localStorage.removeItem(key);}catch{}
}
function snapshot(r,h,calc){
 const modes=root.FortisGameModes;
 return {
  course:[r.courseName,r.combo].filter(Boolean).join(' ').slice(0,200),hole:h+1,
  players:r.players.map((p,i)=>{
   const recorded=r.scores.map(row=>row[i]).filter(v=>Number.isInteger(v)&&v>0);
   return {name:String(p).slice(0,200),gross:recorded.reduce((a,b)=>a+b,0),holes:recorded.length,strokes:Number.isInteger(r.scores[h][i])?r.scores[h][i]:null};
  }),
  games:modes.selected(r).map(mode=>{
   const game=modes.forMode(r,mode),result=modes.result(game,calc);
   return {mode,points:result.totals.map(n=>Number.isFinite(n)?Math.trunc(n):0)};
  })
 };
}
function html(data,escape){
 const rows=(value)=>data.players.map((p,i)=>`<div class="leader-row"><b>${escape(p.name)}</b><div class="score">${escape(value(p,i))}</div></div>`).join('');
 return `<div class="card"><h2>🏌️ 即時戰況 · 第 ${escape(data.hole)} 洞</h2><p>${escape(data.course)}</p><div class="small">唯讀 · ${data.updated_at?'最後更新：'+escape(new Date(data.updated_at).toLocaleTimeString()):''}</div></div><div class="card"><h2>目前總桿</h2>${rows(p=>p.gross+' 桿 · '+p.holes+'/18 洞')}</div>${data.games.filter(g=>Object.hasOwn(titles,g.mode)).map(g=>`<div class="card"><h2>${titles[g.mode]} 點數</h2>${rows((_,i)=>g.points[i]>0?'+'+g.points[i]:g.points[i])}</div>`).join('')}<div class="card"><h2>本洞桿數</h2>${rows(p=>p.strokes??'—')}</div>`;
}
root.FortisSpectator={isToken,eligible,get,set,snapshot,html};
if(typeof module!=='undefined')module.exports=root.FortisSpectator;
})(typeof window==='undefined'?globalThis:window);
