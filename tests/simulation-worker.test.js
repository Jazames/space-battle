import test from 'node:test';import assert from 'node:assert/strict';import {Worker} from 'node:worker_threads';import {once} from 'node:events';import {createGame} from '../src/sim.js';import {SimulationClient} from '../src/simulation-client.js';
test('real worker advances authoritative simulation and returns only viewer snapshots',async()=>{const url=new URL('../src/simulation-runner.js',import.meta.url).href,worker=new Worker(`const {parentPort,workerData}=require('node:worker_threads');import(workerData).then(({createSimulationRunner})=>{const run=createSimulationRunner();parentPort.on('message',m=>parentPort.postMessage(run(m)));});`,{eval:true,workerData:url});try{const game=createGame(),reply=once(worker,'message');worker.postMessage({generation:1,game,dt:.05,inputs:{player:{fire:true,shot:{size:'fine',delay:0}}},includeGuest:true});const [s]=await reply;assert.equal(s.generation,1);assert.ok(s.own.time>.04);assert.equal(s.metrics.projectiles,1536);assert.ok(s.own.projectiles.length<=96);assert.ok(s.guest);assert.equal(s.game,undefined);}finally{await worker.terminate();}});
test('worker bridge bounds queue length and rejects old-generation responses after reset',()=>{class Fake{postMessage(m){this.sent??=[];this.sent.push(structuredClone(m));}terminate(){}}const results=[],client=new SimulationClient(v=>results.push(v),e=>assert.fail(e),Fake);client.reset({name:'first'});assert.equal(client.advance(.05,{},'standard',false),true);assert.equal(client.advance(.05,{},'standard',false),false);const old=client.generation;client.reset({name:'next'});client.advance(.05,{},'standard',false);client.worker.onmessage({data:{generation:old}});assert.equal(results.length,0);assert.equal(client.busy,true);client.worker.onmessage({data:{generation:client.generation}});assert.equal(results.length,1);assert.equal(client.busy,false);client.dispose();});
test('a late result releases only whole pending ticks, once, with current controls',()=>{
 class Fake{
  sent=[];
  postMessage(m){this.sent.push(structuredClone(m));}
  finish(){this.onmessage({data:{generation:this.sent.at(-1).generation}});}
 }
 let launch=true;
 const dispatch=dt=>{
  const due=client.takeElapsed(dt);
  if(due){
   assert.ok(client.advance(due,{player:{launch}}));
   launch=false;
  }
 };
 const client=new SimulationClient(()=>dispatch(),assert.fail,Fake),tick=1/60;
 client.reset({});
 dispatch(tick);
 dispatch(tick/2);
 dispatch(tick);
 assert.equal(client.worker.sent.length,1);
 client.worker.finish();
 assert.deepEqual(client.worker.sent.map(m=>[m.dt,m.inputs.player.launch]),[[tick,true],[tick,false]]);
 client.worker.finish();
 assert.equal(client.worker.sent.length,2);
 dispatch(tick/2);
 assert.equal(client.worker.sent.at(-1).dt,tick);
 assert.equal(client.worker.sent.length,3);
 dispatch(.5);
 client.worker.finish();
 assert.equal(client.worker.sent.at(-1).dt,.1);
 dispatch(tick);
 client.reset({});
 client.worker.finish();
 assert.equal(client.takeElapsed(),0);
 assert.equal(client.worker.sent.length,4);
});
