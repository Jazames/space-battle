import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeSensors,damageSensors,sensorSummary,sensorCoverage} from '../src/sensor-suite.js';
import {createGame,step} from '../src/sim.js';
import {recordProjectiles,observedProjectiles,updateSensors} from '../src/sensors.js';
const ship=()=>({position:[0,0,0],forward:[1,0,0],up:[0,1,0],sensors:100,sensorBlackout:0});
test('suite has independent exterior clusters and diverse fixed instruments',()=>{const s=ship(),suite=initializeSensors(s);assert.equal(suite.clusters.length,6);assert.equal(sensorSummary(s).total,78);assert.equal(new Set(suite.clusters.flatMap(c=>c.instruments.map(i=>i.band))).size,13);assert.ok(suite.clusters.every(c=>c.instruments.some(i=>i.magnification===8)));});
test('local damage destroys only nearby instruments',()=>{const s=ship(),suite=initializeSensors(s);damageSensors(s,suite.clusters[0].position,100);assert.ok(suite.clusters[0].instruments.every(i=>i.health===0));assert.ok(suite.clusters[1].instruments.every(i=>i.health===100));assert.ok(s.sensors>0&&s.sensors<100);});
test('directional coverage follows attitude and independent pointing',()=>{const s=ship(),suite=initializeSensors(s);for(const c of suite.clusters.slice(1))for(const i of c.instruments)i.health=0;assert.ok(sensorCoverage(s,[1000,0,0]).quality>0);assert.equal(sensorCoverage(s,[-1000,0,0]).quality,0);s.forward=[-1,0,0];assert.ok(sensorCoverage(s,[-1000,0,0]).quality>0);});
test('losing ranging channels preserves bearing without copying hidden range or velocity',()=>{const g=createGame();step(g,.1);const own=g.ships[0];for(const c of initializeSensors(own).clusters)for(const i of c.instruments)if(i.ranging)i.health=0;const before=structuredClone(g.tracks.player.observed);step(g,.2);assert.equal(g.tracks.player.rangeKnown,false);assert.equal(g.tracks.player.firm,true);assert.deepEqual(g.tracks.player.observed,before);assert.ok(g.tracks.player.bearing);});
test('blackout removes operating capacity while preserving installed hardware',()=>{const s=ship();initializeSensors(s);s.sensorBlackout=1;assert.equal(sensorSummary(s).capacity,0);assert.equal(sensorSummary(s).health,100);assert.equal(sensorCoverage(s,[1,0,0]).quality,0);});

test('tracking channel budget limits observations and missile priority allocates first',()=>{const g=createGame(),own=g.ships[0],suite=initializeSensors(own);for(const c of suite.clusters)for(const i of c.instruments)i.health=0;const radar=suite.clusters[0].instruments.find(i=>i.band==='radar');radar.health=100;radar.capacity=2;suite.priority='missiles';g.projectiles=Array.from({length:6},(_,id)=>({id,owner:'enemy',kind:id===5?'missile':'fragment',position:own.position.map((x,i)=>x+own.forward[i]*(1000+id)),velocity:[0,0,0]}));recordProjectiles(g);g.time=1;const observed=observedProjectiles(g,own);assert.equal(observed.length,2);assert.equal(observed[0].kind,'missile');});

