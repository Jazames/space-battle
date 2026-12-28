import test from 'node:test';import assert from 'node:assert/strict';
import {createGame} from '../src/sim.js';import {aiObservation} from '../src/ai-observation.js';import {aiCommand} from '../src/flight.js';
const setup=()=>{const g=createGame(),o=aiObservation(g.ships[1],g.tracks.enemy,0);return o;};
test('AI protects heat margin and resumes after cooling',()=>{const o=setup(),state={};o.own.railgunHeat=76;assert.equal(aiCommand(o.own,o.track,0,{state}).fire,false);assert.equal(state.cooling,true);o.own.railgunHeat=40;aiCommand(o.own,o.track,1,{state});assert.equal(state.cooling,true);o.own.railgunHeat=25;aiCommand(o.own,o.track,2,{state});assert.equal(state.cooling,false);});
test('AI prioritizes sensor-known inbound missile with fine point defense',()=>{const o=setup(),p={id:42,owner:'player',kind:'missile',position:o.own.position.map((v,i)=>v+(i===0?10000:0)),velocity:o.own.velocity.map((v,i)=>v-(i===0?1000:0))};const c=aiCommand(o.own,o.track,0,{projectiles:[p]});assert.equal(c.targetId,42);assert.equal(c.shot.size,'fine');assert.equal(c.launch,false);assert.equal(c.tactic,'missile-defense');});
test('all pilots sample the same observations and use the same predicted aim',()=>{
 const o=setup(),directions=[];
 for(const difficulty of ['novice','easy','medium','hard']){
  const state={},options={state,difficulty};
  directions.push(aiCommand(o.own,o.track,0,options).aimDirection);
  const moved=structuredClone(o.track);moved.position[0]+=99999;
  aiCommand(o.own,moved,.2,options);
  assert.deepEqual(state.view.track.position,o.track.position);
  aiCommand(o.own,moved,.4,options);
  assert.deepEqual(state.view.track.position,moved.position);
 }
 for(const d of directions)assert.deepEqual(d,directions[0]);
});
test('observation discards hidden projectile fields and copies heat',()=>{const g=createGame(),p={id:1,kind:'missile',owner:'player',position:[1,2,3],velocity:[0,0,0],secretTarget:[9,9,9]};g.ships[1].railgunHeat=57;const o=aiObservation(g.ships[1],g.tracks.enemy,0,[p]);assert.equal(o.own.railgunHeat,57);assert.equal(o.projectiles[0].secretTarget,undefined);p.position[0]=90;assert.equal(o.projectiles[0].position[0],1);});

test('standard AI damages coasting and powered straight targets using only sensor observations',async()=>{
 const {step}=await import('../src/sim.js'),{observedProjectiles}=await import('../src/sensors.js');
 const originalRandom=Math.random;
 try{
  for(const throttle of [0,.15]){
   let seed=94512;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   const game=createGame('training'),shooter=game.ships[0],target=game.ships[1],state={};
   for(let elapsed=0;elapsed<45&&target.hull>90;elapsed+=.1){
    const o=aiObservation(shooter,game.tracks[shooter.id],game.time,observedProjectiles(game,shooter));
    const command=aiCommand(o.own,o.track,o.time,{projectiles:o.projectiles,state,difficulty:'standard'});
    step(game,.1,{[shooter.id]:command,[target.id]:{throttle,yaw:0,pitch:0,roll:0,fire:false}});
   }
   assert.ok(shooter.shotsFired>0,'AI fired');assert.ok(target.hull<90,`throttle ${throttle}: target hull ${target.hull} after ${game.time}s`);
   for(const ship of game.ships)for(const crew of ship.crew)assert.equal(crew.blackout,0);
  }
 }finally{Math.random=originalRandom;}
});

test('medium chooses different evasive directions for different random draws',()=>{
 const o=setup(),p={id:5,kind:'round',owner:'other',position:o.own.position.map((v,i)=>v+o.own.forward[i]*10000),velocity:o.own.velocity.map((v,i)=>v-o.own.forward[i]*2000)};
 const fly=random=>aiCommand(o.own,o.track,0,{projectiles:[p],random});
 const first=fly(()=>0),second=fly(()=>.5);
 assert.equal(first.tactic,'evade');assert.equal(second.tactic,'evade');assert.ok(first.yaw*second.yaw<0);assert.equal(first.launch,false);assert.equal(second.launch,false);
});

test('AI sizes moderate footprint at intercept and caps uncertainty-driven spread',async()=>{const {tacticalCommand}=await import('../src/ai-tactics.js');const o=setup();const command=(time,uncertainty=0)=>tacticalCommand(o.own,{...o.track,uncertainty},0,{},()=>({direction:o.own.gunDirection,time,distance:8000*time,reachable:true}));const diameter=c=>2*Math.tan(c.shot.dispersion)*8000*(c.flightTime-c.shot.delay);for(const t of [1,5,20,120]){const c=command(t);c.flightTime=t;assert.ok(diameter(c)>=150-1e-8&&diameter(c)<=300+1e-8);assert.equal(c.shot.size,'medium');}const clear=command(5),uncertain=command(5,1000);assert.equal(uncertain.shot.dispersion,clear.shot.dispersion);assert.ok(uncertain.shot.delay<clear.shot.delay);assert.ok(Math.abs(2*Math.tan(uncertain.shot.dispersion)*8000*(5-uncertain.shot.delay)-300)<1e-8);});

test('close precision fire narrows the spread without changing the hull-specific grade',async()=>{
 const {tacticalCommand}=await import('../src/ai-tactics.js'),o=setup(),state={};
 const command=(time,uncertainty=1)=>tacticalCommand(o.own,{...o.track,time,uncertainty},time,{state},
  ()=>({direction:o.own.gunDirection,time:3,distance:24000,reachable:true}));
 const initial=command(0);
 command(.4);command(.8);
 const precise=command(1.2);
 assert.equal(precise.shot.size,'medium');
 assert.equal(precise.tactic,'precision-fire');
 assert.equal(precise.shot.dispersion,initial.shot.dispersion);
 assert.ok(precise.shot.delay>initial.shot.delay);
 assert.equal(command(1.6,100).tactic,'engage');
});

test('Medium and Hard use the minimum penetrating grade for each observed hull',async()=>{
 const {FLEET}=await import('../src/fleet.js');
 for(const difficulty of ['medium','hard'])for(const {id} of FLEET){
  const game=createGame('dogfight',{models:{player:id,enemy:id==='Lonestar'?'white-cat':'Lonestar'}});
  const o=aiObservation(game.ships[1],game.tracks.enemy,0);
  const c=aiCommand(o.own,o.track,0,{difficulty});
  assert.equal(c.shot.size,id==='Lonestar'?'large':'medium',difficulty+' vs '+id);
 }
});
