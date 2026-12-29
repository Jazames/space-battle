import {MAX_ACTIVE_PROJECTILES,FRAGMENT_COUNTS,projectileLoad,playerShot,footprintDiameter,maximumDiameter,FRAGMENT_ANGLE,RAILGUN_SPEED} from '../src/ballistics.js';
import {railgunStatus} from '../src/railgun.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {initializeFlight,add} from '../src/flight.js';
import {observeRailgunAlerts} from '../src/railgun-alerts.js';
test('three shots cool within four seconds, four run hot, five lock for ten seconds',async()=>{
 const {coolRailgun,heatRailgun,railgunStatus}=await import('../src/railgun.js');
 const make=()=>{const g=createGame();initializeFlight(g.ships[0],[1,0,0]);return g;};
 const input={player:{fire:true,shot:{delay:10,dispersion:0}}};
 const three=make();step(three,.6,input);assert.equal(three.weaponSignals.length,3);assert.ok(!three.ships[0].railgunOverheated);for(let i=0;i<4;i++)step(three,1);assert.equal(three.ships[0].railgunHeat,0);
 const g=make(),own=g.ships[0];step(g,.9,input);assert.equal(g.weaponSignals.length,4);assert.ok(!own.railgunOverheated);assert.ok(own.railgunHeat>=80);
 step(g,.25,input);assert.equal(g.weaponSignals.length,5);assert.equal(own.railgunOverheated,true);
 step(g,1,input);assert.equal(g.weaponSignals.length,5);
 const remaining=own.railgunRecoveryRemaining;for(let i=0;i<Math.floor(remaining);i++)step(g,1);step(g,remaining-Math.floor(remaining)+.001);assert.equal(own.railgunOverheated,false);
 step(g,.01,input);assert.equal(g.weaponSignals.length,6);
 const s=make().ships[0];for(let i=0;i<5;i++)heatRailgun(s);assert.equal(railgunStatus(s).coolingSeconds,10);coolRailgun(s,9.999);assert.equal(railgunStatus(s).ready,false);coolRailgun(s,.0011);assert.equal(railgunStatus(s).ready,true);assert.equal(s.railgunHeat,0);
});
test('blue-pulse alerts require received railgun signal and surviving antennae',()=>{
 const g=createGame(),own=g.ships[0];g.weaponSignals=[{id:99,owner:'enemy',time:0,position:add(own.position,[0,0,299792458])}];
 g.time=.9;observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,0);
 g.time=1.1;own.sensorBlackout=1;observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,0);
 own.sensorBlackout=0;observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,0,'missed pulse must not reappear after reboot');g.weaponSignals.push({...g.weaponSignals[0],id:98,time:.1});observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,1);assert.deepEqual(snapshot(g).railgunAlerts[0].position,g.weaponSignals[0].position);
 observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,1);
 for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band==='triangulation')i.health=0;
 g.weaponSignals.push({...g.weaponSignals[0],id:100});observeRailgunAlerts(g,own);assert.equal(own.railgunAlerts.length,1);
});

test('healthy hardware reports the actual overheat, power and crew firing blockers',async()=>{
 const {railgunStatus,coolRailgun}=await import('../src/railgun.js');
 const ship=createGame().ships[0];ship.railgunHeat=58;ship.railgunOverheated=true;ship.railgunRecoveryRemaining=5.8;
 let status=railgunStatus(ship);assert.equal(ship.weapons,100);assert.equal(status.ready,false);assert.equal(status.reason,'heat');assert.ok(Math.abs(status.coolingSeconds-5.8)<1e-9);
 coolRailgun(ship,status.coolingSeconds+.001);assert.equal(railgunStatus(ship).ready,true);
 ship.damage.powerAvailable=10;assert.equal(railgunStatus(ship).reason,'power');ship.damage.powerAvailable=100;
 ship.crew.find(m=>m.name==='Gunner').health=0;assert.equal(railgunStatus(ship).reason,'gunner');
 assert.equal(snapshot({ ...createGame(),ships:[ship,createGame().ships[1]] }).railgunStatus.reason,'gunner');
});

test('railgun admits fire through the old limit and stops at the new reserved budget',()=>{
 const ship=createGame().ships[0];
 assert.equal(MAX_ACTIVE_PROJECTILES,327680);
 for(const projectileCount of [1920,9000,32768,MAX_ACTIVE_PROJECTILES-1]){
  assert.equal(railgunStatus(ship,{projectileCount}).ready,true);
 }
 assert.equal(railgunStatus(ship,{projectileCount:MAX_ACTIVE_PROJECTILES}).reason,'capacity');
 const rounds=Array.from({length:Math.ceil(MAX_ACTIVE_PROJECTILES/FRAGMENT_COUNTS.fine)},
  ()=>({kind:'round',fragmentCount:FRAGMENT_COUNTS.fine}));
 assert.equal(railgunStatus(ship,{projectileCount:projectileLoad(rounds)}).reason,'capacity');
 rounds.pop();
 assert.equal(railgunStatus(ship,{projectileCount:projectileLoad(rounds)}).ready,true);
});

test('delayed rounds reserve their full fragment load',()=>{assert.equal(projectileLoad([{kind:'round',fragmentCount:1536},{kind:'round',fragmentCount:512},{kind:'fragment'},{kind:'missile'}]),2050);});

test('dispersion varies breakup time at one cone angle across ranges',()=>{
 for(const range of [10000,500000,3247260,6000000]){
  const narrow=playerShot(range,0,'large'),wide=playerShot(range,500,'fine');
  assert.equal(narrow.dispersion,FRAGMENT_ANGLE);
  assert.equal(wide.dispersion,narrow.dispersion);
  assert.ok(narrow.delay>wide.delay);
  assert.ok(Math.abs(footprintDiameter(range,narrow)-100)<1e-8);
  assert.ok(Math.abs(footprintDiameter(range,wide)-500)<1e-8);
 }
 const close=playerShot(300,100,'medium');
 assert.equal(close.delay,0);
 assert.equal(footprintDiameter(300,close),maximumDiameter(300));
});

test('fragments reach the selected diameter even when breakup falls between ticks',()=>{
 for(const width of [100,300,500]){
  const g=createGame(),range=6000,flightTime=range/RAILGUN_SPEED;
  g.environment.mu=0;g.environment.gravityContext=null;
  const shot=playerShot(range,width,'medium');
  step(g,1/60,{player:{fire:true,aimRange:range,shot}});
  assert.equal(g.projectiles[0].kind,'round');
  step(g,flightTime-1/60);
  const first=g.projectiles[0],spec=g.shotSpecs[first.shotId];
  assert.equal(spec.phase,'fragment');
  assert.ok(Math.abs(spec.time-spec.firedAt-shot.delay)<1e-9);
  const centre=first.origin.map((x,i)=>x+first.initialVelocity[i]*flightTime);
  const radius=Math.max(...g.projectiles.map(p=>Math.hypot(...p.position.map((x,i)=>x-centre[i]))));
  assert.ok(radius>width*.49&&radius<=width*.5+.001,`${width} m shot reached radius ${radius}`);
 }
});

test('a long-range shot keeps its fuse and survives until the selected intercept',()=>{
 const g=createGame(),aimRange=800000,shot=playerShot(aimRange,100,'medium');
 step(g,1/60,{player:{fire:true,aimRange,shot}});
 const p=g.projectiles[0];
 assert.ok(p.delay>99);
 assert.equal(p.delay,shot.delay);
 assert.ok(p.lifetime>aimRange/RAILGUN_SPEED);
});
