import {projectileIndex} from './projectile-index.js';
function capture(p){
 const sample={id:p.id,shotId:p.shotId,fragmentIndex:p.fragmentIndex,kind:p.kind,visual:p.visual,owner:p.owner,payload:p.payload,size:p.size,forward:p.forward?[...p.forward]:undefined,burning:p.burning,burnRemaining:p.burnRemaining,guidance:p.guidance,position:[...p.position],velocity:[...p.velocity]};
 if(p.kind==='missile')sample.targetId=p.targetId;
 return sample;
}
export function captureProjectiles(g){
 if(g.optimizations===false)return g.projectiles.map(capture);
 const index=projectileIndex(g.projectiles),out=[];
 // Preserve the original observation order: individual objects, then
 // fragment clouds. Sensor channels resolve every nearby shard.
 for(const c of index.batches){
  const p=c.shards[0];
  if(p.kind!=='fragment'||p.shotId===undefined)out.push(capture(p));
 }
 for(const c of index.groups.values()){
  const first=c.shards[0];
  if(first.kind!=='fragment'||first.shotId===undefined)continue;
  const near=g.ships.some(s=>{
   let d2=0;
   for(let i=0;i<3;i++){
    const d=Math.max(0,c.min[i]-s.position[i],s.position[i]-c.max[i]);
    d2+=d*d;
   }
   return d2<5000**2;
  });
  if(near){for(const p of c.shards)out.push(capture(p));continue;}
  const center=c.min.map((v,i)=>(v+c.max[i])*.5);
  const radius=Math.hypot(...c.max.map((v,i)=>(v-c.min[i])*.5));
  out.push({id:'cloud:'+c.id,shotId:c.id,owner:first.owner,kind:'fragment-cloud',position:center,
   velocity:c.velocity.map(v=>v/c.shards.length),cloudRadius:radius,samples:c.visible.map(capture)});
 }
 return out;
}
