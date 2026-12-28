import test from 'node:test';import assert from 'node:assert/strict';
import {projectileClouds,cloudOverlaps,canRetireCloud,filterCloudTargets} from '../src/projectile-clouds.js';import {advanceCloud} from '../src/cloud-gravity.js';import {orbitalStep} from '../src/orbital.js';import {captureProjectiles} from '../src/projectile-history.js';
const shards=()=>Array.from({length:100},(_,i)=>({id:i,shotId:1,kind:'fragment',owner:'player',position:[2000000+(i%10)*5,Math.floor(i/10)*5,0],velocity:[0,8000+i*.01,0],age:2,lifetime:35,visual:i%10===0}));
test('swept cloud bounds keep crossing ships and reject remote pairs',()=>{const ps=shards(),starts=new Map(ps.map(p=>[p.id,p.position.map((v,i)=>v-(i===1?100:0))])),c=projectileClouds(ps,starts).groups.get(1);assert.equal(cloudOverlaps(c,[2000020,-500,0],[2000020,500,0],1),true);assert.equal(cloudOverlaps(c,[0,0,0],[0,1,0],140),false);});
test('retirement proves separation for all targets including approaching missiles and acceleration',()=>{const ps=shards();for(const p of ps){p.position=[10000,0,0];p.velocity=[8000,0,0];p.age=32;}const c=projectileClouds(ps).groups.get(1),ship={position:[0,0,0],velocity:[0,0,0],radius:140,launchSpeed:2000,reachAcceleration:800};assert.equal(canRetireCloud(c,[ship],10),true);assert.equal(canRetireCloud(c,[ship,{position:[20000,0,0],velocity:[-8000,0,0],radius:1}],10),false);assert.equal(canRetireCloud(c,[{...ship,reachAcceleration:100000}],10),false);assert.equal(canRetireCloud(c,[ship],Infinity),false);});
test('shared gravity stays within millimetres of exact trajectories and disables near targets',()=>{const ps=shards(),exact=structuredClone(ps),errors={},mu=3.2e12;let used=0;for(let t=0;t<240;t++){const c=projectileClouds(ps).groups.get(1);if(advanceCloud(c,1/60,mu,null,null,[],errors))used++;else for(const p of ps){Object.assign(p,orbitalStep(p.position,p.velocity,1/60,mu));p.age+=1/60;}for(const p of exact){Object.assign(p,orbitalStep(p.position,p.velocity,1/60,mu));p.age+=1/60;}}assert.ok(used>0);for(let i=0;i<ps.length;i++)assert.ok(Math.hypot(...ps[i].position.map((v,j)=>v-exact[i].position[j]))<.005);const c=projectileClouds(ps).groups.get(1);assert.equal(advanceCloud(c,1/60,mu,null,null,[{position:ps[0].position,radius:140}],errors),false);});
test('far sensor clouds retain display shards and nearby clouds resolve individual bodies',()=>{const g={projectiles:shards(),ships:[{position:[0,0,0]}]};let history=captureProjectiles(g);assert.equal(history.length,1);assert.equal(history[0].kind,'fragment-cloud');assert.equal(history[0].samples.length,10);g.ships[0].position=[2000000,0,0];assert.equal(captureProjectiles(g).length,100);assert.equal(g.projectiles.length,100);});

test('optimized trajectories retain the same nearby hull hit as exact simulation',async()=>{const {createGame,step}=await import('../src/sim.js'),{toWorld}=await import('../src/damage-geometry.js'),{splitRound}=await import('../src/combat.js');const a=createGame(),s=a.ships[1],point=toWorld(s,[-20,0,0]),velocity=[0,0,0];s.velocity=[0,0,0];const start=point.map((v,i)=>v+(i===0?1000:0));a.projectiles=splitRound(a,{shotId:1,kind:'round',seed:5,fragmentCount:512,size:'medium',owner:'player',position:start,velocity:[-8000,0,0],launchVelocity:velocity,dispersion:0,age:0,lifetime:35});const b=structuredClone(a);b.optimizations=false;for(let i=0;i<20;i++){step(a,1/60,{player:{},enemy:{}});step(b,1/60,{player:{},enemy:{}});}assert.equal(a.ships[1].destroyed,true);assert.equal(a.ships[1].hull,b.ships[1].hull);assert.equal(a.ships[1].destroyed,b.ships[1].destroyed);});

test('simulation retires a passed shot without touching still-threatening clouds',async()=>{const {createGame,step}=await import('../src/sim.js');const g=createGame(),origin=g.ships[0].position;g.projectiles=shards().map((p,i)=>({...p,position:[origin[0]+10000,origin[1]+i,origin[2]],velocity:[8000,0,0],age:33,lifetime:35}));step(g,1/60,{player:{},enemy:{}});assert.equal(g.projectiles.length,0);assert.equal(g.retiredFragments,100);});

test('all shards use the same ordered candidates, including fast crossings and re-entry',()=>{
 const ps=shards(),starts=new Map(ps.map(p=>[p.id,p.position]));
 const clouds=projectileClouds(ps,starts);
 const far={id:'far',position:[0,0,0],radius:50};
 const crossing={id:'crossing',position:[2000020,500,0],radius:10};
 const near={id:'near',position:[2000000,0,0],radius:10};
 const old={far:far.position,crossing:[2000020,-500,0],near:near.position};
 const missile={id:101,position:[2000020,500,0]},other={id:102,position:[0,0,0]};
 starts.set(101,old.crossing);starts.set(102,other.position);
 filterCloudTargets(clouds,[crossing,far,near],old,[other,missile],starts);
 const c=clouds.byId.get(ps[0].id);
 assert.deepEqual(c.ships,[crossing,near]);
 assert.deepEqual(c.missiles,[missile]);
 assert.ok(ps.every(p=>clouds.byId.get(p.id)===c));
 filterCloudTargets(clouds,[far],old,[other],starts);
 assert.deepEqual(c.ships,[]);assert.deepEqual(c.missiles,[]);
 far.position=[2000010,0,0];
 filterCloudTargets(clouds,[far],old,[],starts);
 assert.deepEqual(c.ships,[far]);
});

test('empty ship candidates still allow a fragment to intercept a missile',async()=>{
 const {createGame,step}=await import('../src/sim.js');
 const {createMissile}=await import('../src/missiles.js');
 const g=createGame(),[p,s]=g.ships;
 const m=createMissile(g,s,'conventional',[1,0,0]);
 m.position=[p.position[0]+20000,p.position[1],p.position[2]];
 m.velocity=[...p.velocity];
 const shard={...shards()[0],id:g.nextId++,shotId:g.nextId++,age:0,
  position:m.position.map((v,i)=>i===0?v-60:v),velocity:p.velocity.map((v,i)=>i===0?v+8000:v)};
 g.projectiles=[m,shard];
 const exact=structuredClone(g);exact.optimizations=false;
 for(const state of [exact,g]){
  step(state,1/60);
  assert.ok(state.events.some(e=>e.type==='missile-intercepted'&&e.owner==='player'));
  assert.equal(state.projectiles.length,0);
 }
});
