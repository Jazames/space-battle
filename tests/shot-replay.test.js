import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {SnapshotEncoder,SnapshotDecoder} from '../src/snapshot-wire.js';
import {splitRound} from '../src/combat.js';
import {fragmentVelocity} from '../src/shot-seed.js';
const fire=g=>step(g,1/60,{player:{fire:true,shot:{size:'fine',delay:0,dispersion:.03}},enemy:{}});
const send=(e,d,s)=>{let packet,wire;e.send(s,(p,w)=>{packet=JSON.parse(w);wire=w;return true;});return {packet,wire,state:d.decode(packet)};};
test('seeded spread is reproducible and random access agrees with every authoritative shard',()=>{
 const p={seed:123456,fragmentCount:1536,velocity:[8000,200,50],launchVelocity:[3,2,1],position:[1,2,3],dispersion:.03,size:'fine'};
 const a=splitRound({nextId:1},structuredClone(p)),b=splitRound({nextId:9000},structuredClone(p));
 for(let i=0;i<a.length;i++){assert.deepEqual(a[i].velocity,b[i].velocity);assert.deepEqual(a[i].velocity,fragmentVelocity(p,i));}
 assert.notDeepEqual(fragmentVelocity({...p,seed:123457},0),a[0].velocity);
});
test('shot event replaces moving shard packets and replays orbital flight through corrections',()=>{
 const g=createGame(),e=new SnapshotEncoder(),d=new SnapshotDecoder();fire(g);
 let result=send(e,d,snapshot(g));assert.ok(result.state);assert.equal(result.packet.state.projectiles.length,0);
 const flight=Object.values(result.packet.state.shotFlights)[0];assert.equal(flight.checkpoint.shards.length,0);assert.equal(flight.spec.count,1536);
 let bytes=0,plain=0;const oldEncoder=new SnapshotEncoder();
 for(let tick=0;tick<150;tick++){step(g,1/60,{enemy:{}});if(tick%3)continue;const expected=snapshot(g);result=send(e,d,expected);assert.ok(result.state);bytes+=result.wire.length;oldEncoder.send({...expected,shotFlights:{}},(p,w)=>{plain+=w.length;return true;});
  const restored=new Map(result.state.projectiles.map(p=>[p.id,p]));for(const p of expected.projectiles){const r=restored.get(p.id);assert.ok(r);assert.ok(Math.hypot(...p.position.map((v,i)=>v-r.position[i]))<.02);}
 }
 console.log({seededBytes:bytes,positionBytes:plain});assert.ok(bytes<plain*.75,'seeded events should reduce total snapshot traffic');
 const fresh=send(new SnapshotEncoder(),new SnapshotDecoder(),snapshot(g));assert.ok(fresh.state);assert.equal(fresh.state.projectiles.length,snapshot(g).projectiles.length);
});
test('enemy seeds are withheld during blackout and absent sensor confirmation',()=>{
 const g=createGame();fire(g);g.ships[1].sensorBlackout=10;let s=snapshot(g,'enemy');assert.deepEqual(s.shotFlights,{});assert.equal(s.projectiles.length,0);
 g.ships[1].sensorBlackout=0;g.ships[1].railgunAlerts=[];assert.deepEqual(snapshot(g,'enemy').shotFlights,{});
});
test('host removals end reconstructed shards and malformed versions fail closed',()=>{
 const g=createGame(),e=new SnapshotEncoder(),d=new SnapshotDecoder();fire(g);const first=send(e,d,snapshot(g));const id=first.state.projectiles[0].id;
 g.projectiles=g.projectiles.filter(p=>p.id!==id);assert.ok(!send(e,d,snapshot(g)).state.projectiles.some(p=>p.id===id));
 const bad=structuredClone(first.packet);Object.values(bad.state.shotFlights)[0].spec.version=99;assert.equal(new SnapshotDecoder().decode(bad),null);
 g.projectiles=[];step(g,1/60,{enemy:{}});const end=send(e,d,snapshot(g));assert.equal(end.state.projectiles.length,0);assert.equal(d.replay.shots.size,0);
});

test('delayed breakup changes one replayed round into fragments at the host time',()=>{
 const g=createGame(),e=new SnapshotEncoder(),d=new SnapshotDecoder();step(g,1/60,{player:{fire:true,shot:{size:'medium',delay:.307,dispersion:.12}},enemy:{}});
 let out=send(e,d,snapshot(g));assert.equal(out.state.projectiles.length,1);assert.equal(out.state.projectiles[0].kind,'round');assert.equal(out.packet.state.projectiles.length,0);
 for(let i=0;i<30;i++){step(g,1/60,{enemy:{}});out=send(e,d,snapshot(g));assert.ok(out.state);const actual=snapshot(g).projectiles;assert.equal(out.state.projectiles.length,actual.length);for(const p of actual){const q=out.state.projectiles.find(q=>q.id===p.id);assert.ok(q);assert.ok(Math.hypot(...p.position.map((v,j)=>v-q.position[j]))<.02);}}
 assert.ok(out.state.projectiles.every(p=>p.kind==='fragment'));
});
test('failed send and duplicate packet cannot advance replay; a fresh baseline recovers',()=>{
 const g=createGame(),e=new SnapshotEncoder(),d=new SnapshotDecoder();fire(g);const first=send(e,d,snapshot(g));assert.ok(first.state);assert.equal(d.decode(first.packet),null);step(g,.1,{enemy:{}});
 const seq=e.sequence;assert.equal(e.send(snapshot(g),()=>false),false);assert.equal(e.sequence,seq);assert.ok(send(e,d,snapshot(g)).state);
 d.reset();step(g,.1,{enemy:{}});assert.equal(send(e,d,snapshot(g)).state,null);e.reset();assert.ok(send(e,d,snapshot(g)).state);
});
