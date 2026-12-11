import test from 'node:test';
import assert from 'node:assert/strict';
import {SnapshotEncoder,SnapshotDecoder} from '../src/snapshot-wire.js';
import {SnapshotBuffer} from '../src/snapshot-buffer.js';
import {createGame,snapshot,step} from '../src/sim.js';
import {PeerLink} from '../src/network.js';
const json=value=>JSON.parse(JSON.stringify(value));
const frame=(time,x=time*10)=>({time,own:{id:'own',position:[x,0,0],velocity:[10,0,0],blackout:0,sensorBlackout:0,sensors:100},contact:{id:'enemy',position:[x+100,0,0],velocity:[10,0,0],firm:true,observationTime:0},projectiles:[]});
test('serialized full and delta snapshots carry the exact bounded match epoch',()=>{
 const encoder=new SnapshotEncoder(),epoch='match-"epoch"-☄';
 for(let i=0;i<2;i++)assert.equal(encoder.send(frame(i),(packet,encoded)=>{assert.equal(packet.matchId,epoch);assert.deepEqual(JSON.parse(encoded),packet);assert.equal(packet.base,i);return true;},epoch),true);
 const sequence=encoder.sequence;for(const invalid of ['x'.repeat(129),null,42])assert.equal(encoder.send(frame(3),()=>assert.fail('invalid epoch sent'),invalid),false);assert.equal(encoder.sequence,sequence);
});
test('snapshot wire roundtrips viewer state with materially smaller subsequent packets',()=>{
 const game=createGame('multiplayer'),enc=new SnapshotEncoder(),dec=new SnapshotDecoder();let first,second;
 const s=snapshot(game,'enemy');enc.send(s,p=>(first=p,true));assert.deepEqual(dec.decode(first),json(s));
 step(game,1/60,{});const next=snapshot(game,'enemy');enc.send(next,p=>(second=p,true));assert.deepEqual(dec.decode(second),json(next));
 assert.ok(JSON.stringify(second).length<JSON.stringify({type:'snapshot',snapshot:next}).length*.8);
 assert.ok(JSON.stringify(first).length<JSON.stringify(s).length);
});
test('manual reconnect replaces transport and invalid pasted offers leave it intact',async()=>{
 const peer=new PeerLink();let closed=false;peer.pc={close(){closed=true;}};peer.ready=true;peer.host=async()=>{assert.equal(peer.pc,null);assert.equal(peer.ready,false);return 'new offer';};assert.equal(await peer.reconnectHost(),'new offer');assert.equal(closed,true);
 peer.pc={close(){throw new Error('must stay open');}};await assert.rejects(peer.reconnectJoin('bad json'),/complete signaling/);assert.ok(peer.pc);peer.pc=null;peer.close();
});
test('failed sends do not advance delta base; stale and invalid packets preserve state',()=>{
 const enc=new SnapshotEncoder(),dec=new SnapshotDecoder();let p;enc.send(frame(0),v=>(p=v,true));assert.equal(dec.decode(p).time,0);
 enc.send(frame(1),()=>false);enc.send(frame(2),v=>(p=v,true));assert.equal(p.base,1);assert.equal(dec.decode(p).time,2);assert.equal(dec.decode(p),null);
 assert.equal(dec.decode({type:'snapshot-wire',version:1,seq:3,base:2,patch:[[['own','__proto__','x'],1]]}),null);
 assert.equal(dec.sequence,2);enc.reset();dec.reset();enc.send(frame(3),v=>(p=v,true));assert.equal(p.base,0);assert.equal(dec.decode(p).time,3);
});
test('missing baseline fails closed until reset/full snapshot',()=>{
 const enc=new SnapshotEncoder(),dec=new SnapshotDecoder();enc.send(frame(0),()=>true);let p;enc.send(frame(1),v=>(p=v,true));assert.equal(dec.decode(p),null);enc.reset();enc.send(frame(1),v=>(p=v,true));assert.equal(dec.decode(p).time,1);
});
test('first snapshot renders immediately, interpolation and outages stay bounded',()=>{
 const b=new SnapshotBuffer();assert.equal(b.sample(0),null);assert.ok(b.push(frame(0),0));assert.equal(b.sample(0).own.position[0],0);
 b.push(frame(.1,1),100);assert.equal(b.sample(125).own.position[0],.5);assert.equal(b.sample(10000).own.position[0],2);assert.equal(b.push(frame(.05),110),false);
 b.reset();assert.equal(b.sample(1000),null);
});
test('new blackout, lost contacts and vanished projectiles take effect immediately',()=>{
 const b=new SnapshotBuffer();const a=frame(0);a.projectiles=[{id:'p',position:[20,0,0],velocity:[10,0,0]}];b.push(a,0);
 const next=frame(.1,1);next.own.sensorBlackout=2;next.contact={...next.contact,firm:false,hull:undefined,position:[101,0,0]};b.push(next,100);
 const out=b.sample(100);assert.equal(out.own.sensorBlackout,2);assert.equal(out.contact.firm,false);assert.equal(out.contact.hull,undefined);assert.deepEqual(out.contact.position,[101,0,0]);assert.deepEqual(out.projectiles,[]);
});
test('moving firm sensor observations interpolate despite advancing observation timestamps',()=>{
 const b=new SnapshotBuffer();const a=frame(0),next=frame(.1,1);a.contact.observationTime=0;next.contact.observationTime=.1;next.contact.position=[103,0,0];next.contact.velocity=[30,0,0];b.push(a,0);b.push(next,100);
 const out=b.sample(125);assert.equal(out.contact.position[0],101.5);assert.equal(out.own.position[0],.5);assert.equal(out.range,101);assert.equal(out.relativeSpeed,10);assert.equal(out.renderTime,.05);assert.equal(out.time,.1);assert.equal(out.contact.observationTime,.1);
});
test('lost and reacquired tracks establish fresh interpolation history',()=>{
 const b=new SnapshotBuffer();b.push(frame(0),0);const lost=frame(.1);lost.contact.firm=false;lost.contact.position=[500,0,0];b.push(lost,100);assert.equal(b.sample(100).contact.position[0],500);
 const regained=frame(.2);regained.contact.position=[900,0,0];b.push(regained,200);assert.equal(b.sample(200).contact.position[0],900);assert.equal(b.frames.length,1);
 assert.equal(b.push(frame(.3),150),false);
});
test('equal-time blackout changes retain a renderable immediate snapshot',()=>{
 const b=new SnapshotBuffer();b.push(frame(0),0);const s=frame(0);s.own.blackout=1;b.push(s,50);assert.equal(b.sample(50).own.blackout,1);assert.equal(b.frames.length,1);
});
test('periodic full baselines recover missing delta history',()=>{
 const enc=new SnapshotEncoder(),dec=new SnapshotDecoder();let packet;for(let i=0;i<40;i++)enc.send(frame(i),p=>(packet=p,true));assert.equal(packet.base,0);assert.equal(dec.decode(packet).time,39);
});
test('snapshot backpressure rejects queued updates before transport saturation',()=>{
 const p=new PeerLink();p.ready=true;p.channel={readyState:'open',bufferedAmount:128*1024+1,send(){throw new Error('should skip');},close(){}};assert.equal(p.send({type:'snapshot-wire'}),false);assert.equal(p.ready,true);p.close();
});
