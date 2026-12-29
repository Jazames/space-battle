import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,step} from '../src/sim.js';
import {destroy} from '../src/combat.js';
import {sanitizeCommand} from '../src/commands.js';
import {createSimulationRunner} from '../src/simulation-runner.js';
import {SnapshotEncoder,SnapshotDecoder} from '../src/snapshot-wire.js';
import {SnapshotBuffer} from '../src/snapshot-buffer.js';

const models={player:'white-cat',enemy:'Lonestar',guest2:'Heian-Maru',guest3:'Fast-Burn-Liner'};
const match=()=>createGame('multiplayer',{models});

test('four pilots receive independent sensor tracks, controls and missile locks',()=>{
 const game=match(),run=createSimulationRunner();
 const result=run({generation:1,game,dt:.1,includeGuest:['enemy','guest2','guest3'],inputs:{
  enemy:sanitizeCommand({targetId:'guest2',throttle:.3}),
  guest2:sanitizeCommand({targetId:'guest3',launch:true,missile:'emp'}),
  guest3:sanitizeCommand({targetId:'guest3',fire:true})
 }});
 assert.equal(result.guests.enemy.own.throttle,.3);
 assert.equal(result.guests.guest3.own.shotsFired,1);
 assert.equal(result.guests.enemy.contact.id,'guest2');
 assert.equal(result.guests.guest2.contact.id,'guest3');
 assert.equal(result.guests.guest3.contact.id,'player');
 assert.equal(game.projectiles.find(p=>p.kind==='missile').targetId,'guest3');
 for(const s of [result.own,...Object.values(result.guests)]){
  assert.equal(s.own.model,models[s.own.id]);
  assert.equal(s.contacts.length,3);
  assert.ok(s.contacts.every(c=>c.observationTime>0&&c.id!==s.own.id));
 }
 assert.equal(sanitizeCommand({targetId:'__proto__'}).targetId,undefined);
 assert.notEqual(game.rivals.player.enemy,game.rivals.guest2.enemy);
});

test('guest deltas and render buffer retain every other ship and selected target',()=>{
 const g=match(),encoder=new SnapshotEncoder(),decoder=new SnapshotDecoder(),buffer=new SnapshotBuffer();
 for(let i=0;i<3;i++){
  step(g,.05,{guest2:{targetId:i?'guest3':'enemy'}});
  const s=snapshot(g,'guest2');
  encoder.send(s,packet=>{
   const decoded=decoder.decode(packet);
   assert.deepEqual(decoded,JSON.parse(JSON.stringify(s)));
   buffer.push(decoded,i*50);return true;
  });
  const rendered=buffer.sample(i*50+25);
  assert.equal(rendered.ships.length,4);
  assert.equal(rendered.contact.id,s.contact.id);
  assert.equal(rendered.contacts.find(c=>c.id===s.contact.id),rendered.contact);
 }
});

test('a lost target does not freeze a surviving pilot or end a free-for-all early',()=>{
 const g=match();
 destroy(g,g.ships[1],'player');
 assert.equal(g.status,'active');
 for(let i=0;i<9;i++)step(g,1);
 assert.equal(snapshot(g).status,'active');
 assert.equal(snapshot(g,'enemy').status,'defeat');
 step(g,.05,{player:{throttle:.5}});
 assert.equal(g.ships[0].throttle,.5);
 assert.equal(snapshot(g).contact.id,'guest2');
 for(const s of g.ships.slice(2))destroy(g,s,'player');
 for(let i=0;i<9;i++)step(g,1);
 assert.equal(snapshot(g).status,'victory');
});

test('only the host gets a resumable checkpoint and ship tracks retain identity',()=>{
 const run=createSimulationRunner(),original=match();
 const result=run({generation:1,game:original,dt:.1,includeGuest:['guest2'],checkpoint:true,
  inputs:{guest2:{targetId:'guest3',launch:true,missile:'conventional'}}});
 const restored=structuredClone(result.checkpoint);
 assert.equal(restored.tracks.guest2,restored.rivals.guest2.guest3);
 assert.equal(restored.projectiles[0].targetId,'guest3');
 assert.equal(result.guests.guest2.checkpoint,undefined);
 const after=run({generation:1,dt:.1});
 const resumed=createSimulationRunner()({generation:2,game:restored,dt:.1});
 assert.deepEqual(after.own,resumed.own);
 assert.equal(after.checkpoint,undefined);
});
