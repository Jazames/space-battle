const capture=p=>({id:p.id,shotId:p.shotId,fragmentIndex:p.fragmentIndex,kind:p.kind,visual:p.visual,owner:p.owner,payload:p.payload,size:p.size,forward:p.forward?[...p.forward]:undefined,burning:p.burning,burnRemaining:p.burnRemaining,guidance:p.guidance,position:[...p.position],velocity:[...p.velocity]});
export function captureProjectiles(g){
 const out=[],clouds=new Map();
 for(const p of g.projectiles){if(g.optimizations===false||p.kind!=='fragment'||p.shotId===undefined){out.push(capture(p));continue;}let c=clouds.get(p.shotId);if(!c){c={shards:[],near:false,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],velocity:[0,0,0]};clouds.set(p.shotId,c);}c.shards.push(p);for(let i=0;i<3;i++){c.min[i]=Math.min(c.min[i],p.position[i]);c.max[i]=Math.max(c.max[i],p.position[i]);c.velocity[i]+=p.velocity[i];}}
 for(const [id,c] of clouds){
  c.near=g.ships.some(s=>{let d2=0;for(let i=0;i<3;i++){const d=Math.max(0,c.min[i]-s.position[i],s.position[i]-c.max[i]);d2+=d*d;}return d2<5000**2;});
  if(c.near){for(const p of c.shards)out.push(capture(p));continue;}
  const center=c.min.map((v,i)=>(v+c.max[i])*.5),radius=Math.hypot(...c.max.map((v,i)=>(v-c.min[i])*.5));
  out.push({id:'cloud:'+id,shotId:id,owner:c.shards[0].owner,kind:'fragment-cloud',position:center,velocity:c.velocity.map(v=>v/c.shards.length),cloudRadius:radius,samples:c.shards.filter(p=>p.visual!==false).map(capture)});
 }
 return out;
}
