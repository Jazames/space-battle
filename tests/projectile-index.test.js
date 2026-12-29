import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {projectileLoad} from '../src/ballistics.js';
import {projectileIndex} from '../src/projectile-index.js';
import {projectileClouds} from '../src/projectile-clouds.js';
import {captureProjectiles} from '../src/projectile-history.js';
import {createMissile} from '../src/missiles.js';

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
