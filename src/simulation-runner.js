import {step,snapshot} from './sim.js';
export function createSimulationRunner({pack=false}={}){let game=null,generation=null;return message=>{
 if(message.game){game=message.game;generation=message.generation;}
 if(!game||message.generation!==generation)return null;
 game.aiDifficulty=message.difficulty||'medium';step(game,Math.max(0,Math.min(.1,message.dt)),message.inputs||{});
 const guests=Array.isArray(message.includeGuest)?Object.fromEntries(message.includeGuest.map(id=>[id,snapshot(game,id,{pack})])):null;
 // History is used for light-delay observations. Preserve the relevant
 // horizon without copying minutes of stale readings on every autosave.
 const checkpoint=message.checkpoint&&game.scenario==='multiplayer'?savePoint(game):undefined;
 return {generation,own:snapshot(game,'player',{pack,replay:!pack}),checkpoint,guests,guest:message.includeGuest===true?snapshot(game,'enemy',{pack}):null,debug:game.aiDebug,metrics:{projectiles:game.projectiles.length,retired:game.retiredFragments||0,shared:game.sharedGravityFragments||0}};
};}

function savePoint(game){
 const radius=Math.max(...game.ships.map(s=>Math.hypot(...s.position)));
 const horizon=2+2*radius/299792458;
 return {...game,history:game.history.filter(frame=>frame.time>=game.time-horizon)};
}
