import {advanceCloud} from './cloud-gravity.js';
import {includeShard,resetBounds,filterCloudTargets,canRetireCloud,retirementTargets,retirementGravityBound} from './projectile-clouds.js';
import {projectileIndex,replaceBatches} from './projectile-index.js';
import {sweptNearShip} from './projectile-broadphase.js';
import {orbitalStep,orbitalGravity,prepareGravity} from './orbital.js';
import {sphereInterval,firstHullHit,toLocal} from './damage-geometry.js';
import {MISSILE_BURN_SECONDS,missileAcceleration,missileHitTime} from './missiles.js';
import {splitRound,penetrate,blast} from './combat.js';
import {add,sub,scale,len} from './flight.js';

function moveBatch(c,g,dt,start,end,targets){
 const {mu}=g.environment;
 const box=c.swept;
 for(let j=0;j<3;j++){
  box.min[j]=c.min[j];
  box.max[j]=c.max[j];
 }
 if(targets&&advanceCloud(c,dt,mu,start,end,targets,g.cloudErrors)){
  g.sharedGravityFragments=(g.sharedGravityFragments||0)+c.shards.length;
 }else{
  resetBounds(c);
  // Mirror advanceCloud's pair of position buffers on the exact path. Keep
  // both endpoints alive for swept collisions, including substeps at a fuse.
  const buffers=targets&&c.kind==='fragment'?(c.integration??=[]):null;
  for(let i=0;i<c.shards.length;i++){
   const p=c.shards[i];
   let reuse;
   if(buffers){
    reuse=buffers[i]??={position:null,velocity:null,acceleration:[0,0,0],mu:NaN,x:0,y:0,z:0};
    reuse.position=c.before[i]??[0,0,0];
    reuse.velocity=p.velocity;
   }
   c.before[i]=p.position;
   const proper=p.kind==='missile'?missileAcceleration(g,p,dt,orbitalGravity(p.position,mu,start)):undefined;
   const next=orbitalStep(p.position,p.velocity,dt,mu,proper,start,0,end,reuse);
   p.position=next.position;
   p.velocity=next.velocity;
   p.age+=dt;
   includeShard(c,p);
  }
 }
 for(let j=0;j<3;j++){
  box.min[j]=Math.min(box.min[j],c.min[j]);
  box.max[j]=Math.max(box.max[j],c.max[j]);
 }
}

// A missile and a shot can each strike a hull before crossing one another.
// Only resolve hull times for actual pairs that intersect this interval.
function firstImpact(p,before,ships,old){
 let earliest=Infinity;
 for(const ship of ships){
  if(ship.id===p.owner||ship.hull<=0)continue;
  if(!sweptNearShip(before,p.position,old[ship.id],ship.position,ship.radius))continue;
  const hit=firstHullHit(toLocal(ship,sub(before,old[ship.id])),toLocal(ship,sub(p.position,ship.position)));
  if(hit)earliest=Math.min(earliest,hit.interval[0]);
 }
 return earliest;
}

function queueIntercepts(g,index,old,starts,hits){
 if(!index.missiles.length)return;
 for(const c of index.groups.values()){
  const missiles=c.missiles??index.missiles;
  if(!missiles.length)continue;
  for(let i=0;i<c.shards.length;i++){
   const round=c.shards[i],before=c.before[i];
   for(const missile of missiles){
    const from=starts.get(missile.id);
    const t=missileHitTime(before,round.position,from,missile.position,missile.radius,missile.forward);
    if(t!==null&&t<firstImpact(missile,from,g.ships,old)&&t<firstImpact(round,before,c.ships??g.ships,old)){
     hits.push({t,round,missile});
    }
   }
  }
 }
}

// Close-range game ability. Resolve at the first overlap in the current
// frame, in the same event order as other interceptions.
const DEFENSE_RADIUS=1000,SLOW_LIMIT=2000;
function queueDefense(g,candidates,old,starts,hits){
 for(const defender of g.ships){
  if(defender.model!=='Lonestar'||defender.hull<=0||defender.destroyed)continue;
  for(const p of candidates){
   if((g.heist&&p.owner!=='player')||p.owner===defender.id)continue;
   if(p.kind!=='missile'&&len(sub(p.velocity,defender.velocity))>SLOW_LIMIT)continue;
   const start=sub(starts.get(p.id),old[defender.id]),end=sub(p.position,defender.position);
   const overlap=sphereInterval(start,end,[0,0,0],DEFENSE_RADIUS);
   if(overlap)hits.push({t:overlap[0],defender,missile:p});
  }
 }
}

function resolveIntercepts(g,hits,starts,removed){
 hits.sort((a,b)=>a.t-b.t);
 for(const {round,missile,t,defender} of hits){
  if(removed.has(missile.id)||missile.kind==='missile-debris')continue;
  if(defender){
   if(defender.hull<=0)continue;
  }else{
   if(removed.has(round.id)||missile.kind!=='missile')continue;
   removed.add(round.id);
  }
  const start=starts.get(missile.id);
  missile.position=add(start,scale(sub(missile.position,start),t));
  if(defender){
   defender.intercepts=(defender.intercepts||0)+1;defender.lastIntercept=g.time;
   g.effects.push({id:g.nextId++,type:'point-defense',owner:defender.id,time:g.time,duration:.32,
    position:[...missile.position],emissionPosition:[...missile.position],velocity:[...defender.velocity],radius:18});
   if(missile.kind!=='missile'){removed.add(missile.id);continue;}
  }
  g.events.push({time:g.time,type:'missile-intercepted',owner:defender?.id??round.owner,position:[...missile.position]});
  if(g.school&&missile.id===g.school.drillId&&round?.owner==='player')g.school.interceptions++;
  const champ=g.heist&&missile.payload==='emp'&&missile.owner!=='player';
  if(missile.payload==='conventional'||champ){
   removed.add(missile.id);
   blast(g,missile.position,missile.payload,missile.owner);
  }else{
   missile.kind='missile-debris';missile.burning=false;missile.lock=false;missile.burnRemaining=0;missile.guidance='disabled';
  }
 }
}

