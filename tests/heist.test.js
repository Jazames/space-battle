import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {advanceHeist,aftEscape,hunterCommand,heistInput} from '../src/heist.js';
import {blast} from '../src/combat.js';
import {scale,add,sub,dot,cross,len,unit} from '../src/flight.js';
import {updateCrew,STANDARD_GRAVITY as G} from '../src/crew.js';

const setup=()=>createGame('sedna-heist',{body:'Earth',models:{player:'Lonestar'}});
test('Sedna has 24 pursuers, a sunward majority and two crew with ordinary overload mechanics',()=>{
 const g=setup(),[p,...ships]=g.ships;
 assert.equal(g.environment.body,'Sedna');
 assert.equal(p.model,'white-cat');
 assert.equal(ships.length,24);
 assert.deepEqual(new Set(ships.map(s=>s.model)),new Set(['Fast-Burn-Liner','Lonestar','Tuf-Voyaging','Black-Cat','Sweaty']));
 assert.ok(ships.filter(s=>dot(sub(s.position,p.position),g.environment.sunDirection)>0).length>12);
 assert.deepEqual(p.crew.map(m=>m.name),['Pilot','Ship’s doctor']);
 step(g,.1);assert.equal(g.time,0);
 for(const s of g.ships){
  const limit=s===p?5.5:4;
  assert.ok(s.crew.every(m=>m.toleranceG===limit));
  s.thrust=limit*G;updateCrew(s,10);assert.equal(s.strain,0);
  s.thrust=(limit+1)*G;updateCrew(s,1);assert.equal(s.strain,40);
 }
 step(g,.1,{player:{proceed:'intro',throttle:.6,targetId:ships[7].id,launch:true,missile:'emp'}});
 assert.ok(p.engineThrust>5.5*G);
 assert.equal(snapshot(g).contacts.length,24);
 assert.equal(g.projectiles[0].targetId,ships[7].id);
 assert.equal(g.projectiles.length,1);
});
function clearFleet(){
 const g=setup(),[p,...ships]=g.ships;
 g.heist.phase='chase';g.heist.clock=151;
 p.position=add(p.position,scale(p.forward,1e6));p.velocity=scale(p.forward,8000);
 for(const s of ships)s.velocity=scale(p.forward,5000);
 return g;
}
test('escape requires intact sensors and drive, advances the coast and regroups interceptors',()=>{
 for(const damage of [p=>p.engines--,p=>p.sensorSuite.clusters[0].instruments.forEach(i=>i.health=0)]){
  const g=clearFleet();damage(g.ships[0]);advanceHeist(g);assert.equal(g.heist.phase,'defeat');
 }
 const g=clearFleet();advanceHeist(g);assert.equal(g.heist.phase,'outage');
 step(g,.1);assert.equal(g.time,0);
 step(g,.1,{player:{proceed:'outage',throttle:0}});
 assert.ok(g.time>360);assert.equal(g.heist.phase,'fight');
 assert.ok(g.ships.some(s=>s.id===g.heist.sweaty));
 const s=g.ships.find(s=>s.id===g.heist.sweaty);
 s.railgunAlerts=[{owner:'player',id:1,arrivalAt:g.time+3}];
 const c=hunterCommand(g,s);assert.equal(c.launch,false);assert.ok(c.evading);
 const t=g.tracks[s.id];
 for(const n of [0,.5,1]){
  const v=aftEscape(t,()=>n);
  assert.ok(dot(v,t.forward)<0);
  assert.ok(dot(v,unit(cross(t.up,t.forward)))<-.4);
 }
});
test('only a nearby pulse opens the ten-second escape, then Leela burns until blackout',()=>{
 for(const type of ['emp','nuclear']){
  const g=setup(),p=g.ships[0],h=g.heist;
  h.phase='fight';h.nextSalvo=100;
  blast(g,add(p.position,[2e6,0,0]),type,'player');advanceHeist(g);assert.equal(h.window,0);
  blast(g,add(p.position,[20000,0,0]),type,'player');advanceHeist(g);assert.equal(h.window,10);
  const before=[...p.forward];
  step(g,1,{player:{leela:true}});assert.equal(h.phase,'spin');assert.ok(len(sub(before,p.forward))>.1);
  step(g,1);step(g,1);step(g,.3);assert.ok(p.thrust>8*G);
  step(g,1);assert.equal(snapshot(g).status,'victory');assert.equal(p.engineThrust,0);
  assert.ok(p.crew.every(m=>m.blackout>0));
 }
});

test('a CHAMP salvo opens one ten-second decision window and late requests do nothing',()=>{
 const g=setup(),p=g.ships[0],h=g.heist;
 h.phase='fight';
 const pulse=()=>{blast(g,p.position,'emp','hunter-1');advanceHeist(g);};
 pulse();
 for(let i=0;i<600;i++){
  if(i===120)pulse();
  heistInput(g,{},1/60);
 }
 assert.equal(h.window,0);
 heistInput(g,{leela:true},1/60);
 assert.equal(h.phase,'fight');
 pulse();assert.equal(h.window,10);
});
