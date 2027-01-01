import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,step} from '../src/sim.js';
import {countdownText} from '../src/dogfight.js';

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
