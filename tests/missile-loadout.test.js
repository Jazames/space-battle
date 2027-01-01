import test from 'node:test';
import assert from 'node:assert/strict';
import {FLEET} from '../src/fleet.js';
import {createGame,step,snapshot} from '../src/sim.js';
import {sanitizeCommand} from '../src/commands.js';

const carriers=new Set(['Lonestar','Heian-Maru','Fast-Burn-Liner']);
const stocked={conventional:12,nuclear:4,emp:8},empty={conventional:0,nuclear:0,emp:0};

for(const mode of ['dogfight','multiplayer'])test(mode+' limits every payload to the three missile carriers',()=>{
 for(const {id} of FLEET)for(const missile of Object.keys(stocked)){
  const g=createGame(mode,{models:{player:id,enemy:id}});
  if(mode==='dogfight')g.time=5;
  const pilot=mode==='multiplayer'?'enemy':'player';
  const ship=g.ships.find(s=>s.id===pilot);
  const armed=carriers.has(id);
  assert.deepEqual(snapshot(g,pilot).own.ammo,armed?stocked:empty,id);
  // Even a pre-change checkpoint with nonzero ammo cannot equip a launcher.
  if(!armed)ship.ammo={...stocked};
  step(g,1/60,{enemy:{},[pilot]:sanitizeCommand({launch:true,missile})});
  assert.equal(g.projectiles.length,armed?1:0,id);
  assert.equal(ship.missileCooldown,armed?(id==='Lonestar'?5:20):0);
  if(armed){
   assert.equal(g.projectiles[0].payload,missile);
   assert.equal(g.projectiles[0].owner,pilot);
   assert.equal(ship.ammo[missile],stocked[missile]-1);
  }
 }
});

for(const model of carriers)test(model+' shares one launch interval across payloads',()=>{
 const seconds=model==='Lonestar'?5:20;
 const g=createGame('multiplayer',{models:{player:model}}),ship=g.ships[0];
 step(g,1/60,{player:{launch:true,missile:'conventional'}});
 assert.equal(ship.ammo.conventional,stocked.conventional-1);
 const retry={player:{launch:true,missile:'emp'}};
 for(let i=0;i<seconds-1;i++)step(g,1,retry);
 step(g,1-1/60,retry);
 assert.equal(ship.ammo.emp,stocked.emp);
 step(g,1/60,retry);
 assert.equal(ship.ammo.emp,stocked.emp-1);
 assert.equal(ship.missileCooldown,seconds);
});

test('White Cat gets a practice launcher only in flight school',()=>{
 for(const mode of ['training','duel','sedna-heist']){
  const g=createGame(mode);
  assert.deepEqual(g.ships[0].ammo,empty);
 }
 const g=createGame('flight-school'),[student,target,trainer]=g.ships;
 assert.equal(student.model,'white-cat');
 assert.deepEqual(student.ammo,stocked);
 assert.deepEqual(target.ammo,empty);
 assert.ok(carriers.has(trainer.model));
 step(g,.1,{player:{launch:true,exercise:'lock',targetId:'launcher'}});
 assert.equal(g.projectiles.length,0);
 step(g,1/60,{player:{launch:true,exercise:'launch',targetId:'launcher'}});
 assert.equal(g.school.launches,1);
 assert.equal(student.ammo.conventional,11);
 assert.equal(student.missileCooldown,20);
});

test('restarting the intercept drill cannot bypass the trainer’s launch interval',()=>{
 const g=createGame('flight-school'),input={player:{exercise:'intercept'}};
 step(g,1,input);
 assert.ok(g.school.drillId!=null);
 step(g,1,{player:{exercise:'launch'}});
 step(g,1,input);
 assert.equal(g.school.drillId,undefined);
});