test('coasting hulls supply visible and thermal evidence without hard radiation or radio',()=>{const s=ship();const bands=signature=>sensorCoverage(s,[1000,0,0],signature).instruments.map(i=>i.band);const quiet=bands({thrust:0,emitting:false});assert.ok(quiet.includes('visible-wide'));assert.ok(quiet.includes('far-ir'));for(const band of ['uv','radio','microwave','x-ray','gamma'])assert.ok(!quiet.includes(band));const hot=bands({thrust:1,emitting:true});assert.ok(hot.includes('uv'));assert.ok(hot.includes('radio'));assert.ok(hot.includes('gamma'));assert.ok(bands({explosion:true}).includes('gamma'));});
test('reacquisition integrates evidence and strong historical thrust acquires faster',()=>{const quiet=createGame();quiet.ships[1].position[2]=quiet.ships[0].position[2]+10000;quiet.history[0].ships[1].position=[...quiet.ships[1].position];const hot=structuredClone(quiet);for(const g of [quiet,hot]){g.tracks.player.firm=false;g.tracks.player.acquisitionEvidence=0;g.history[0].ships[1].emittingUntil=-1;}hot.history[0].ships[1].thrust=1;quiet.time=hot.time=.1;updateSensors(quiet,.1);updateSensors(hot,.1);assert.ok(hot.tracks.player.acquisitionEvidence>quiet.tracks.player.acquisitionEvidence);assert.equal(quiet.tracks.player.firm,false);assert.equal(hot.tracks.player.firm,true);});
test('sensor tick refreshes effective capacity after power loss',()=>{const g=createGame(),s=g.ships[0];s.damage.powerAvailable=0;updateSensors(g,.1);assert.equal(s.sensorSuite.capacity,0);});

test('independent camera channels retain bearing-only projectile evidence after radar loss',()=>{const g=createGame(),own=g.ships[0],suite=initializeSensors(own);for(const c of suite.clusters)for(const i of c.instruments)i.health=0;const camera=suite.clusters[0].instruments.find(i=>i.band==='visible-wide');camera.health=100;camera.capacity=1;g.projectiles=Array.from({length:3},(_,id)=>({id,owner:'enemy',kind:'fragment',position:own.position.map((x,i)=>x+own.forward[i]*1000),velocity:[0,0,0]}));recordProjectiles(g);g.time=1;assert.equal(observedProjectiles(g,own).length,0);assert.equal(suite.bearingContacts.length,1);assert.equal(suite.bearingContacts[0].position,undefined);assert.equal(suite.bearingContacts[0].velocity,undefined);});

test('fusion illuminates all passive bands while chemical and railgun signatures stay distinct',()=>{const s=ship(),bands=signature=>sensorCoverage(s,[1000,0,0],signature).instruments.map(i=>i.band);const fusion=bands({thrust:1,driveMode:'fusion'});for(const band of sensorSummary(s).bands)assert.ok(fusion.includes(band),band);const chemical=bands({thrust:1,driveMode:'chemical'});for(const band of ['uv','radio','microwave','x-ray','gamma','triangulation'])assert.ok(!chemical.includes(band),band);assert.ok(bands({railgunEmitting:true}).includes('triangulation'));assert.ok(!bands({emitting:true}).includes('triangulation'));});
test('confirmed track survives absent coverage until the last telescope fails',()=>{const g=createGame();step(g,.1);const own=g.ships[0],tr=g.tracks.player,before=structuredClone(tr.observed);for(const c of own.sensorSuite.clusters)for(const i of c.instruments)i.health=0;const camera=own.sensorSuite.clusters[0].instruments.find(i=>i.band==='visible-wide');camera.health=100;camera.pointing=[0,0,0];updateSensors(g,.1);assert.equal(tr.firm,true);assert.deepEqual(tr.observed,before);camera.health=0;updateSensors(g,.1);assert.equal(tr.firm,false);});
test('historical drive and railgun emissions remain separate from current hidden state',()=>{const a=createGame();a.time=.1;a.history[0].ships[1].thrust=1;a.history[0].ships[1].driveMode='chemical';a.history[0].ships[1].emittingUntil=-1;const b=structuredClone(a);b.ships[1].driveMode='fusion';b.ships[1].railgunEmittingUntil=100;updateSensors(a,.1);updateSensors(b,.1);assert.deepEqual(a.tracks.player,b.tracks.player);assert.ok(!a.tracks.player.evidence.includes('gamma'));assert.ok(!a.tracks.player.evidence.includes('triangulation'));});

