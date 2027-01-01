import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot,add} from '../src/sim.js';
import {FLEET} from '../src/fleet.js';
import {createMissile} from '../src/missiles.js';
import {penetrate} from '../src/combat.js';
import {toWorld} from '../src/damage-geometry.js';

function patrol(id='player'){
 return createGame('multiplayer',{models:{[id]:'Lonestar'}});
}
test('either pilot can intercept a salvo once, preserving missile payload rules',()=>{
 for(const id of ['player','enemy']){
  const g=patrol(id),s=g.ships.find(x=>x.id===id),other=g.ships.find(x=>x!==s);
  for(const payload of ['conventional','nuclear','emp']){
   const m=createMissile(g,other,payload,[0,0,-1]);
   m.position=add(s.position,[0,0,1040]);m.velocity=add(s.velocity,[0,0,-5000]);
   g.projectiles.push(m);
  }
  step(g,.05);
  const view=snapshot(g,id);
  assert.equal(view.own.model,'Lonestar');
  assert.equal(view.own.intercepts,3);
  assert.equal(view.contact.model,'white-cat');
  assert.equal(g.projectiles.length,2);
  assert.ok(g.projectiles.every(p=>p.kind==='missile-debris'));
  assert.equal(g.effects.filter(e=>e.type==='conventional').length,1);
  assert.equal(s.sensorBlackout,0);assert.equal(s.hull,100);
  step(g,.1);assert.equal(s.intercepts,3);
 }
});
test('point defense ignores rail fire, fast objects, distant objects and own shots',()=>{
 const g=patrol(),s=g.ships[0];
 function spawn(kind,speed,range=700,owner='enemy'){
  const p={id:g.nextId++,kind,owner,age:0,delay:5,position:add(s.position,[0,0,range]),velocity:add(s.velocity,[0,0,-speed])};
  g.projectiles.push(p);return p;
 }
 const keep=[spawn('fragment',100),spawn('round',100),spawn('slug',3000),spawn('slug',10,1200),spawn('slug',10,700,'player')];
 spawn('slug',100);step(g,.01);
 assert.equal(s.intercepts,1);assert.deepEqual(g.projectiles.map(p=>p.id),keep.map(p=>p.id));
});
test('other ships do not inherit Lonestar defenses',()=>{
 const g=patrol(),[s,target]=g.ships,m=createMissile(g,s,'emp',[0,0,1]);
 m.position=add(target.position,[0,0,-800]);m.velocity=[...target.velocity];g.projectiles.push(m);
 step(g,.01);assert.equal(m.kind,'missile');assert.equal(target.intercepts,undefined);
});
test('ablative armor gives moderate fragments fine damage without changing the projectile',()=>{
 function strike(size,model='Lonestar'){
  const g=createGame('training',{models:{player:model}}),s=g.ships[0];
  const p={kind:'fragment',size,owner:'enemy',damage:{fine:3,medium:7,large:24}[size],position:toWorld(s,[-20,-20,0]),velocity:add(s.velocity,[0,-4000,0])};
  penetrate(g,p,s,toWorld(s,[-20,20,0]),s.position);
  assert.equal(p.size,size);return s;
 }
 const moderate=strike('medium'),fine=strike('fine');
 assert.equal(moderate.destroyed,false);assert.deepEqual(moderate.damage,fine.damage);
 assert.deepEqual(moderate.sensorSuite,fine.sensorSuite);
 assert.ok(strike('large').destroyed);assert.ok(strike('medium','white-cat').destroyed);
});

test('only the Lonestar dogfight AI launches conventional missiles',()=>{
 for(const {id} of FLEET){
  const g=createGame('dogfight',{models:{enemy:id}});
  g.time=5;
  step(g,.1);
  const missiles=g.projectiles.filter(p=>p.kind==='missile');
  assert.equal(missiles.length,id==='Lonestar'?1:0,id);
  const armed=['Lonestar','Fast-Burn-Liner','Heian-Maru'].includes(id);
  assert.deepEqual(g.ships[1].ammo,armed?{conventional:id==='Lonestar'?11:12,nuclear:4,emp:8}:{conventional:0,nuclear:0,emp:0});
  if(id==='Lonestar'){
   assert.equal(missiles[0].owner,'enemy');
   assert.equal(missiles[0].payload,'conventional');
   for(let i=0;i<4;i++)step(g,1);
   assert.equal(g.ships[1].ammo.conventional,11);
   step(g,1);
   assert.equal(g.ships[1].ammo.conventional,10);
  }
 }
});

test('Lonestar does not auto-launch outside dogfight or under human control',()=>{
 for(const scenario of ['training','duel','tutorial-encounter','multiplayer','dogfight']){
  const g=createGame(scenario,{models:{player:'Lonestar',enemy:'Lonestar'}});
  if(scenario==='dogfight')g.time=5;
  step(g,.1,scenario==='dogfight'?{enemy:{}}:{});
  for(const ship of g.ships)assert.equal(ship.ammo.conventional,12,scenario);
 }
});

test('Lonestar holds missiles without a firm track and never substitutes another payload',()=>{
 for(const blind of [true,false]){
  const g=createGame('dogfight',{models:{enemy:'Lonestar'}}),ship=g.ships[1];
  g.time=5;
  if(blind){g.tracks.enemy.firm=false;ship.sensorBlackout=2;}
  else ship.ammo.conventional=0;
  const before={...ship.ammo};
  step(g,.5);
  assert.deepEqual(ship.ammo,before);
 }
});
