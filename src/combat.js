import {carriesMissiles,missileLaunchInterval,missileLoadout,penetratingSize} from './fleet.js';
import {fragmentVelocity,SHOT_VERSION} from './shot-seed.js';
import {damageThruster} from './rcs.js';
import {gunMountLocal} from './ship-geometry.js';
import {createMissile} from './missiles.js';
import {DAMAGE_VOLUMES,toLocal,toWorld,cylinderInterval,firstHullHit,hullNormal,sphereInterval,triggerManifold} from './damage-geometry.js';
import {damageSensors} from './sensor-suite.js';
import {addBreach,damageSystem} from './ship-systems.js';
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,n)=>a.map(v=>v*n),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.hypot(...a),unit=a=>scale(a,1/(len(a)||1));
export const WEAPONS={conventional:{speed:1700,damage:48,radius:240,emp:0},nuclear:{speed:1400,damage:150,radius:2200,emp:1000000},emp:{speed:1900,damage:0,radius:0,emp:1000000}};
export function initializeCombat(g){g.effects=[];for(const s of g.ships){s.weapons=100;s.missileCooldown=0;s.ammo=missileLoadout(s.model,g.scenario);s.components=[{id:'sensors',offset:53,radius:20,health:100},{id:'weapons',offset:31,radius:22,health:100},{id:'reactor',offset:-10,radius:24,health:100},{id:'engines',offset:-48,radius:23,health:100}];s.destroyed=false;s.roll=0;}}
const nuclearDuration=8;
function event(g,type,position,radius,owner,velocity){g.effects.push({id:g.nextId++,type,position:[...position],radius,time:g.time,duration:type==='nuclear'?nuclearDuration:1.5,owner,...(velocity?{velocity:[...velocity],emissionPosition:[...position]}:{})});}
function impact(g,s,local,radius,owner){
 // Keep a single onboard signal even when a whole cloud hits between snapshots.
 if(owner!==s.id)s.lastRailgunHitAt=g.time;
 event(g,'impact',toWorld(s,local),radius,owner);
 const e=g.effects.at(-1);e.duration=.32;e.emissionPosition=[...e.position];e.target=s.id;e.localPosition=[...local];e.velocity=[...s.velocity];
}
export function applyEMP(ship,cameraSeconds){
 ship.cameraBlackout=Math.max(ship.cameraBlackout||0,cameraSeconds);
 ship.sensorBlackout=Math.max(ship.sensorBlackout||0,2*cameraSeconds);
}
export function blast(g,position,kind,owner,source=null){const w=WEAPONS[kind];event(g,kind,position,(w.radius||w.emp),owner,kind==='nuclear'?source?.velocity:undefined);if(kind==='nuclear'&&source?.destroyed)g.effects.at(-1).destroyedShip=source.id;g.events.push({time:g.time,type:kind,owner,position:[...position]});if(g.school)return;for(const s of g.ships){if(s.destroyed)continue;const d=len(sub(s.position,position));if(w.emp&&d<w.emp)applyEMP(s,g.heist?10:6);if(w.radius&&d<w.radius){const damage=w.damage*(1-d/w.radius);s.hull=Math.max(0,s.hull-damage);for(const jet of s.rcs?.thrusters||[])damageThruster(s,jet.id,damage);for(const c of s.components)c.health=Math.max(0,c.health-damage*.35);sync(s);if(s.damage){damageSystem(s,'cooling',damage*.25);damageSystem(s,'power',damage*.2);if(damage>10)addBreach(s,[35,0,0],damage*.00002);}if(s.hull<=0)destroy(g,s,owner);}}}
function sync(s){for(const name of ['weapons','engines'])s[name]=s.components.find(c=>c.id===name).health;}
export function destroy(g,s,owner){if(s.destroyed)return;s.destroyed=true;s.hull=0;s.thrust=0;s.throttle=0;s.properAcceleration=[0,0,0];for(const crew of s.crew||[])crew.health=0;g.events.push({time:g.time,type:'destroyed',target:s.id,owner,position:[...s.position]});
 // Match adjudication survives both effect expiry and the rolling combat log.
 // Only an actual destruction schedules a notice, never a lost sensor track.
 g.matchNotices??={};
 g.matchNotices[s.id]={time:g.time+nuclearDuration,position:[...s.position]};
 blast(g,s.position,'nuclear',s.id,s);g.status=g.ships.every(v=>v.destroyed)?'draw':g.ships[0].destroyed?'defeat':g.rivals&&g.ships.slice(1).some(s=>!s.destroyed)?'active':'victory';}
