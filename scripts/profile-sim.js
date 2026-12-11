import {performance} from 'node:perf_hooks';
import {createGame,step,snapshot} from '../src/sim.js';
import {SnapshotEncoder} from '../src/snapshot-wire.js';
// Includes guest snapshot serialization at the application's 20 Hz send rate.
for(const mode of ['idle','fragment-heavy']){
 const encoder=new SnapshotEncoder();const g=createGame();g.ships[1].position[2]=10000000;if(process.env.DISABLE_OPTIMIZATIONS==='1')g.optimizations=false;
 const samples=[];let peak=0,maxSnapshotBytes=0,oversizedSnapshots=0;
 for(let i=0;i<Number(process.env.PROFILE_FRAMES||3600);i++){
  const start=performance.now();
  step(g,1/60,mode==='idle'?{}:{player:{fire:true,shot:{size:'fine',dispersion:.12,delay:0}},enemy:{fire:true,shot:{size:'fine',dispersion:.12,delay:0}}});
  if(i%3===0){let bytes=0;encoder.send(snapshot(g,'enemy'),(packet,encoded)=>{bytes=Buffer.byteLength(encoded);return true;});maxSnapshotBytes=Math.max(maxSnapshotBytes,bytes);if(bytes>256*1024)oversizedSnapshots++;}
  samples.push(performance.now()-start);peak=Math.max(peak,g.projectiles.length);
 }
 samples.sort((a,b)=>a-b);
 console.log(JSON.stringify({mode,frames:samples.length,meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[Math.floor(samples.length*.95)],maxMs:samples.at(-1),peakProjectiles:peak,retiredFragments:g.retiredFragments||0,sharedGravityFragments:g.sharedGravityFragments||0,maxSnapshotBytes,oversizedSnapshots}));
}
