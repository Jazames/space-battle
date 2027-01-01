import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {projectileLoad} from '../src/ballistics.js';
import {projectileIndex} from '../src/projectile-index.js';
import {projectileClouds} from '../src/projectile-clouds.js';
import {captureProjectiles} from '../src/projectile-history.js';
import {createMissile} from '../src/missiles.js';
import {recordProjectiles} from '../src/sensors.js';

test('history cutoff matches every observer and cloud edge across near and distant passes',()=>{
 const c=299792458,origin=8e11;
 for(const span of [1200,6e6,3e7])for(const [offset,radius] of [[3000,0],[-.06*c,0],[.05*c-span,2],[.07*c,8e6],[3*c,0]]){
  const g={ships:[0,-span,span/2].map(x=>({position:[origin+x,0,0]})),time:0};
  g.projectiles=[-radius,radius].map((x,i)=>({id:i,kind:'fragment',shotId:1,
   position:[origin+offset+x,0,0],velocity:[1,0,0]}));
  const times=[];
  for(let i=0;i<150;i++){
   g.time=i/60;
   recordProjectiles(g);
   times.push(g.time);
   let horizon=.1;
   for(const s of g.ships)for(const p of g.projectileHistory.at(-1).projectiles){
    const distance=Math.hypot(...s.position.map((v,k)=>v-p.position[k]))+(p.cloudRadius||0);
    horizon=Math.max(horizon,Math.min(2,distance/c+.05));
   }
   while(times.length>2&&times[1]<g.time-horizon)times.shift();
   assert.deepEqual(g.projectileHistory.map(f=>f.time),times);
  }
 }
});

test('exact fragments reuse endpoints without changing sweeps, history or lunar gravity',()=>{
 for(const body of ['Sedna','Europa']){
  const g=createGame('training',{body}),ship=g.ships[0];
  g.projectiles=Array.from({length:12},(_,i)=>({
   id:100+i,shotId:44,kind:'fragment',owner:'player',age:0,lifetime:35,
   position:ship.position.map((x,j)=>x+(j===2?800+i:0)),velocity:[3000,i,300]
  }));
  const reference=structuredClone(g);
  reference.optimizations=false;
  const first=g.projectiles[0],start=first.position;
  step(g,1/60);step(reference,1/60);
  const sample=g.projectileHistory.at(-1),observed=structuredClone(sample);
  const end=first.position;
  assert.notEqual(start,end);
  for(let i=0;i<8;i++){
   // An edited endpoint or gravity field must invalidate the cached force.
   for(const state of [g,reference]){
    if(i===2)state.projectiles[0].position[1]+=400;
    if(i===4)state.environment.mu*=1.1;
   }
   step(g,1/60);step(reference,1/60);
   assert.equal(first.position,i%2?end:start);
   assert.equal(projectileIndex(g.projectiles).batches[0].before[0],i%2?start:end);
   assert.deepEqual(g.projectiles,reference.projectiles);
   if(i<4)assert.deepEqual(sample,observed);
  }
  assert.equal(g.sharedGravityFragments??0,0);
 }
});

function verify(g){
 const index=projectileIndex(g.projectiles);
 assert.equal(index.load,projectileLoad(g.projectiles));
 assert.deepEqual(index.batches.flatMap(c=>c.shards),g.projectiles);
 assert.deepEqual(index.missiles,g.projectiles.filter(p=>p.kind==='missile'));
 assert.deepEqual(index.rounds,g.projectiles.filter(p=>p.kind==='round'));
 const reference=projectileClouds(g.projectiles);
 for(const [key,c] of index.groups){
  const fresh=reference.groups.get(key);
  for(const field of ['min','max','vmin','vmax','velocity','remaining','firstExpiry']){
   assert.deepEqual(c[field],fresh[field],field);
  }
  assert.deepEqual(c.visible,c.shards.filter(p=>p.visual!==false));
 }
 return index;
}

test('reservations survive staggered fuses, new launches, checkpoint restore and expiry',()=>{
 const g=createGame();
 step(g,1/60,{player:{fire:true,shot:{size:'fine',delay:.02}},
  enemy:{fire:true,shot:{size:'large',delay:.027}}});
 assert.equal(verify(g).load,1566);
 g.projectiles.push(createMissile(g,g.ships[0],'emp',[1,0,0]));
 assert.equal(verify(g).load,1567);
 step(g,1/60);
 assert.equal(verify(g).rounds.length,0);
 assert.equal(g.projectiles.length,1567);
 const restored=structuredClone(g);
 assert.equal(verify(restored).load,1567);
 for(const p of restored.projectiles)p.lifetime=.04;
 // Loading a checkpoint with different lifetimes rebuilds all transient bounds.
 const late=structuredClone(restored);
 step(late,1/60);
 assert.equal(verify(late).load,1);
 assert.equal(snapshot(late).projectiles[0].kind,'missile');
});

test('distant clouds reuse endpoints without corrupting prior sensor readings',()=>{
 const g=createGame();
 step(g,1/60,{player:{fire:true,shot:{size:'medium',delay:0}}});
 for(const p of g.projectiles)p.position[0]+=50000;
 const flight=structuredClone(g);
 const c=verify(flight).batches[0];
 const history=captureProjectiles(flight),saved=structuredClone(history);
 assert.equal(history[0].kind,'fragment-cloud');
 const first=c.shards[0].position;
 step(flight,1/60);
 assert.equal(verify(flight).batches[0],c);
 assert.equal(c.before[0],first);
 step(flight,1/60);
 assert.equal(verify(flight).batches[0],c);
 assert.equal(c.shards[0].position,first);
 assert.deepEqual(history,saved);
 assert.deepEqual(captureProjectiles(flight),captureProjectiles(structuredClone(flight)));
});

test('partial losses and a subsequent split preserve ordering and capacity',()=>{
 const g=createGame();
 const origin=g.ships[0].position;
 const object=(kind,shotId,lifetime)=>({kind,shotId,owner:'player',id:g.nextId++,age:0,lifetime,
  position:[origin[0]+20000,origin[1],origin[2]],velocity:[0,0,8000],launchVelocity:[0,0,0]});
 g.projectiles=[object('fragment',101,35),object('fragment',101,.005),object('fragment',101,35),
  {...object('round',102,35),size:'large',fragmentCount:30,delay:.025,dispersion:.12},
  object('fragment',103,35)];
 const last=verify(g).groups.get(103);
 step(g,1/60);
 assert.equal(verify(g).load,33);
 step(g,1/60);
 assert.equal(verify(g).groups.get(103),last);
 assert.deepEqual(g.projectiles.map(p=>p.shotId),[101,101,...Array(30).fill(102),103]);
});
