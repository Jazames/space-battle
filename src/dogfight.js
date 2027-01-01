export const DOGFIGHT_PASS_SECONDS=300;
const preparation=5;
// Use the simulation clock for the lock and display, including pauses.
export const weaponsLocked=(scenario,time)=>scenario==='dogfight'&&time+1e-9<preparation;
export function countdownText({scenario,time,status}){
 if(scenario!=='dogfight'||status!=='active')return '';
 const remaining=preparation-Math.floor(time+1e-9);
 return remaining>0?String(remaining):remaining===0?'FIGHT':'';
}
