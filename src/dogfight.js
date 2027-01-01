import {aboveHorizon} from './celestial-geometry.js';

export const DOGFIGHT_PASS_SECONDS=300;
export function belowHorizon(game,observer,source){
 return game.scenario==='dogfight'&&!aboveHorizon(observer,source,game.environment.radius);
}
const preparation=5;
// Use the simulation clock for the lock and display, including pauses.
export const weaponsLocked=(scenario,time)=>scenario==='dogfight'&&time+1e-9<preparation;
export function countdownText({scenario,time,status}){
 if(scenario!=='dogfight'||status!=='active')return '';
 const remaining=preparation-Math.floor(time+1e-9);
 return remaining>0?String(remaining):remaining===0?'FIGHT':'';
}
