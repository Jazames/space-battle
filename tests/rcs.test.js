import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,step} from '../src/sim.js';import {controlFlight} from '../src/flight.js';import {allocateThrusters,damageThruster} from '../src/rcs.js';import {penetrate} from '../src/combat.js';import {toWorld} from '../src/damage-geometry.js';
const norm=v=>Math.hypot(...v);
test('cached jet geometry matches a fresh allocation through refits, power loss and repairs',()=>{
 const ship=createGame().ships[0],jet=ship.rcs.thrusters[2];
 const demand=[7e7,3e7,-2e7];
 function check(enabled=true){
  const fresh=structuredClone(ship);
  allocateThrusters(ship,demand,enabled);
  allocateThrusters(fresh,demand,enabled);
  assert.deepEqual(ship.rcs,fresh.rcs);
 }
 check();
 allocateThrusters(ship,[-1e8,5e6,3e8]);
 check();
 jet.health=30;check();
 jet.health=100;check();
 ship.centerOfMass[1]+=2;check();
 jet.direction[1]*=-1;check();
 jet.position[2]+=4;check();
 jet.maxForce*=.5;check();
 ship.damage.powerAvailable=43;check();
 ship.damage.systems.attitude=25;check();
 check(false);check();
 ship.rcs.thrusters.reverse();check();
 ship.rcs.thrusters.pop();check();
});
test('any one failed authored jet retains both directions on all attitude axes',()=>{
 for(let missing=0;missing<24;missing++)for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const s=createGame().ships[0];damageThruster(s,'rcs-'+missing,100);const torque=[0,0,0];torque[axis]=sign*5e7;allocateThrusters(s,torque);assert.equal(s.rcs.thrusters[missing].firing,0);assert.ok(s.rcs.authority>.995);assert.ok(norm(s.rcs.force)<500);}
});
test('jet torque uses lever arm from CG and recalculates after partial damage',()=>{const s=createGame().ships[0],t=s.rcs.thrusters[0];allocateThrusters(s,[5e7,2e7,0]);const before=s.rcs.thrusters.map(t=>t.firing);damageThruster(s,t.id,50);s.centerOfMass=[4,1,2];allocateThrusters(s,[5e7,2e7,0]);assert.notDeepEqual(s.rcs.thrusters.map(t=>t.firing),before);const torque=[0,0,0];for(const j of s.rcs.thrusters){const r=j.position.map((v,i)=>v-s.centerOfMass[i]),f=j.direction.map(v=>v*j.maxForce*j.health/100*j.firing),cross=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]];for(let i=0;i<3;i++)torque[i]+=cross[i];}assert.ok(norm(torque.map((v,i)=>v-s.rcs.torque[i]))<1e-6);});
test('rotation is inertial about CG, remaining jets brake and total loss cannot brake',()=>{const s=createGame().ships[0],p=[...s.position];controlFlight(s,{yaw:1},1);assert.deepEqual(s.position,p);assert.ok(norm(s.angularVelocity)>.5);damageThruster(s,'rcs-0',100);controlFlight(s,{},1);assert.ok(norm(s.angularVelocity)<.001);controlFlight(s,{roll:1},1);const momentum=[...s.angularMomentum],forward=[...s.up];for(const t of s.rcs.thrusters)t.health=0;controlFlight(s,{},1);assert.deepEqual(s.angularMomentum,momentum);assert.notDeepEqual(s.up,forward);assert.ok(s.rcs.thrusters.every(t=>t.firing===0));});
test('fine fragment can destroy an individual external jet without a hull breach',()=>{const g=createGame(),s=g.ships[0],t=s.rcs.thrusters[0],radial=[0,t.position[1],t.position[2]],n=norm(radial),a=t.position.map((v,i)=>v+radial[i]/n*8),b=t.position.map((v,i)=>v-radial[i]/n*.2);const before=toWorld(s,a),p={id:123,owner:'enemy',kind:'fragment',size:'fine',damage:3,position:toWorld(s,b),velocity:[0,0,-8000]};assert.equal(penetrate(g,p,s,before,s.position),true);assert.equal(t.health,0);assert.equal(s.hull,100);assert.ok(s.rcs.thrusters.some(j=>j.health===100));assert.ok(s.damage.compartments.every(c=>c.breaches.length===0));});
test('cold gas control does not ignite fusion or move CG through rotation alone',()=>{const g=createGame();step(g,1/60,{player:{yaw:1,throttle:0}});assert.equal(g.ships[0].engineThrust,0);assert.ok(g.ships[0].rcs.thrusters.some(t=>t.firing>0));});

test('offset CG keeps damage and muzzle geometry attached to the rotating model',async()=>{const {toLocal}=await import('../src/damage-geometry.js'),{muzzlePosition}=await import('../src/ship-geometry.js');const s=createGame().ships[0],initial=muzzlePosition(s);s.centerOfMass=[10,2,-3];const shifted=muzzlePosition(s);assert.ok(norm(shifted.map((v,i)=>v-initial[i]))>10);const p=[60,30,4];for(let i=0;i<15;i++){controlFlight(s,{roll:.4,yaw:.2},.02);const world=toWorld(s,p),roundtrip=toLocal(s,world.map((v,i)=>v-s.position[i]));assert.ok(norm(roundtrip.map((v,i)=>v-p[i]))<1e-8);}});

test('power failure removes torque without deleting existing angular momentum',()=>{const s=createGame().ships[0];controlFlight(s,{pitch:1},.5);const momentum=[...s.angularMomentum];s.damage.powerAvailable=0;controlFlight(s,{yaw:1},.5);assert.deepEqual(s.angularMomentum,momentum);assert.ok(s.rcs.thrusters.every(t=>t.firing===0));});

test('cargo junction stays near the pivot while the tail swings through a wider arc',()=>{const s=createGame().ships[0],cg=s.centerOfMass;assert.ok(cg[0]>31&&cg[0]<40);const tail=[-75,0,0],cargo=[60,0,0],beforeTail=toWorld(s,tail),beforeCargo=toWorld(s,cargo),pivot=toWorld(s,cg),position=[...s.position];controlFlight(s,{yaw:1},.5);assert.deepEqual(s.position,position);assert.ok(norm(toWorld(s,cg).map((v,i)=>v-pivot[i]))<1e-9);const tailTravel=norm(toWorld(s,tail).map((v,i)=>v-beforeTail[i])),cargoTravel=norm(toWorld(s,cargo).map((v,i)=>v-beforeCargo[i]));assert.ok(tailTravel>cargoTravel*3);});