export function penetrate(g,p,s,before,oldPosition){
 // Apply armor only at this contact. Keep the original projectile intact
 // for replay and for any other ship it encounters.
 if(penetratingSize(s.model)==='large'&&p.size==='medium'&&(p.kind==='fragment'||p.kind==='round')){
  p={...p,size:'fine',damage:p.kind==='fragment'?3:35};
 }
 const start=toLocal(s,sub(before,oldPosition)),end=toLocal(s,sub(p.position,s.position)),hit=firstHullHit(start,end);
 const rawEnergy=(p.damage||7);
 let gunHit=null,gunCenter;
 for(let i=0;i<(s.guns?.length??1);i++){
  const center=gunMountLocal(s,i),interval=sphereInterval(start,end,center,10);
  if(interval&&(!gunHit||interval[0]<gunHit[0])){gunHit=interval;gunCenter=center;}
 }
 // Any physical spacecraft contact detonates a live missile, including exposed
 // sensors, gun and thrusters. Do this before fragment-only equipment handling.
 if(p.kind==='missile'){
  const intervals=[hit?.interval,gunHit,...(s.rcs?.thrusters||[]).map(t=>sphereInterval(start,end,t.position,1.2)),...(s.sensorSuite?.clusters||[]).map(c=>sphereInterval(start,end,c.position,4))].filter(Boolean);
  if(!intervals.length)return false;
  if(g.heist&&s.id==='player'&&p.payload==='emp'&&p.owner!=='player')g.heist.champHit=true;
  const t=Math.min(...intervals.map(h=>h[0])),point=add(start,scale(sub(end,start),t));blast(g,toWorld(s,point),p.payload,p.owner,p);return true;
 }
 if(g.school){
  if(!hit&&!gunHit)return false;
  impact(g,s,add(start,scale(sub(end,start),hit?.interval[0]??gunHit[0])),5,p.owner);
  if(p.owner==='player')g.school.hits++;
  return true;
 }
 const jets=(s.rcs?.thrusters||[]).map(t=>({t,h:sphereInterval(start,end,t.position,1.2)})).filter(x=>x.h&&(!hit||x.h[0]<=hit.interval[0])).sort((a,b)=>a.h[0]-b.h[0]);
 if(jets.length){damageThruster(s,jets[0].t.id,rawEnergy*35);impact(g,s,jets[0].t.position,3,p.owner);if(p.size==='fine'||!hit)return true;}
 if(gunHit&&(!hit||gunHit[0]<hit.interval[0])){s.weapons=Math.max(0,s.weapons-rawEnergy*4);s.components.find(c=>c.id==='weapons').health=s.weapons;impact(g,s,gunCenter,10,p.owner);if(p.size==='fine'||!hit)return true;}
 const cluster=s.sensorSuite?.clusters.find(c=>{const h=sphereInterval(start,end,c.position,4);return h&&(!hit||h[0]<=hit.interval[0]);});
 if(cluster){damageSensors(s,cluster.position,rawEnergy*3);if(p.size==='fine'||!hit){impact(g,s,cluster.position,8,p.owner);return true;}}
 if(!hit)return false;
 const local=add(start,scale(sub(end,start),hit.interval[0]));
 p.penetration??={};let penetration=p.penetration[s.id];
 if(!penetration){
  const speed=len(sub(p.velocity||[0,0,4000],s.velocity||[0,0,0])),energy=(p.damage||7)*Math.max(.1,Math.min(4,(speed/4000)**2));
  damageSensors(s,local,energy*3);
  if(local[0]<-65&&Math.hypot(local[1],local[2])>3&&s.damage.chemical)s.damage.chemical.health=Math.max(0,s.damage.chemical.health-energy*3);
  if(Math.abs(local[1])>hit.c.radius*.7)damageSystem(s,'cooling',energy*.8);
  impact(g,s,local,12,p.owner);
  // Fine rounds remain exterior damage even when many hit the same point.
  if(p.size==='fine')return true;
  const incidence=Math.max(.12,Math.abs(dot(unit(sub(end,start)),hullNormal(local,hit.c))));
  const residual=energy-3/incidence;if(residual<=0)return true;
  penetration=p.penetration[s.id]={energy:residual,hit:[]};
  s.hull=Math.max(0,s.hull-Math.min(12,energy*.15));
  if(s.hull<=0){destroy(g,s,p.owner);return true;}
  addBreach(s,local,p.size==='large'?.003:.0006);
  g.events.push({time:g.time,type:'penetration',owner:p.owner,target:s.id,position:toWorld(s,local)});
 }
 const volumes=[{id:'core',interval:cylinderInterval(start,end,DAMAGE_VOLUMES.core)},{id:'manifold',interval:cylinderInterval(start,end,DAMAGE_VOLUMES.manifold)},
 ...[{id:'power',center:[5,6,0],radius:6},{id:'propellant',center:[-45,-7,0],radius:5},{id:'communications',center:[55,12,0],radius:6},{id:'attitude',center:[-42,8,0],radius:5},{id:'weapons',center:[78,40,0],radius:12},{id:'cooling',center:[25,-7,0],radius:7}].map(v=>({...v,interval:sphereInterval(start,end,v.center,v.radius)}))].filter(v=>v.interval&&!penetration.hit.includes(v.id)).sort((a,b)=>a.interval[0]-b.interval[0]);
 for(const volume of volumes){if(penetration.energy<=0)break;penetration.hit.push(volume.id);
  if(volume.id==='core'&&!s.damage.fusion.ejected){s.components.find(c=>c.id==='reactor').health=0;destroy(g,s,p.owner);return true;}
  if(volume.id==='manifold'){triggerManifold(s);g.events.push({time:g.time,type:'core-ejection-pending',owner:p.owner,target:s.id,position:[...s.position]});}
  else if(volume.id==='propellant'&&s.damage.chemical){s.damage.chemical.health=Math.max(0,s.damage.chemical.health-penetration.energy*5);s.damage.chemical.fuel=Math.max(0,s.damage.chemical.fuel-penetration.energy);}
  else if(volume.id==='weapons'){s.weapons=Math.max(0,s.weapons-penetration.energy*4);s.components.find(c=>c.id==='weapons').health=s.weapons;}
  else if(volume.id!=='core')damageSystem(s,volume.id,penetration.energy*4);
  penetration.energy*=.55;
 }
 damageSystem(s,'structure',penetration.energy*.1);
 if(s.damage.systems.structure<=0){destroy(g,s,p.owner);return true;}
 return penetration.energy<.5;
}
export function launchMissile(g,s,c,aim){
 // The host checks hardware as well as stock, even for restored matches.
 if(!c.launch||!carriesMissiles(s.model,g.scenario)||s.missileCooldown>0||s.weapons<=0||s.hull<=0||s.blackout>0)return;
 const payload=Object.hasOwn(WEAPONS,c.missile)?c.missile:'conventional';
 if(!(s.ammo[payload]>0))return;
 const missile=createMissile(g,s,payload,aim);
 g.projectiles.push(missile);
 if(g.school&&s.id==='player')g.school.launches++;
 s.ammo[payload]--;
 s.lastMissileLaunchAt=g.time;
 s.missileCooldown=missileLaunchInterval(s.model);
 s.emittingUntil=g.time+5;
 return missile;
}
export function splitRound(g,p,time=g.time){
 const n=p.fragmentCount;if(n<=1)return [p];p.seed??=(Math.random()*4294967296)>>>0;
 if(p.shotId!==undefined){g.shotSpecs??={};g.shotSpecs[p.shotId]={version:SHOT_VERSION,phase:'fragment',seed:p.seed,shotId:p.shotId,owner:p.owner,size:p.size,count:n,dispersion:p.dispersion,delay:p.delay,firedAt:p.firedAt,origin:p.origin,initialVelocity:p.initialVelocity,launchVelocity:[...p.launchVelocity],time,position:[...p.position],velocity:[...p.velocity],baseId:g.nextId};}
 return Array.from({length:n},(_,i)=>({...p,id:g.nextId++,kind:'fragment',fragmentIndex:i,visual:i%Math.max(1,Math.ceil(n/96))===0,fragmentCount:1,damage:{fine:3,medium:7,large:24}[p.size],position:[...p.position],velocity:fragmentVelocity(p,i),radius:0}));
}