function touchesSurface(c,radius){
 let d2=0;
 for(let j=0;j<3;j++){
  const d=Math.max(0,c.min[j],-c.max[j]);
  d2+=d*d;
 }
 return d2<radius*radius;
}

function resolveBatch(c,g,old,removed,changes){
 const first=c.shards[0],ships=c.ships??g.ships;
 // Only fragment batches can skip resolution. Their fuses have fired,
 // and the box and earliest expiry conservatively cover every member.
 if(first.kind==='fragment'&&c.firstExpiry>=0&&!touchesSurface(c,g.environment.radius)
    &&!ships.some(s=>s.id!==first.owner&&s.hull>0)
    &&(!removed.size||c.missiles?.length===0))return;
 let kept;
 for(let i=0;i<c.shards.length;i++){
  const p=c.shards[i],before=c.before[i];
  let hit=removed.has(p.id);
  if(!hit&&p.kind!=='missile-debris'){
   for(const target of ships){
    if(target.id===p.owner||target.hull<=0)continue;
    if(sweptNearShip(before,p.position,old[target.id],target.position,target.radius)
       &&penetrate(g,p,target,before,old[target.id])){hit=true;break;}
   }
  }
  const missile=p.kind==='missile'||p.kind==='missile-debris';
  const expired=missile?p.age>=MISSILE_BURN_SECONDS-1e-9:p.age>(p.lifetime||35);
  if(hit||expired||p.position[0]**2+p.position[1]**2+p.position[2]**2<g.environment.radius**2){
   kept??=c.shards.slice(0,i);
  }else if(p.kind==='round'&&p.age+1e-9>=p.delay){
   kept=splitRound(g,p);
  }else if(kept)kept.push(p);
 }
 if(kept)changes.set(c,kept);
}

function projectileStep(g,dt,old,gravityStart,gravityEnd){
 const index=projectileIndex(g.projectiles),optimized=g.optimizations!==false;
 const targets=optimized?[...g.ships.filter(s=>s.hull>0),...index.missiles]:null;
 const starts=new Map(),changes=new Map(),removed=new Set();
 if(optimized)g.cloudErrors??={};
 // All clouds must see the same missile positions at the start of the step.
 const initial=targets&&index.missiles.length?targets.map(t=>({position:t.position,radius:t.radius})):targets;
 for(const c of index.batches){
  moveBatch(c,g,dt,gravityStart,gravityEnd,initial);
  const p=c.shards[0];
  if(p.kind!=='fragment'&&p.kind!=='round')starts.set(p.id,c.before[0]);
 }
 if(optimized)filterCloudTargets(index,g.ships,old,index.missiles,starts);
 else for(const c of index.groups.values())c.ships=c.missiles=undefined;

 if(index.defense.length){
  const hits=[];
  queueIntercepts(g,index,old,starts,hits);
  queueDefense(g,index.defense,old,starts,hits);
  resolveIntercepts(g,hits,starts,removed);
 }
 for(const c of index.batches){
  const p=c.shards[0];
  if(p.kind!==c.kind)changes.set(c,[p]);
  resolveBatch(c,g,old,removed,changes);
 }
 if(optimized&&g.time>=(g.nextRetirementCheck||0)){
  g.nextRetirementCheck=g.time+.25;
  const targets=retirementTargets(g,index.missiles.filter(p=>p.kind==='missile'));
  const bound=retirementGravityBound(g,gravityEnd,index.groups);
  for(const c of index.groups.values())if(canRetireCloud(c,targets,bound)){
   changes.set(c,[]);
   g.retiredFragments=(g.retiredFragments||0)+c.shards.length;
  }
 }
 replaceBatches(g.projectiles,index,changes);
}

// A round travels 133 m per tick. Sweep to the fuse instant as a solid slug,
// then sweep the shards for the remaining fraction of the same tick. Keep
// ship controls, battery cycling and sensor updates on their normal cadence.
export function advanceProjectiles(g,dt,old,gravityContext,gravityStart,gravityEnd){
 const breaks=[];
 for(const p of projectileIndex(g.projectiles).rounds){
  const at=p.delay-p.age;
  if(at>1e-9&&at<dt-1e-9)breaks.push(at);
 }
 if(!breaks.length)return projectileStep(g,dt,old,gravityStart,gravityEnd);
 const endTime=g.time,endPositions=g.ships.map(s=>s.position);
 let from=old,elapsed=0;
 for(const at of breaks.sort((a,b)=>a-b)){
  if(at-elapsed<=1e-9)continue;
  const to={},gravityAt=prepareGravity(gravityContext,at);
  g.ships.forEach((s,i)=>{
   s.position=to[s.id]=add(old[s.id],scale(sub(endPositions[i],old[s.id]),at/dt));
  });
  g.time=endTime-dt+at;
  projectileStep(g,at-elapsed,from,gravityStart,gravityAt);
  elapsed=at;from=to;gravityStart=gravityAt;
 }
 g.time=endTime;
 g.ships.forEach((s,i)=>{s.position=endPositions[i];});
 projectileStep(g,dt-elapsed,from,gravityStart,gravityEnd);
}
