import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,step} from '../src/sim.js';
import {countdownText} from '../src/dogfight.js';
import {aboveHorizon} from '../src/celestial-geometry.js';

test('the dogfight countdown allows steering and targeting but locks both batteries and launchers',()=>{
 const g=createGame('dogfight',{models:{player:'Lonestar',enemy:'Lonestar'}});
 const player={fire:true,launch:true,missile:'conventional',throttle:.04,aimDirection:[-.995,.1,0]};
 for(let i=0;i<5;i++){
  const s=snapshot(g);
  assert.equal(countdownText(s),String(5-i));
  assert.equal(s.railgunStatus.reason,'countdown');
  step(g,1,{player:{...player,yaw:i===0 ? .2 : 0}});
  assert.equal(g.projectiles.length,0);
  for(const ship of g.ships){
   assert.equal(ship.shotsFired??0,0);
   assert.equal(ship.ammo.conventional,12);
  }
 }
 const s=snapshot(g);
 assert.equal(countdownText(s),'FIGHT');
 assert.equal(s.railgunStatus.ready,true);
 assert.ok(s.own.thrust>0);
 assert.ok(Math.abs(s.own.forward[2])>.1);
 assert.ok(s.own.gunDirection[1]>.09);
 step(g,1,{player});
 assert.equal(countdownText(snapshot(g)),'');
 for(const ship of g.ships){
  assert.ok(ship.shotsFired>0);
  assert.equal(ship.ammo.conventional,11);
 }
});

test('dogfight setup leaves other scenarios immediately armed',()=>{
 for(const mode of ['training','multiplayer']){
  const g=createGame(mode);
  assert.equal(countdownText(snapshot(g)),'');
  step(g,.02,{player:{fire:true}});
  assert.equal(g.ships[0].shotsFired,1);
 }
});

for(const [body,seconds] of [['Ganymede',25],['Io',31],['Sedna',45]]){
 test(body+' hides both ships until the coasting paths clear the horizon',()=>{
  const g=createGame('dogfight',{body,models:{enemy:'Lonestar'}});
  const clear=()=>aboveHorizon(g.ships[0].position,g.ships[1].position,g.environment.radius);
  for(let i=0;i<seconds;i++)step(g,1);
  assert.equal(clear(),false);
  for(const ship of g.ships){
   const s=snapshot(g,ship.id);
   assert.equal(s.contact.hidden,true);
   assert.equal(s.contact.firm,false);
   assert.equal(s.contacts.length,0);
   assert.equal(s.ships.length,1);
  }
  assert.equal(g.ships[1].shotsFired??0,0);
  assert.equal(g.ships[1].ammo.conventional,12);
  step(g,1);
  assert.equal(clear(),true);
  for(const ship of g.ships){
   const s=snapshot(g,ship.id);
   assert.equal(s.contacts.length,1);
   assert.equal(s.contact.firm,true);
   assert.ok(s.contact.observationTime>seconds);
  }
  assert.equal(g.ships[1].ammo.conventional,11);
 });
}

test('neither a fusion plume nor firing weapons gives away a ship behind the horizon',()=>{
 const g=createGame('dogfight',{body:'Io',models:{player:'Lonestar'}});
 for(let i=0;i<5;i++)step(g,1);
 step(g,.1,{player:{launch:true,fire:true,throttle:.1}});
 assert.ok(g.ships[0].thrust>0);
 assert.ok(g.ships[0].shotsFired>0);
 const missile=g.projectiles.find(p=>p.kind==='missile');
 assert.equal(missile.lock,false);
 const remote=snapshot(g,'enemy');
 assert.equal(remote.contacts.length,0);
 assert.equal(remote.railgunAlerts.length,0);
 assert.equal(remote.missileWarnings.length,0);
 assert.equal(remote.incoming.length,0);
});
