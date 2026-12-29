import test from 'node:test';
import assert from 'node:assert/strict';
import {GuestRoom,HostRoom,readCode} from '../src/multiplayer-room.js';

class Link {
 async host(){
  this.id=crypto.randomUUID();this.state='awaiting-answer';
  return JSON.stringify({sdp:'v=0\r\na=candidate:123\r\na=end-of-candidates\r\n',id:this.id});
 }
 async join(signal){
  return JSON.stringify({id:JSON.parse(signal).id,model:this.localModel});
 }
 async accept(text){
  const answer=JSON.parse(text);assert.equal(answer.id,this.id);
  this.remoteModel=answer.model;
  this.state='connected';this.onState(this.state);
 }
 close(){this.state='closed';this.onState?.('closed');}
}
const newGuest=(args={})=>new GuestRoom({Link,...args});

test('one invite handles three independent replies in any order without competing ICE checks',async()=>{
 const host=new HostRoom({Link});
 const invite=await host.offer();
 assert.ok(!invite.includes('candidate:'));
 const guests=['Lonestar','Black-Cat','Fast-Burn-Liner'].map(model=>newGuest({model}));
 const replies=await Promise.all(guests.map(g=>g.join(invite)));
 for(const i of [2,0,1]){
  await host.accept(replies[i]);
  await assert.rejects(host.accept(replies[i]),/already/);
 }
 assert.deepEqual(host.models,{player:'white-cat',enemy:'Fast-Burn-Liner',guest2:'Lonestar',guest3:'Black-Cat'});
 assert.ok(host.ready);
 await assert.rejects(host.accept(await newGuest().join(invite)),/No open/);
 assert.equal(host.links.size,3);
 host.close();
});

test('bad and stale codes preserve live links and unclaimed slots',async()=>{
 const host=new HostRoom({Link}),invite=await host.offer();
 const a=newGuest(),b=newGuest();
 await host.accept(await a.join(invite));
 const link=host.links.get('enemy');
 const stale=await b.join(invite);
 const fresh=await host.offer();
 for(const code of [stale,invite,'{}','bad','x'.repeat(300000)])await assert.rejects(host.accept(code));
 assert.throws(()=>readCode(stale,'invite'),/invite code/);
 assert.equal(host.links.get('enemy'),link);
 assert.equal(host.pending.length,2);
 await host.accept(await b.join(fresh));
 assert.equal(host.roster.length,2);
});

test('locked matches reserve the original pilot and ship across a new handshake',async()=>{
 const host=new HostRoom({Link}),invite=await host.offer(),guest=newGuest({model:'Lonestar'});
 await host.accept(await guest.join(invite));host.locked=true;
 host.links.get('enemy').close();assert.ok(!host.ready);
 const reconnect=await host.offer();
 assert.equal(readCode(reconnect,'invite').signals.length,1);
 await assert.rejects(host.accept(await newGuest().join(reconnect)),/returning/);
 await host.accept(await newGuest({pilot:guest.pilot}).join(reconnect));
 assert.equal(host.models.enemy,'Lonestar');
 assert.ok(host.ready);
 const restored=new HostRoom({Link,locked:true,room:host.room,roster:structuredClone(host.roster)});
 await restored.accept(await newGuest({pilot:guest.pilot}).join(await restored.offer()));
 assert.ok(restored.ready);assert.deepEqual(restored.models,host.models);
});

test('guest closes all unused candidates after handshake and ignores their messages',async()=>{
 const host=new HostRoom({Link}),messages=[],g=newGuest({onMessage:m=>messages.push(m)});
 await g.join(await host.offer());
 const links=[...g.links];links[2].onState('connected');
 assert.equal(g.peer,links[2]);assert.equal(links[0].state,'closed');assert.equal(links[1].state,'closed');
 for(const [i,l] of links.entries())l.onMessage(i);
 assert.deepEqual(messages,[2]);
});

test('single-guest fallback includes host candidates and preserves connected pilots',async()=>{
 const h=new HostRoom({Link});
 await h.accept(await newGuest().join(await h.offer()));
 const active=h.links.get('enemy');
 const invite=await h.offer({single:true});
 assert.equal(readCode(invite,'invite').signals.length,1);
 assert.ok(invite.includes('candidate:'));
 await h.accept(await newGuest().join(invite));
 assert.equal(h.links.get('enemy'),active);
 assert.ok(h.ready);
});

test('an unfinished handshake blocks launch until it succeeds or times out',async()=>{
 const h=new HostRoom({Link}),invite=await h.offer();
 await h.accept(await newGuest().join(invite));
 const g=newGuest();
 h.pending[1].accept=async function(){this.state='connecting';};
 await h.accept(await g.join(invite));
 assert.equal(h.ready,false);
 h.cancelAttempt(g.pilot);
 assert.equal(h.ready,true);assert.equal(h.links.size,1);
});
