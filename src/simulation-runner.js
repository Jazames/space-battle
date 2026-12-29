import {step,snapshot} from './sim.js';
export function createSimulationRunner(){let game=null,generation=null;return message=>{
 if(message.game){game=message.game;generation=message.generation;}
 if(!game||message.generation!==generation)return null;
 game.aiDifficulty=message.difficulty||'medium';step(game,Math.max(0,Math.min(.1,message.dt)),message.inputs||{});
 const guests=Array.isArray(message.includeGuest)?Object.fromEntries(message.includeGuest.map(id=>[id,snapshot(game,id)])):null;
 return {generation,own:snapshot(game),guests,guest:message.includeGuest===true?snapshot(game,'enemy'):null,debug:game.aiDebug,metrics:{projectiles:game.projectiles.length,retired:game.retiredFragments||0,shared:game.sharedGravityFragments||0}};
};}