test('isolated optical and infrared instruments acquire drive bearings with estimated range',()=>{for(const driveMode of ['fusion','chemical'])for(const band of ['visible-wide','near-ir']){const g=createGame(),own=g.ships[0],tr=g.tracks.player;for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band!==band)i.health=0;tr.firm=false;tr.acquisitionEvidence=0;const before=structuredClone(tr.observed);Object.assign(g.history[0].ships[1],{thrust:1,driveMode,emittingUntil:10});g.time=.2;updateSensors(g,.2);assert.equal(tr.firm,true);assert.equal(tr.rangeKnown,false);assert.equal(tr.rangeEstimated,true);assert.deepEqual(tr.observed,before);}});
test('triangulation alone acquires a retarded railgun emission',()=>{const g=createGame(),own=g.ships[0],tr=g.tracks.player;for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band!=='triangulation')i.health=0;tr.firm=false;tr.acquisitionEvidence=0;Object.assign(g.history[0].ships[1],{thrust:0,emittingUntil:-1,railgunEmittingUntil:1});g.time=.4;updateSensors(g,.4);assert.equal(tr.firm,true);assert.equal(tr.rangeKnown,true);assert.deepEqual(tr.evidence,['triangulation']);});
test('chemical drive does not masquerade as a radio emission',()=>{for(const band of ['radio','microwave','triangulation'])assert.equal(sensorCoverage(ship(),[1000,0,0],{driveMode:'chemical',thrust:1,emitting:true}).instruments.some(i=>i.band===band),false);});
test('unobserved continuing tracks grow uncertainty and active radar alone cannot sustain them',()=>{const g=createGame(),own=g.ships[0],tr=g.tracks.player;const before=tr.uncertainty;for(const c of own.sensorSuite.clusters)for(const i of c.instruments){i.pointing=[0,0,0];}g.time=.2;updateSensors(g,.2);assert.equal(tr.firm,true);assert.ok(tr.uncertainty>before);for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band!=='radar')i.health=0;updateSensors(g,.1);assert.equal(tr.firm,false);});

test('either side immediately tracks a received fusion burn beyond normal range and pointing limits',()=>{
 const g=createGame(),distance=3e9;
 for(const [i,s] of g.ships.entries()){
  s.position=[7e6,0,i*distance];
  Object.assign(g.history[0].ships[i],{position:[...s.position],driveMode:'fusion',thrust:.001});
  Object.assign(g.tracks[s.id],{position:[7e6,0,(1-i)*distance],firm:false,acquisitionEvidence:0});
  for(const c of s.sensorSuite.clusters)for(const instrument of c.instruments)instrument.health=0;
  const radar=s.sensorSuite.clusters[0].instruments.find(i=>i.band==='radar');
  Object.assign(radar,{health:1,pointing:[1,0,0],lastSample:10});
  s.engines=s.weapons=0;
 }
 g.time=10;updateSensors(g,.001);
 for(const tr of Object.values(g.tracks))assert.equal(tr.firm,false,'light still in transit');
 g.time=10.01;updateSensors(g,.001);
 for(const tr of Object.values(g.tracks)){
  assert.equal(tr.firm,true);assert.equal(tr.rangeKnown,true);
  assert.deepEqual(tr.evidence,['radar']);assert.equal(tr.thrust,.001);
 }
});
test('fusion tracking needs a working receiver and ends with the received burn',()=>{
 const g=createGame(),own=g.ships[0],tr=g.tracks.player,target=g.history[0].ships[1];
 for(const c of own.sensorSuite.clusters)for(const i of c.instruments)i.health=0;
 const receiver=own.sensorSuite.clusters[0].instruments.find(i=>i.band==='radio');
 receiver.pointing=[0,0,0];g.time=.1;
 Object.assign(target,{driveMode:'fusion',thrust:1});
 updateSensors(g,.01);assert.equal(tr.firm,false);
 receiver.health=100;
 for(const [object,key,value] of [[own,'sensorBlackout',1],[own.damage,'powerAvailable',0],[own.damage.systems,'communications',0],[own,'hull',0]]){
  const original=object[key];object[key]=value;
  updateSensors(g,.01);assert.equal(tr.firm,false,key);object[key]=original;
 }
 updateSensors(g,.01);assert.equal(tr.firm,true);assert.equal(tr.rangeKnown,false);
 target.thrust=0;updateSensors(g,.01);assert.equal(tr.firm,false);
 target.thrust=1;target.driveMode='chemical';updateSensors(g,.01);assert.equal(tr.firm,false);
});
