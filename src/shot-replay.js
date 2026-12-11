import {fragmentVelocity,SHOT_VERSION} from './shot-seed.js';
import {orbitalStep,prepareGravity} from './orbital.js';
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export class ShotReplay{
 constructor(){this.reset();}
 reset(){this.shots=new Map();}
 restore(snapshot){
  const flights=snapshot.shotFlights||{},entries=Object.entries(flights);
  if(entries.length>128)throw Error('Too many shot events');
  for(const [id,f] of entries){const s=f.spec,c=f.checkpoint;
   if(s?.version!==SHOT_VERSION||!['round','fragment'].includes(s.phase)||String(s.shotId)!==id||!Number.isSafeInteger(s.seed)||s.seed<0||s.seed>4294967295||!Number.isInteger(s.count)||s.count<1||s.count>1536||!Number.isSafeInteger(s.baseId)||!vector(s.position)||!vector(s.velocity)||!vector(s.launchVelocity)||!Number.isFinite(s.dispersion)||s.dispersion<0||s.dispersion>.12||!Number.isFinite(s.time)||!Array.isArray(f.indices)||f.indices.length>96||new Set(f.indices).size!==f.indices.length||f.indices.some(i=>!Number.isInteger(i)||i<0||i>=s.count))throw Error('Invalid seeded shot');
   if(!c||!Number.isFinite(c.time)||snapshot.time-c.time>2.1||c.time>snapshot.time||!Array.isArray(c.shards)||c.shards.length>96||c.shards.some(v=>!Array.isArray(v)||v.length!==7||!v.every(Number.isFinite)||!Number.isInteger(v[0])||v[0]<0||v[0]>=s.count)||(c.shards.length===0?c.time!==s.time:f.indices.some(i=>!c.shards.some(v=>v[0]===i))))throw Error('Invalid shot checkpoint');
  }
  const result=[...(snapshot.projectiles||[])],env=snapshot.environment;
  if(entries.length&&(!Number.isFinite(env?.mu)||env.mu<0))throw Error('Invalid orbital environment');
  for(const [id,f] of entries){const spec=f.spec,checkpoint=f.checkpoint;
   let cached=this.shots.get(id);
   if(!cached||cached.checkpoint!==checkpoint.time||cached.seed!==spec.seed||cached.generation!==spec.time||cached.time>snapshot.time||f.indices.some(i=>!cached.shards.has(i))){
    cached={generation:spec.time,checkpoint:checkpoint.time,seed:spec.seed,time:checkpoint.time,shards:new Map()};
    for(const i of f.indices){const state={id:spec.baseId+i,shotId:spec.shotId,kind:spec.phase,owner:spec.owner,position:[...spec.position],velocity:spec.phase==='round'?[...spec.velocity]:fragmentVelocity(spec,i)};
     const c=checkpoint.shards.find(v=>v[0]===i);if(c){state.position=c.slice(1,4);state.velocity=c.slice(4,7);}cached.shards.set(i,state);}
    this.shots.set(id,cached);
   }
   // Integrate only display shards, using the host's fixed-step orbital model.
   while(snapshot.time-cached.time>1e-9){const dt=Math.min(1/60,snapshot.time-cached.time),epochOffset=(Date.parse(env.currentEpoch)-Date.parse(env.epoch))/1000||0,context=env.gravityContext?{...env.gravityContext,offset:cached.time-epochOffset}:null,start=prepareGravity(context),end=prepareGravity(context,dt);
    for(const p of cached.shards.values()){const next=orbitalStep(p.position,p.velocity,dt,env.mu,undefined,start,0,end);p.position=next.position;p.velocity=next.velocity;}
    cached.time+=dt;
   }
   for(const i of f.indices){const p=cached.shards.get(i);if(!p)throw Error('Missing shot shard');result.push({...p,position:[...p.position],velocity:[...p.velocity]});}
  }
  for(const id of this.shots.keys())if(!Object.hasOwn(flights,id))this.shots.delete(id);
  snapshot.projectiles=result;return snapshot;
 }
}
