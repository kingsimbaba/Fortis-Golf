(function(root){
'use strict';
// Preserve existing gross/putt/classification and battle calculations verbatim.
function build(round,season,calcIndividual,nextGive,modes,roundAwards){
 const activeSeason=season,completedRound=JSON.parse(JSON.stringify(round));
 let lastPlayedHole=-1;for(let h=0;h<18;h++)if(round.scores[h].some(x=>x!==''))lastPlayedHole=h;
 if(lastPlayedHole<0)throw Error('No scores entered yet.');
 const persistedCourseData=round.course.map(h=>({...h,...(round.playingOrder?{playingOrder:round.playingOrder}:{}),larryMode:round.larryMode===true,...(round.individualBonusVersion===2?{individualBattleMode:round.individualBattleMode,individualBonusVersion:2}:{}),...(round.selectedGames||round.separateGame||['highLowTotal','highLow'].includes(round.gameMode)?{gameMode:round.gameMode,separateGame:round.separateGame===true,vegasDraw:round.vegasDraw,vegasPairingMethod:round.vegasPairingMethod,...(round.highLowPairingMethod?{highLowPairingMethod:round.highLowPairingMethod,...(round.highLowPartners?{highLowPartners:round.highLowPartners}:{})}:{}),...(round.selectedGames?{selectedGames:round.selectedGames}:{})}:{} )}));
 if(roundAwards&&persistedCourseData.length)persistedCourseData[0].roundAwards=roundAwards;
 const record={round_name:round.note,course_name:round.courseName,course_combo:round.combo,played_at:new Date().toISOString(),season_id:activeSeason?.id||null,players:round.players,initial_ranks:round.initialRanks,matchups:round.matchups,course_data:persistedCourseData,start_hole_index:round.startHoleIndex||0};
 const scores=[];
 for(let h=0;h<=lastPlayedHole;h++)for(let i=0;i<round.players.length;i++){
  if(round.players.length===1&&round.scores[h][i]==='')continue;
  const hole=round.course[h];let gross=round.scores[h][i]===''?hole.par:+round.scores[h][i],diff=gross-hole.par,scoreType='';
  if(hole.par===3&&gross===1)scoreType='一桿進洞';else if(diff<=-3)scoreType='信天翁';else if(diff===-2)scoreType='老鷹';else if(diff===-1)scoreType='博蒂';else if(diff===0)scoreType='標準桿';else if(diff===1)scoreType='柏忌';else if(diff===2)scoreType='雙柏忌';else if(diff===3)scoreType='三柏忌';else scoreType='+'+diff;
  const putts=Number.isInteger(+round.putts?.[h]?.[i])?Math.max(0,Math.min(9,+round.putts[h][i])):2;
  scores.push({season_id:activeSeason?.id||null,player_name:round.players[i],hole_number:h+1,gross_score:gross,putts,par:hole.par,handicap_index:hole.hcp,course_hole:hole.display,course_label:round.courseName,score_type:scoreType});
 }
 const battles=calcIndividual(round).filter(r=>!r.skipped).map(r=>{const n=nextGive(r);return {id:r.id||null,next:{giver:n.giver,receiver:n.receiver,holes_given:n.strokes},history:{giver:r.giver,receiver:r.receiver,before_holes:r.strokes,after_holes:n.strokes,result_holes:r.giver===r.a?r.totalResult:-r.totalResult,course:round.courseName+(round.combo?' '+round.combo:'')}};});
 const snapshots=modes.selected(round).filter(m=>['vegas','highLowTotal','highLow'].includes(m)).map(mode=>({mode,id:'session:'+round.id+':'+mode,data:completedRound.selectedGames?modes.forMode(completedRound,mode):completedRound}));
 return JSON.parse(JSON.stringify({round:record,scores,battles,snapshots}));
}
async function submit(sb,round){
 const result=await sb('rpc/fortis_save_round',{method:'POST',body:JSON.stringify({sid:round.id,payload:round.saveEnvelope})});
 if(result?.confirmed!==true||!Number.isSafeInteger(Number(result.round_id))||Number(result.round_id)<1)throw Error('尚未收到完整儲存確認，請重試。');
 return Number(result.round_id);
}
root.FortisReliableSave={build,submit};if(typeof module!=='undefined')module.exports=root.FortisReliableSave;
})(typeof window==='undefined'?globalThis:window);
