import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FLEET} from '../src/fleet.js';
import {mountLayouts,muzzlePosition} from '../src/ship-geometry.js';
import {createGame,step,snapshot} from '../src/sim.js';
import {controlFlight,add,scale,unit,sub,len,cross,predictedIntercept} from '../src/flight.js';
import {sanitizeCommand} from '../src/commands.js';

const make=player=>createGame('training',{models:{player}});
const shot={delay:10,dispersion:0};
test('mount layouts match the exported carriages and their authored rotations',()=>{
 for(const model of FLEET){
  const data=readFileSync(model.url);
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  const mounts=gltf.nodes.filter(n=>n.name?.startsWith('Railgun prop'));
  const layout=mountLayouts[model.id];
  assert.equal(layout?.length??1,Math.max(1,mounts.length));
  layout?.forEach(({zero},i)=>{
   const [,y,,w]=mounts[i].rotation||[0,0,0,1];
   assert.ok(Math.cos(zero+2*Math.atan2(y,w)-Math.PI)>.999999);
  });
 }
});
test('held fire cycles only once per turn with independent cooldowns and shot origins',()=>{
 for(const [model,count] of [['white-cat',1],['Fast-Burn-Liner',2],['Heian-Maru',2],['Lonestar',3]]){
  const game=make(model),s=game.ships[0];
  for(let i=0;i<60;i++){
   const solution=predictedIntercept(s,game.tracks.player);
   const player=sanitizeCommand({fire:true,aimDirection:solution.direction,aimRange:solution.distance,shot});
   step(game,1/60,{player});
  }
  const signals=game.weaponSignals;
  assert.deepEqual(signals.map(a=>a.mount),Array.from({length:count*4},(_,i)=>i%count));
  for(let i=count;i<signals.length;i++)assert.ok(signals[i].time-signals[i-count].time>=.25-1e-8);
  if(count>1){
   const view=snapshot(game);
   assert.equal(view.own.guns.length,count);
   assert.ok(view.own.guns.every(g=>g.railgunHeat>75));
   assert.match(view.railgunStatus.label,/G[1-3]\//);
   assert.ok(len(sub(muzzlePosition(s,0),muzzlePosition(s,1)))>10);
  }
 }
});
test('overheated mounts sit out while other mounts alternate, then rejoin',()=>{
 const game=make('Lonestar'),s=game.ships[0];
 Object.assign(s.guns[1],{railgunOverheated:true,railgunHeat:100,railgunRecoveryRemaining:.45});
 step(game,.9,{player:{fire:true,shot,aimDirection:s.forward}});
 const early=game.weaponSignals.filter(a=>a.time<.45-1e-9);
 assert.deepEqual(early.map(a=>a.mount),[0,2,0,2]);
 assert.ok(game.weaponSignals.some(a=>a.time>=.45-1e-9&&a.mount===1));
});
test('unreachable arcs and slewing skip turns without firing off target',()=>{
 const game=make('Fast-Burn-Liner'),s=game.ships[0];
 const aimDirection=cross(s.up,s.forward);
 step(game,.1,{player:{aimDirection,fire:true,shot}});
 assert.equal(game.weaponSignals.length,0);
 for(let i=0;i<300;i++)controlFlight(s,{aimDirection},1/60);
 assert.equal(s.guns.filter(g=>g.canReach).length,1);
 step(game,.6,{player:{aimDirection,fire:true,shot}});
 assert.deepEqual(game.weaponSignals.map(a=>a.mount),[1,1,1]);
});
test('nearby target is shared across different muzzle positions',()=>{
 const game=make('Lonestar'),s=game.ships[0];
 const target=add(s.position,scale(s.forward,3000));
 for(let i=0;i<300;i++){
  const v=sub(target,muzzlePosition(s));
  controlFlight(s,{aimDirection:unit(v),aimRange:len(v)},1/60);
 }
 s.guns.forEach((gun,i)=>{
  const toTarget=unit(sub(target,muzzlePosition(s,i)));
  assert.ok(len(sub(toTarget,gun.gunDirection))<1e-6);
 });
});
test('every hull fires from the selected tip and preserves that origin for replay',()=>{
 for(const model of FLEET){
  const g=make(model.id),s=g.ships[0];
  const count=mountLayouts[model.id]?.length??1;
  const seen=new Set();
  for(let frame=0;frame<30&&seen.size<count;frame++){
   const tips=Array.from({length:count},(_,i)=>muzzlePosition(s,i));
   step(g,1/60,{player:{fire:true,aimDirection:s.forward,shot}});
   if(!s.lastShot||seen.has(s.lastShot.mount))continue;
   const {shotId,mount}=s.lastShot,origin=tips[mount];
   seen.add(mount);
   assert.deepEqual(g.weaponSignals.at(-1).position,origin);
   assert.deepEqual(g.projectiles.find(p=>p.shotId===shotId).origin,origin);
   assert.deepEqual(snapshot(g).shotFlights[shotId].spec.origin,origin);
  }
  assert.equal(seen.size,count,model.id);
 }
});
