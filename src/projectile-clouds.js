import {MISSILE_MAX_ACCELERATION} from './missile-motor.js';
// Exact swept AABBs reject whole shots before any narrow-phase shard tests.
export function projectileClouds(projectiles,starts,index=true){const groups=new Map(),byId=new Map();for(const p of projectiles){if(p.kind!=='fragment'&&p.kind!=='round')continue;const key=p.shotId??('p'+p.id);let c=groups.get(key);if(!c){c={id:key,shards:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],vmin:[Infinity,Infinity,Infinity],vmax:[-Infinity,-Infinity,-Infinity],remaining:0};groups.set(key,c);}c.shards.push(p);if(index)byId.set(p.id,c);c.remaining=Math.max(c.remaining,(p.lifetime||35)-p.age);const before=starts?.get(p.id)||p.position;for(let j=0;j<3;j++){c.min[j]=Math.min(c.min[j],before[j],p.position[j]);c.max[j]=Math.max(c.max[j],before[j],p.position[j]);c.vmin[j]=Math.min(c.vmin[j],p.velocity[j]);c.vmax[j]=Math.max(c.vmax[j],p.velocity[j]);}}
 return {groups,byId};}
export function cloudOverlaps(c,before,after,radius){for(let j=0;j<3;j++)if(c.max[j]<Math.min(before[j],after[j])-radius||c.min[j]>Math.max(before[j],after[j])+radius)return false;return true;}
// The swept bounds apply only to this physics interval. Preserve world
// order for simultaneous contacts and rebuild after every fuse split.
export function filterCloudTargets(clouds,ships,old,missiles,starts){
 for(const c of clouds.groups.values()){
  c.ships=ships.filter(s=>cloudOverlaps(c,old[s.id],s.position,s.radius+.01));
  c.missiles=missiles.filter(p=>cloudOverlaps(c,starts.get(p.id),p.position,10));
 }
}
export function canRetireCloud(c,targets,gravityBound){
 if(!Number.isFinite(gravityBound)||c.shards.some(p=>p.kind!=='fragment'||p.shotId===undefined))return false;
 const t=Math.max(0,c.remaining);
 return targets.every(target=>{const r=target.radius||140,a=gravityBound+(target.reachAcceleration||0),launch=target.launchSpeed||0;
  for(let j=0;j<3;j++){const high=c.min[j]-target.position[j]-r,low=target.position[j]-c.max[j]-r;
   // Concave lower bound: positive endpoints prove separation for the whole lifetime.
   if(high>0&&c.vmin[j]>target.velocity[j]&&high+(c.vmin[j]-target.velocity[j]-launch)*t-.5*a*t*t>0)return true;
   if(low>0&&c.vmax[j]<target.velocity[j]&&low+(target.velocity[j]-c.vmax[j]-launch)*t-.5*a*t*t>0)return true;
  }return false;
 });
}
export function retirementTargets(g){return [...g.ships.filter(s=>s.hull>0).map(s=>({...s,launchSpeed:2000,reachAcceleration:12*9.80665+MISSILE_MAX_ACCELERATION+(s.rcs?.thrusters||[]).reduce((a,j)=>a+j.maxForce,0)/(s.mass||80000)})),...g.projectiles.filter(p=>p.kind==='missile').map(p=>({...p,reachAcceleration:MISSILE_MAX_ACCELERATION}))];}
export function retirementGravityBound(g,field,clouds){const primary=2*g.environment.mu/g.environment.radius**2;if(!field)return primary;let radius=0,horizon=0,speed=0;for(const c of clouds.values()){horizon=Math.max(horizon,c.remaining);for(const p of c.shards){radius=Math.max(radius,Math.hypot(...p.position));speed=Math.max(speed,Math.hypot(...p.velocity));}}for(const s of g.ships){radius=Math.max(radius,Math.hypot(...s.position));speed=Math.max(speed,Math.hypot(...s.velocity));}
 // Bound excursions and parent motion conservatively; skip retirement if this
 // cannot establish a safe lower distance to the parent over the remaining life.
 const parentDistance=Math.hypot(...field.parent),margin=radius+(speed+100000)*horizon+500*horizon*horizon,min=parentDistance-margin;
 return min>0?primary+4*field.parentMu/(min*min):Infinity;
}
