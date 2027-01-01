import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('async function requireVerifiedSeason(){');
const end=html.indexOf('function fortisUpdateBlocked(){',start);
if(start<0||end<0)throw Error('Cannot find production season verification function');
export const fixtureSeason=Object.freeze({id:2027,season_name:'2027賽季',active:true});
// Isolate the browser/network boundary, but execute the real verification guard.
export function wireRoundRuntime(ctx){
 ctx.fortisUpdateReloading=false;
 ctx.seasonRolloverPending=false;
 ctx.setProductionStatus??=()=>{};
 ctx.refreshFortisSeasons??=async()=>fixtureSeason;
 vm.createContext(ctx);
 vm.runInContext(html.slice(start,end),ctx);
 return ctx;
}
