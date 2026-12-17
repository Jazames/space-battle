import {levels} from '../src/ai-behavior.js';
import {performance} from 'node:perf_hooks';
import {createGame,step} from '../src/sim.js';
import {aiObservation} from '../src/ai-observation.js';
import {aiCommand,len,sub} from '../src/flight.js';
import {observedProjectiles} from '../src/sensors.js';
// Decisions receive exactly the own-state whitelist and delayed sensor data used in play.
// World state below is used only to stop the match and report its outcome.
const duration=Number(process.argv.find(v=>v.startsWith('--seconds='))?.split('=')[1])||180;
const dt=.1;
for(const difficulty of levels){
 let seed=94512;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const game=createGame('dogfight'),states=Object.fromEntries(game.ships.map(s=>[s.id,{}]));
 const started=performance.now();let blackouts=0,maxStrain=0,peakHeat=0,minRange=Infinity,maxRange=0;
 while(game.time<duration-1e-8&&game.ships.every(s=>s.hull>0)){
  const inputs={};
  for(const ship of game.ships){
   const o=aiObservation(ship,game.tracks[ship.id],game.time,observedProjectiles(game,ship));
   inputs[ship.id]=aiCommand(o.own,o.track,o.time,{projectiles:o.projectiles,state:states[ship.id],scenario:game.scenario,difficulty});
  }
  step(game,Math.min(dt,duration-game.time),inputs);
  const range=len(sub(game.ships[0].position,game.ships[1].position));minRange=Math.min(minRange,range);maxRange=Math.max(maxRange,range);
  for(const ship of game.ships){peakHeat=Math.max(peakHeat,ship.railgunHeat||0);for(const crew of ship.crew){maxStrain=Math.max(maxStrain,crew.strain);if(crew.blackout>0)blackouts++;}}

 }
 const alive=game.ships.filter(s=>s.hull>0),outcome=alive.length===2?'time-limit':alive.length===0?'draw':alive[0].id+' wins';
 console.log(JSON.stringify({difficulty,simulatedSeconds:Number(game.time.toFixed(2)),wallSeconds:Number(((performance.now()-started)/1000).toFixed(2)),outcome,minRange:Math.round(minRange),maxRange:Math.round(maxRange),finalRange:Math.round(len(sub(game.ships[0].position,game.ships[1].position))),shots:game.ships.reduce((sum,s)=>sum+(s.shotsFired||0),0),blackoutSamples:blackouts,maxStrain,peakHeat,ships:game.ships.map(s=>({id:s.id,hull:s.hull,crew:s.crew.map(c=>({name:c.name,health:c.health}))}))}));
 if(blackouts>0)process.exitCode=1;
}




