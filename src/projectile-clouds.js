import {MISSILE_MAX_ACCELERATION} from './missile-motor.js';
// Keep instantaneous bounds for the next gravity step and sensor history.
// Only collision filtering and retirement use the union of both endpoints.
export function resetBounds(c){
 c.remaining=0;
 c.firstExpiry=Infinity;
 for(let j=0;j<3;j++){
  c.min[j]=c.vmin[j]=Infinity;
  c.max[j]=c.vmax[j]=-Infinity;
  c.velocity[j]=0;
 }
}
export function includeShard(c,p){
 const life=(p.lifetime||35)-p.age;
 c.remaining=Math.max(c.remaining,life);
 c.firstExpiry=Math.min(c.firstExpiry,life);
 for(let j=0;j<3;j++){
  const x=p.position[j],v=p.velocity[j];
  c.min[j]=Math.min(c.min[j],x);
  c.max[j]=Math.max(c.max[j],x);
  c.vmin[j]=Math.min(c.vmin[j],v);
  c.vmax[j]=Math.max(c.vmax[j],v);
  c.velocity[j]+=v;
 }
}
export function projectileClouds(projectiles,starts,index=true){
 const groups=new Map(),byId=new Map();
 for(const p of projectiles){
  if(p.kind!=='fragment'&&p.kind!=='round')continue;
  const key=p.shotId??('p'+p.id);
  let c=groups.get(key);
  if(!c){
   c={id:key,shards:[],min:[],max:[],vmin:[],vmax:[],velocity:[]};
   resetBounds(c);
   groups.set(key,c);
  }
  c.shards.push(p);
  if(index)byId.set(p.id,c);
  includeShard(c,p);
  const before=starts?.get(p.id);
  if(before)for(let j=0;j<3;j++){
   c.min[j]=Math.min(c.min[j],before[j]);
   c.max[j]=Math.max(c.max[j],before[j]);
  }
 }
 return {groups,byId};
}
export function cloudOverlaps(c,before,after,radius){for(let j=0;j<3;j++)if(c.max[j]<Math.min(before[j],after[j])-radius||c.min[j]>Math.max(before[j],after[j])+radius)return false;return true;}
// The swept bounds apply only to this physics interval. Preserve world
// order for simultaneous contacts and rebuild after every fuse split.
export function filterCloudTargets(clouds,ships,old,missiles,starts){
 for(const c of clouds.groups.values()){
  c.ships=ships.filter(s=>cloudOverlaps(c.swept??c,old[s.id],s.position,s.radius+.01));
  c.missiles=missiles.filter(p=>cloudOverlaps(c.swept??c,starts.get(p.id),p.position,10));
 }
}
export function canRetireCloud(c,targets,gravityBound){
 if(!Number.isFinite(gravityBound)||c.shards[0].kind!=='fragment'||c.shards[0].shotId===undefined)return false;
 const t=Math.max(0,c.remaining),box=c.swept??c;
 return targets.every(target=>{const r=target.radius||140,a=gravityBound+(target.reachAcceleration||0),launch=target.launchSpeed||0;
  for(let j=0;j<3;j++){const high=box.min[j]-target.position[j]-r,low=target.position[j]-box.max[j]-r;
   // Concave lower bound: positive endpoints prove separation for the whole lifetime.
   if(high>0&&c.vmin[j]>target.velocity[j]&&high+(c.vmin[j]-target.velocity[j]-launch)*t-.5*a*t*t>0)return true;
   if(low>0&&c.vmax[j]<target.velocity[j]&&low+(target.velocity[j]-c.vmax[j]-launch)*t-.5*a*t*t>0)return true;
  }return false;
 });
}
export function retirementTargets(g,missiles=g.projectiles.filter(p=>p.kind==='missile')){return [...g.ships.filter(s=>s.hull>0).map(s=>({...s,launchSpeed:2000,reachAcceleration:12*9.80665+MISSILE_MAX_ACCELERATION+(s.rcs?.thrusters||[]).reduce((a,j)=>a+j.maxForce,0)/(s.mass||80000)})),...missiles.map(p=>({...p,reachAcceleration:MISSILE_MAX_ACCELERATION}))];}
export function retirementGravityBound(g,field,clouds){const primary=2*g.environment.mu/g.environment.radius**2;if(!field)return primary;let radius=0,horizon=0,speed=0;for(const c of clouds.values()){horizon=Math.max(horizon,c.remaining);for(const p of c.shards){radius=Math.max(radius,Math.hypot(...p.position));speed=Math.max(speed,Math.hypot(...p.velocity));}}for(const s of g.ships){radius=Math.max(radius,Math.hypot(...s.position));speed=Math.max(speed,Math.hypot(...s.velocity));}
 // Bound excursions and parent motion conservatively; skip retirement if this
 // cannot establish a safe lower distance to the parent over the remaining life.
 const parentDistance=Math.hypot(...field.parent),margin=radius+(speed+100000)*horizon+500*horizon*horizon,min=parentDistance-margin;
 return min>0?primary+4*field.parentMu/(min*min):Infinity;
}
