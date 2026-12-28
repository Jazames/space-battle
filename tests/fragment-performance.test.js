import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot,segmentDistance} from '../src/sim.js';
import {splitRound,penetrate} from '../src/combat.js';
import {toWorld} from '../src/damage-geometry.js';
import {displayProjectiles} from '../src/projectile-display.js';
import {sweptNearShip} from '../src/projectile-broadphase.js';
import {FRAGMENT_COUNTS} from '../src/ballistics.js';
import {aiObservation} from '../src/ai-observation.js';

test('sparse display preserves the full simulated shot and stable tracer identities',()=>{
 const g=createGame();step(g,.02,{player:{fire:true,shot:{size:'fine',dispersion:.03,delay:0}}});
 assert.equal(g.projectiles.length,FRAGMENT_COUNTS.fine);
 const visible=snapshot(g).projectiles;assert.equal(visible.length,96);
 const ids=visible.map(p=>p.id);step(g,.02);assert.deepEqual(snapshot(g).projectiles.map(p=>p.id),ids);
 assert.equal(g.projectiles.length,FRAGMENT_COUNTS.fine);
 const missiles=[{id:1,kind:'missile',visual:false},{id:2,kind:'round'},{id:3,kind:'missile-debris'}];
 assert.deepEqual(displayProjectiles(missiles),missiles);
});
test('a non-rendered moderate shard still penetrates and destroys the fusion core',()=>{
 const g=createGame(),s=g.ships[1];const shards=splitRound(g,{kind:'round',size:'medium',owner:'player',fragmentCount:FRAGMENT_COUNTS.medium,position:[0,0,0],velocity:[8000,0,0],launchVelocity:[0,0,0],dispersion:.01});
 const p=shards.find(p=>p.visual===false);assert.ok(p);p.position=toWorld(s,[-20,-20,0]);p.velocity=[0,-8000,0];
 penetrate(g,p,s,toWorld(s,[-20,20,0]),s.position);assert.equal(s.destroyed,true);
});
test('allocation-free broad phase matches swept distance for moving targets',()=>{
 let seed=5678;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const vec=()=>Array.from({length:3},()=>random()*1000-500);
 for(let i=0;i<2000;i++){const a=vec(),b=vec(),old=vec(),now=vec(),r=random()*300;
 const expected=segmentDistance(a.map((v,j)=>v-old[j]),b.map((v,j)=>v-now[j]),[0,0,0])<=r;
 assert.equal(sweptNearShip(a,b,old,now,r),expected);}
 assert.equal(sweptNearShip([0,0,0],[0,0,0],[0,0,0],[0,0,0],1),true);
});
test('AI ignores own shards before copying observations but keeps hostile observations',()=>{
 const g=createGame(),own=g.ships[0],p={id:1,owner:own.id,kind:'fragment',position:[0,0,0],velocity:[0,0,0]},enemy={...p,id:2,owner:'enemy',visual:false};
 const o=aiObservation(own,g.tracks.player,0,[p,enemy]);assert.deepEqual(o.projectiles.map(p=>p.id),[2]);
 enemy.position[0]=9;assert.equal(o.projectiles[0].position[0],0);
});

test('rounds and fragments sweep through moving hulls even with both endpoints outside',()=>{
 // At 36 km/s relative speed the projectile crosses 600 m in a single physics tick.
 for(const optimizations of [true,false])for(const kind of ['round','fragment']){
  for(const index of [0,1])for(const offset of [0,80]){
   const g=createGame(),target=g.ships[index],owner=g.ships[1-index].id;
   g.optimizations=optimizations;
   target.velocity=[24000,0,0];
   const start=toWorld(target,[-20,0,0]);start[0]+=300;start[1]+=offset;
   const p={id:g.nextId++,shotId:g.nextId++,owner,kind,size:'large',damage:65,
    position:start,velocity:[-12000,0,0],delay:1,age:0,lifetime:35};
   g.projectiles=[p];
   assert.ok(start[0]-target.position[0]>target.radius);
   step(g,1/60,{player:{},enemy:{}});
   assert.ok(target.position[0]-p.position[0]>target.radius);
   assert.equal(target.hull<=0,offset===0,`${kind} from ${owner}, offset ${offset}, optimizations ${optimizations}`);
   assert.equal(g.projectiles.length,offset===0?0:1);
  }
 }
});
