import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,step} from '../src/sim.js';
import {projectileSnapshot,restoreViews,transferBuffers} from '../src/projectile-snapshot.js';
import {createSimulationRunner} from '../src/simulation-runner.js';
import {SnapshotDecoder,SnapshotEncoder} from '../src/snapshot-wire.js';

function transfer(result){
 const buffers=transferBuffers(result);
 assert.ok(buffers.length>=2);
 const reply=structuredClone(result,{transfer:buffers});
 assert.ok(buffers.every(b=>b.byteLength===0));
 return restoreViews(reply);
}

test('local worker transfer preserves interleaved tracer, missile and warning details',()=>{
 const base={position:[-2e10-.125,1.25,Math.PI],velocity:[18000.33,-.01,42.1],owner:'player'};
 const visible=[
  {...base,id:1,kind:'fragment',shotId:4},
  {...base,id:2,kind:'missile',targetId:'enemy',forward:[0,0,1],burning:true,burnRemaining:282},
  {...base,id:3,kind:'round',owner:'enemy',shotId:2,estimated:true,observationTime:0},
  {...base,id:4,kind:'missile',owner:'enemy',targetId:'secret'},
  {...base,id:5,kind:'fragment',owner:'guest2',estimated:true,observationTime:2.3}
 ];
 const incoming=[{id:3,shotId:2,eta:0,closestApproach:.1,predicted:true},
  {id:4,shotId:undefined,eta:1e8,closestApproach:0,predicted:true}];
 const result=transfer({own:projectileSnapshot(visible,incoming,'player',true)});
 assert.deepEqual(result.own,projectileSnapshot(visible,incoming,'player',false));
 assert.equal(result.own.projectiles[3].targetId,undefined);
 assert.equal(result.own.projectiles[1].targetId,'enemy');
});

test('restore worker views without detaching live physics or sending unseen enemy shards',()=>{
 const game=createGame('multiplayer',{models:{player:'Fast-Burn-Liner',guest2:'Black-Cat'}});
 game.ships[2].sensorBlackout=10;
 step(game,.1,{player:{fire:true,launch:true,shot:{size:'fine',delay:0}},
  enemy:{fire:true,shot:{size:'medium',delay:1}}});
 const run=createSimulationRunner({pack:true});
 const message={generation:1,dt:0,includeGuest:['enemy','guest2']};
 const result=transfer(run({...message,game,checkpoint:true}));
 const normal=snapshot(game);
 assert.deepEqual(result.own,{...normal,shotFlights:{}});
 assert.ok(result.own.incoming.length);
 assert.deepEqual(result.guests.enemy,snapshot(game,'enemy'));
 assert.deepEqual(result.guests.guest2,snapshot(game,'guest2'));
 assert.deepEqual(result.guests.guest2.projectiles,[]);
 assert.deepEqual(result.guests.guest2.shotFlights,{});
 assert.equal(result.checkpoint.projectiles.length,game.projectiles.length);
 assert.ok(Object.keys(result.guests.enemy.shotFlights).length);
 let packet;
 new SnapshotEncoder().send(result.guests.enemy,(_,encoded)=>{packet=JSON.parse(encoded);return true;});
 assert.ok(new SnapshotDecoder().decode(packet));
 const next=transfer(run({...message,dt:1/60}));
 assert.ok(next.own.time>result.own.time);
 assert.deepEqual(next.own.projectiles,snapshot(game).projectiles);
});
