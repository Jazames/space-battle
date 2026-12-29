import {schoolFormation,beginSchool,followStudent,schoolInput} from './flight-school.js';
import {formation,startHeist,heistInput,hunterCommand,advanceHeist,alertHunters} from './heist.js';
import {shipModel,fliesOutbound} from './fleet.js';
import {advanceCloud} from './cloud-gravity.js';
import {projectileClouds,filterCloudTargets,canRetireCloud,retirementTargets,retirementGravityBound} from './projectile-clouds.js';
import {sweptNearShip} from './projectile-broadphase.js';
import {displayProjectiles} from './projectile-display.js';
import {WHITE_CAT_CENTER_OF_MASS} from './ship-mass.js';
import {orbitalStep,orbitalGravity,prepareGravity} from './orbital.js';
import {advanceBattery,cycleGun,railgunStatus} from './railgun.js';
import {observeRailgunAlerts} from './railgun-alerts.js';
import {SHOT_VERSION} from './shot-seed.js';
import {RAILGUN_SPEED,FRAGMENT_ANGLE,shotPattern,DEFAULT_DISPERSION,FRAGMENT_COUNTS,MAX_ACTIVE_PROJECTILES,projectileLoad} from './ballistics.js';
import {sphereInterval,firstHullHit,toLocal,toWorld} from './damage-geometry.js';
import {MISSILE_BURN_SECONDS,missileAcceleration,missileHitTime} from './missiles.js';
import {initializeSensors} from './sensor-suite.js';
import {initializeSystems,updateSystems} from './ship-systems.js';
import {advanceFusion} from './damage-geometry.js';
import {aiObservation,explainAI} from './ai-observation.js';
import {createCrew,updateCrew,MAX_FUSION_ACCELERATION} from './crew.js';
import {muzzlePosition} from './ship-geometry.js';
import {applyEMP,initializeCombat,launchMissile,splitRound,penetrate,destroy,blast,WEAPONS} from './combat.js';
import {createEnvironment} from './astronomy.js';
import {initializeFlight,controlFlight,aiCommand,predictedIntercept,add,sub,scale,dot,len,unit} from './flight.js';
import {recordHistory,updateSensors,recordProjectiles,observedProjectiles,signalArrived} from './sensors.js';
export {add,sub,scale,dot,unit};export const length=len;
export const MU=3.986004418e14,PROJECTILE_SPEED=RAILGUN_SPEED;
export const gravity=(p,mu=MU,context,seconds=0)=>orbitalGravity(p,mu,context,seconds);
export function segmentDistance(a,b,p){const d=sub(b,a);return len(sub(add(a,scale(d,Math.max(0,Math.min(1,dot(sub(p,a),d)/(dot(d,d)||1))))),p));}
const clone=x=>JSON.parse(JSON.stringify(x));
const aiScenarios=new Set(['duel','dogfight','tutorial-encounter']);
export function createGame(scenario='training',options={}){
 const heist=scenario==='sedna-heist',school=scenario==='flight-school';
 if(school)options={body:'Saturn',date:'2104-03-14',altitudeKm:95000,phaseDeg:287,inclinationDeg:90,models:{player:'white-cat',enemy:'Black-Cat'}};
 if(heist)options={body:'Sedna',altitudeKm:100};
 const environment=createEnvironment(options),r=environment.radius+environment.altitudeKm*1000,phase=environment.phaseDeg*Math.PI/180,inc=environment.inclinationDeg*Math.PI/180;
 const rotate=([x,y,z])=>{const a=x*Math.cos(phase)-y*Math.sin(phase),b=x*Math.sin(phase)+y*Math.cos(phase);return [a,b*Math.cos(inc)-z*Math.sin(inc),b*Math.sin(inc)+z*Math.cos(inc)];};
 const pilots=['player','enemy'];
 if(scenario==='multiplayer')for(const id of ['guest2','guest3'])if(options.models?.[id])pilots.push(id);
 const ships=pilots.map((id,i)=>({id,centerOfMass:[...WHITE_CAT_CENTER_OF_MASS],name:i?'Opponent':'White Cat',position:rotate([0,r,i*(scenario==='dogfight'?PROJECTILE_SPEED*20:30000)]),velocity:rotate([-Math.sqrt(environment.mu/r),0,0]),hull:100,sensors:100,engines:100,strain:0,blackout:0,sensorBlackout:0,cooldown:0,empCooldown:0,thrust:0,emittingUntil:5,radius:65}));
 // Space pilots evenly around a circle tangent to the orbit. Adjacent
 // ships start 30 km apart, just as in a two-pilot match.
 const group=pilots.length>2;
 if(group){
  const radius=15000/Math.sin(Math.PI/pilots.length);
  for(const [i,s] of ships.entries()){
   const angle=i*2*Math.PI/pilots.length;
   s.position=rotate([radius*Math.sin(angle),r,-radius*Math.cos(angle)]);
  }
 }
 for(const ship of ships){
  const model=shipModel(options.models?.[ship.id]);
  ship.model=model.id;ship.name=model.name;
 }
 if(school)schoolFormation(ships);
 if(heist)formation(ships,environment);
 const g={scenario,environment,time:0,status:'active',ships,projectiles:[],events:[],tracks:{},nextId:1,commands:{},history:[]};
 initializeCombat(g);for(const s of ships){s.crew=createCrew();initializeSystems(s);initializeSensors(s);s.damage.chemical={fuel:100,health:100};s.driveMode='fusion';s.radius=140;}
 for(const s of ships){
  const other=ships.find(t=>t!==s);
  const outbound=s.id==='enemy'&&aiScenarios.has(scenario)&&fliesOutbound(s.model);
  initializeFlight(s,group?sub(rotate([0,r,0]),s.position):s.schoolForward??(outbound?sub(s.position,other.position):sub(other.position,s.position)));
 }
 for(const s of ships){
  s.orbitMu=environment.mu;s.gravityContext=environment.gravityContext;
  s.gravity=gravity(s.position,environment.mu,s.gravityContext);s.acceleration=[...s.gravity];
 }
 if(group)g.rivals={};
 for(const s of ships){
  const tracks={};
  for(const t of ships)if(t!==s){
   tracks[t.id]={
    ...(group?{id:t.id,name:t.name}:{}),model:t.model,position:[...t.position],velocity:[...t.velocity],
    acceleration:[...t.gravity],centerOfMass:[...t.centerOfMass],forward:[...t.forward],
    up:[...t.up],time:0,uncertainty:1,estimateAge:0,firm:true,hull:100,thrust:0
   };
   if(!group)break;
  }
  if(group)g.rivals[s.id]=tracks;
  g.tracks[s.id]=Object.values(tracks)[0];
 }
 if(scenario==='dogfight')for(const s of ships){s.throttle=.15;s.thrust=MAX_FUSION_ACCELERATION*.15;s.properAcceleration=scale(s.forward,s.thrust);s.acceleration=add(s.gravity,s.properAcceleration);const other=ships.find(t=>t!==s);g.tracks[other.id].acceleration=[...s.acceleration];g.tracks[other.id].thrust=s.thrust;}
 if(school)beginSchool(g);
 if(heist)startHeist(g);
 recordHistory(g);return g;
}
export function applyCommand(g,id,command){if(g.ships.some(s=>s.id===id))g.commands[id]=clone(command);}
function fire(g,s,c,dt){
 s.shotsFired=(s.shotsFired||0)+1;
 s.railgunEmittingUntil=g.time+5;
 // Freeze the firing mount before advancing the round-robin cursor.
 const origin=muzzlePosition(s),mount=s.activeGun??0,shotId=g.nextId++;
 s.lastShot={mount,time:g.time,shotId};
 const flightTime=c.aimRange>0?c.aimRange/RAILGUN_SPEED:predictedIntercept(s,g.tracks[s.id]).time||0;
 const lifetime=Math.max(35,flightTime*1.1+5);
 const pulse={id:shotId,owner:s.id,time:g.time,mount,position:[...origin],lifetime};
 if(g.heist?.phase==='chase'&&s.id==='player')alertHunters(g,c.targetId,s.gunDirection);
 g.weaponSignals??=[];g.weaponSignals.push(pulse);
 const settings=c.shot||shotPattern(flightTime*RAILGUN_SPEED||10000,DEFAULT_DISPERSION),size=['fine','medium','large'].includes(settings.size)?settings.size:'medium',aim=s.gunDirection;
 const round={id:g.nextId++,kind:'round',lifetime,shotId,launchVelocity:[...s.velocity],damage:{fine:35,medium:45,large:65}[size],owner:s.id,position:[...origin],velocity:add(s.velocity,scale(aim,PROJECTILE_SPEED)),seed:(Math.random()*4294967296)>>>0,firedAt:g.time-dt,origin,initialVelocity:add(s.velocity,scale(aim,PROJECTILE_SPEED)),age:0,dispersion:FRAGMENT_ANGLE,delay:Math.max(0,Math.min(lifetime,Number(settings.delay)||0)),size,fragmentCount:FRAGMENT_COUNTS[size],radius:0};
 if(round.delay<=1e-9)g.projectiles.push(...splitRound(g,round,round.firedAt));
 else g.projectiles.push(round);
 cycleGun(s);s.damage.heat=Math.min(100,s.damage.heat+4);s.emittingUntil=g.time+5;
}
// Close-range game ability. Resolve at the first overlap in the current
// frame, in the same event order as other interceptions.
const DEFENSE_RADIUS=1000,SLOW_LIMIT=2000;
function queueDefense(g,old,starts,hits){
 for(const defender of g.ships){
  if(defender.model!=='Lonestar'||defender.hull<=0||defender.destroyed)continue;
  for(const p of g.projectiles){
   if((g.heist&&p.owner!=='player')||p.owner===defender.id||p.kind==='round'||p.kind==='fragment'||p.kind==='missile-debris')continue;
   if(p.kind!=='missile'&&len(sub(p.velocity,defender.velocity))>SLOW_LIMIT)continue;
   const start=sub(starts.get(p.id),old[defender.id]),end=sub(p.position,defender.position);
   const overlap=sphereInterval(start,end,[0,0,0],DEFENSE_RADIUS);
   if(overlap)hits.push({t:overlap[0],defender,missile:p});
  }
 }
}
function tick(g,dt,inputs){
 const player=g.heist?heistInput(g,inputs.player??{},dt):g.school?schoolInput(g,inputs.player??{}):inputs.player;
 const leadVelocity=g.school&&[...g.ships[0].velocity];
 if(g.heist&&!player)return;
 const previousSecond=Math.floor(g.time+1e-8);g.time+=dt;
 if(Math.floor(g.time+1e-8)!==previousSecond){const {date,body,altitudeKm,phaseDeg,inclinationDeg}=g.environment;g.environment=createEnvironment({date,body,altitudeKm,phaseDeg,inclinationDeg},Math.floor(g.time+1e-8));}
 const gravityContext=g.environment.gravityContext?{...g.environment.gravityContext,offset:g.time-(Date.parse(g.environment.currentEpoch)-Date.parse(g.environment.epoch))/1000-dt}:null;
 const gravityStart=prepareGravity(gravityContext),gravityEnd=prepareGravity(gravityContext,dt);
 const old=Object.fromEntries(g.ships.map(s=>[s.id,[...s.position]]));
 for(const s of g.ships){
  if(g.rivals){
   const tracks=g.rivals[s.id],id=inputs[s.id]?.targetId;
   if(Object.hasOwn(tracks,id)&&!tracks[id].destroyed)g.tracks[s.id]=tracks[id];
   if(g.tracks[s.id].destroyed)g.tracks[s.id]=Object.values(tracks).find(t=>!t.destroyed)??g.tracks[s.id];
  }
  const active=g.heist?.phase!=='defeat'&&s.hull>0&&(!!g.heist||!(g.tracks[s.id].destroyed||(g.tracks[s.id].firm&&g.tracks[s.id].hull<=0)));
  let c=active?(inputs[s.id]||g.commands[s.id]||{}):{throttle:0};
  if(g.school&&s.id==='player'&&active)c=player;
  if(g.heist&&active){
   if(s.id==='player')c=player;
   else{
    const salvoDue=s.id===g.heist.launcher&&g.heist.nextSalvo!=null&&g.time+1e-8>=g.heist.nextSalvo&&s.missileCooldown<=0;
    if(!s.orders||g.time>=s.decideAt||salvoDue){
     s.orders=hunterCommand(g,s,g.time-dt);
     s.decideAt=g.time+(s.orders.closePass?0:.15);
    }
    c=s.orders;
   }
  }
  if(active&&s.id==='enemy'&&aiScenarios.has(g.scenario)&&!inputs.enemy&&!g.commands.enemy){const o=aiObservation(s,g.tracks[s.id],g.time,observedProjectiles(g,s));g.aiStates??={};c=aiCommand(o.own,o.track,o.time,{scenario:g.scenario,projectiles:o.projectiles,state:g.aiStates[s.id]??={},difficulty:g.aiDifficulty});if(g.scenario==='dogfight'&&g.time<5&&!c.evading&&c.throttle>0){c.throttle=.15;c.yaw=c.pitch=c.roll=0;}if(g.scenario==='tutorial-encounter'){c.throttle=.05;c.yaw=c.pitch=c.roll=0;c.fire=c.fire&&g.time%6<.1;c.shot={size:'fine',...shotPattern(c.aimRange,Math.max(0,c.aimRange-.3*RAILGUN_SPEED)*.024)};}g.aiDebug=explainAI(o,c);}
  if(s.cameraBlackout>0)s.cameraBlackout=s.cameraBlackout>dt+1e-9?s.cameraBlackout-dt:0;
  for(const key of ['missileCooldown','cooldown','empCooldown','sensorBlackout'])s[key]=Math.max(0,s[key]-dt);
  if(s.sensorBlackout<1e-9){s.sensorBlackout=0;delete s.cameraBlackout;}
  if(c.sensorPriority)s.sensorSuite.priority=c.sensorPriority;
  advanceBattery(s,dt);
  controlFlight(s,c,dt);
  if(['fusion','chemical'].includes(c.driveMode))s.driveMode=c.driveMode;
  const previousFusion=s.damage.fusion.state,emergency=advanceFusion(s,dt);
  if(previousFusion==='pending'&&s.damage.fusion.ejected){g.effects.push({id:g.nextId++,type:'core-ejection',owner:s.id,time:g.time,duration:10,radius:20,position:toWorld(s,[-80,0,0]),velocity:add(s.velocity,scale(s.forward,-100)),forward:[...s.forward]});}
  s.properAcceleration=scale(s.forward,(s.damage.fusion.state==='pending'||s.damage.fusion.state==='ejecting'?emergency:s.driveMode==='chemical'?(s.damage.chemical.fuel>0?.5*9.80665*s.throttle*s.damage.chemical.health/100:0):emergency===null?MAX_FUSION_ACCELERATION*s.throttle*s.engines/100*s.damage.thrustLimit:0)*(s.hull>0?1:0));s.engineThrust=len(s.properAcceleration);s.properAcceleration=add(s.properAcceleration,s.rcs?.acceleration||[0,0,0]);s.thrust=len(s.properAcceleration);
  updateCrew(s,dt);if(s.thrust===0)s.engineThrust=0;
  if(s.damage.fusion.state==='ejecting'||previousFusion==='ejecting'){s.thrust=emergency;s.properAcceleration=scale(s.forward,emergency);}
  if(s.driveMode==='chemical'&&s.thrust>0&&s.damage.fusion.state!=='ejecting')s.damage.chemical.fuel=Math.max(0,s.damage.chemical.fuel-s.throttle*.02*dt);
  updateSystems(s,dt,c);
  if(s.engineThrust>0)s.emittingUntil=g.time+5;
  if(g.heist?.phase==='fight'&&s.id==='player'&&g.heist.nextSalvo==null&&s.driveMode==='fusion'&&s.engineThrust>0){
   g.heist.nextSalvo=g.time-dt+20;
  }
  if(active&&s.blackout<=0&&s.weapons>0&&s.damage.powerAvailable>10&&!(s.crew.find(m=>m.name==='Gunner')?.health<=0)){
   const attacking=g.heist?.phase==='chase'&&s.id==='player';
   const missile=launchMissile(g,s,c,s.gunDirection);
   if(attacking&&missile)alertHunters(g,missile.targetId);
   // During a fast flyby the previous frame's aim is already stale.
   // Test the actual mount after traversing to this frame's solution.
   const aligned=(c.closePass||c.returnFire)&&g.heist?.phase==='chase'&&s.id!=='player'&&s.gunError<.002&&g.time>=(s.nextVolley??0);
   if(c.fire||aligned){
    const projectileCount=projectileLoad(g.projectiles);
    // Distant salvos must leave space for a full five-shot player burst.
    const reserved=c.returnFire&&projectileCount+6*FRAGMENT_COUNTS.fine>MAX_ACTIVE_PROJECTILES;
    if(!reserved&&railgunStatus(s,{active,projectileCount}).ready){
     fire(g,s,c,dt);
     if(aligned)s.nextVolley=g.time+8;
    }
   }
   // Training-only EMP diagnostic is kept as a command, never bound to E (roll).
   if(c.emp&&s.empCooldown<=0){s.empCooldown=20;for(const v of g.ships)applyEMP(v,6);g.events.push({time:g.time,type:'emp',owner:s.id});}
  }
  if(g.heist&&s.id!=='player'&&s.orders){s.orders.fire=false;s.orders.launch=false;}
  if(g.school&&s.station){
   s.properAcceleration=followStudent(s,g.ships[0],old.player,leadVelocity);
   s.thrust=s.engineThrust=len(s.properAcceleration);
  }
  s.orbitMu=g.environment.mu;Object.assign(s,orbitalStep(s.position,s.velocity,dt,g.environment.mu,s.properAcceleration,gravityStart,0,gravityEnd));s.gravityContext=gravityContext?{...gravityContext,offset:gravityContext.offset+dt}:null;s.gravity=sub(s.acceleration,s.properAcceleration);
  if(len(s.position)<g.environment.radius&&s.hull>0)destroy(g,s,'surface');
 }
 if(g.projectiles.length)advanceProjectiles(g,dt,old,gravityContext,gravityStart,gravityEnd);
 g.weaponSignals=(g.weaponSignals||[]).filter(p=>g.time-p.time<180);
 for(const effect of g.effects)if(effect.type==='impact'&&effect.localPosition){const ship=g.ships.find(s=>s.id===effect.target);if(ship){effect.position=toWorld(ship,effect.localPosition);effect.forward=[...ship.forward];effect.up=[...ship.up];}}else if(effect.velocity)effect.position=effect.emissionPosition?add(effect.emissionPosition,scale(effect.velocity,Math.max(0,g.time-effect.time))):add(effect.position,scale(effect.velocity,dt));
 g.shotSpecs??={};for(const p of g.projectiles)if(p.kind==='round'&&p.seed!==undefined&&!g.shotSpecs[p.shotId])g.shotSpecs[p.shotId]={version:SHOT_VERSION,phase:'round',seed:p.seed,shotId:p.shotId,owner:p.owner,size:p.size,count:p.fragmentCount,dispersion:p.dispersion,delay:p.delay,firedAt:p.firedAt,origin:p.origin,initialVelocity:p.initialVelocity,launchVelocity:[...p.launchVelocity],time:g.time,position:[...p.position],velocity:[...p.velocity],baseId:p.id};
 const activeShots=new Set(g.projectiles.map(p=>p.shotId));for(const id of Object.keys(g.shotSpecs||{}))if(!activeShots.has(Number(id)))delete g.shotSpecs[id];for(const id of Object.keys(g.cloudErrors||{}))if(!activeShots.has(Number(id)))delete g.cloudErrors[id];recordProjectiles(g);g.effects=g.effects.filter(e=>g.time-e.time<e.duration);
 recordHistory(g);
 if(!g.heist||g.time+1e-9>=(g.heist.sampleAt??0)){
  updateSensors(g,g.heist?.sampleAt?g.time-g.heist.lastSample:dt);
  for(const ship of g.ships)observeRailgunAlerts(g,ship);
  if(g.heist){g.heist.lastSample=g.time;g.heist.sampleAt=g.time+.1;}
 }
 if(g.heist){
  advanceHeist(g);
  if(g.heist.phase==='defeat')g.heist.failedAt??=g.time;
 }
 g.events=g.events.slice(-30);
}

// A round travels 133 m per tick. Sweep to the fuse instant as a solid slug,
// then sweep the shards for the remaining fraction of the same tick. Keep
// ship controls, battery cycling and sensor updates on their normal cadence.
function advanceProjectiles(g,dt,old,gravityContext,gravityStart,gravityEnd){
 const breaks=[];
 for(const p of g.projectiles){
  if(p.kind!=='round')continue;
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
function projectileStep(g,dt,old,gravityStart,gravityEnd){
 const kept=[];const projectileStarts=new Map(g.projectiles.map(p=>[p.id,p.position]));
 const shared=new Set();
 if(g.optimizations!==false){g.cloudErrors??={};const beforeClouds=projectileClouds(g.projectiles,undefined,false),targets=[...g.ships.filter(s=>s.hull>0),...g.projectiles.filter(p=>p.kind==='missile')];for(const c of beforeClouds.groups.values())if(advanceCloud(c,dt,g.environment.mu,gravityStart,gravityEnd,targets,g.cloudErrors)){shared.add(c.id);g.sharedGravityFragments=(g.sharedGravityFragments||0)+c.shards.length;}}
 for(const p of g.projectiles){
  if(shared.has(p.shotId??('p'+p.id)))continue;
  const proper=p.kind==='missile'?missileAcceleration(g,p,dt,gravity(p.position,g.environment.mu,gravityStart)):undefined;
  const next=orbitalStep(p.position,p.velocity,dt,g.environment.mu,proper,gravityStart,0,gravityEnd);p.position=next.position;p.velocity=next.velocity;p.age+=dt;
 }
 const cloudData=g.optimizations===false?null:projectileClouds(g.projectiles,projectileStarts);
 const removed=new Set(),shipHitTimes=new Map(),liveMissiles=g.projectiles.filter(p=>p.kind==='missile');
 if(cloudData)filterCloudTargets(cloudData,g.ships,old,liveMissiles,projectileStarts);
 // An empty candidate list rules out every ship this interval. Only
 // ungrouped projectiles and the reference simulation scan the fleet.
 const shipsFor=p=>cloudData?.byId.get(p.id)?.ships??g.ships;
 if(liveMissiles.length)for(const p of g.projectiles){let earliest=Infinity;for(const ship of shipsFor(p)){if(ship.id===p.owner||ship.hull<=0)continue;if(!sweptNearShip(projectileStarts.get(p.id),p.position,old[ship.id],ship.position,ship.radius))continue;const h=firstHullHit(toLocal(ship,sub(projectileStarts.get(p.id),old[ship.id])),toLocal(ship,sub(p.position,ship.position)));if(h)earliest=Math.min(earliest,h.interval[0]);}shipHitTimes.set(p.id,earliest);}
 const hits=[];for(const round of g.projectiles){if(round.kind!=='round'&&round.kind!=='fragment')continue;for(const missile of cloudData?.byId.get(round.id)?.missiles??liveMissiles){const t=missileHitTime(projectileStarts.get(round.id)||round.position,round.position,projectileStarts.get(missile.id)||missile.position,missile.position,missile.radius,missile.forward);if(t!==null&&t<shipHitTimes.get(missile.id)&&t<shipHitTimes.get(round.id))hits.push({t,round,missile});}}
 queueDefense(g,old,projectileStarts,hits);
 hits.sort((a,b)=>a.t-b.t);
 for(const {round,missile,t,defender} of hits){
  if(removed.has(missile.id)||missile.kind==='missile-debris')continue;
  if(defender){
   if(defender.hull<=0)continue;
  }else{
   if(removed.has(round.id)||missile.kind!=='missile')continue;
   removed.add(round.id);
  }
  const start=projectileStarts.get(missile.id);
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
 for(const p of g.projectiles){if(removed.has(p.id))continue;const before=projectileStarts.get(p.id)||p.position;
  let hit=false;
  for(const target of shipsFor(p)){if(p.kind==='missile-debris'||target.id===p.owner||target.hull<=0)continue;if(sweptNearShip(before,p.position,old[target.id],target.position,target.radius)){hit=penetrate(g,p,target,before,old[target.id]);if(hit)break;}}
  if(hit||p.position[0]**2+p.position[1]**2+p.position[2]**2<g.environment.radius**2)continue;
  const missile=p.kind==='missile'||p.kind==='missile-debris';
  if(missile?p.age>=MISSILE_BURN_SECONDS-1e-9:p.age>(p.lifetime||35))continue;
  if(p.kind==='round'&&p.age+1e-9>=p.delay)kept.push(...splitRound(g,p));else kept.push(p);
 }
 if(cloudData&&g.time>=(g.nextRetirementCheck||0)){
  g.nextRetirementCheck=g.time+.25;const targets=retirementTargets(g),bound=retirementGravityBound(g,gravityEnd,cloudData.groups);
  for(const c of cloudData.groups.values())if(canRetireCloud(c,targets,bound)){for(const p of c.shards)removed.add(p.id);g.retiredFragments=(g.retiredFragments||0)+c.shards.length;}
 }
 g.projectiles=kept.filter(p=>!removed.has(p.id));
}
export function step(g,dt,inputs={}){dt=Math.max(0,Math.min(1,Number(dt)||0));while(dt>1e-9){const h=Math.min(dt,1/60);tick(g,h,inputs);dt-=h;}return g;}
export function snapshot(g,viewer='player'){
 const own=g.ships.find(s=>s.id===viewer)||g.ships[0],tr=g.tracks[own.id];
 const asContact=tr=>{
 const target=tr.id?tr:g.ships.find(s=>s!==own);
 // The 10 Hz track already includes light-delay compensation. Advance only
 // from its last simulation update so ship and sight share a reference time.
 const elapsed=g.heist?.sampleAt&&!tr.destroyed?g.time-g.heist.lastSample:0;
 const a=tr.acceleration||[0,0,0];
 const position=elapsed?add(tr.position,add(scale(tr.velocity,elapsed),scale(a,.5*elapsed*elapsed))):[...tr.position];
 const velocity=elapsed?add(tr.velocity,scale(a,elapsed)):[...tr.velocity];
 return {id:target.id,model:target.model,name:target.name,position,velocity,acceleration:[...(tr.acceleration||[0,0,0])],centerOfMass:[...(tr.centerOfMass||[0,0,0])],forward:[...(tr.forward||[0,0,1])],up:[...(tr.up||[0,1,0])],destroyed:!!tr.destroyed||(tr.firm&&tr.hull<=0),firm:tr.firm,estimated:!tr.firm,uncertainty:tr.uncertainty,observationTime:tr.time,rangeKnown:tr.rangeKnown!==false,bearing:tr.bearing,quality:tr.quality,evidence:tr.evidence,...(tr.firm?{hull:tr.hull,thrust:tr.thrust,guns:tr.observed?.guns?.map(gun=>({...gun})),lastShot:tr.observed?.lastShot?{...tr.observed.lastShot}:undefined}:{})};
 };
 const contact=asContact(tr),contacts=g.rivals?Object.values(g.rivals[own.id]).map(asContact):g.heist||g.school?Object.values((g.heist||g.school).contacts).filter(t=>!t.hidden).map(asContact):[contact];
 const sensors=own.sensorBlackout<=0&&own.sensors>0;
 const projectiles=observedProjectiles(g,own);
 const missileDetections=new Map();for(const p of own.sensorSuite?.bearingContacts||[])if(p.kind==='missile'&&p.owner!==own.id)missileDetections.set(p.id,{id:p.id,bearingOnly:true});for(const p of projectiles)if(p.kind==='missile'&&p.owner!==own.id)missileDetections.set(p.id,{id:p.id,bearingOnly:false});
 const incoming=sensors?projectiles.filter(p=>p.owner!==own.id).map(p=>{const r=sub(p.position,own.position),v=sub(p.velocity,own.velocity),eta=Math.max(0,-dot(r,v)/(dot(v,v)||1));return {id:p.id,shotId:p.shotId,eta,closestApproach:len(add(r,scale(v,eta))),predicted:true};}):[];
 const shotFlights={};
 for(const p of displayProjectiles(projectiles)){
  const spec=g.shotSpecs?.[p.shotId];if(!['round','fragment'].includes(p.kind)||!spec)continue;
  if(p.owner!==own.id&&(!sensors||!own.railgunAlerts?.some(a=>a.id===p.shotId)))continue;
  const key=String(p.shotId);shotFlights[key]??={spec,indices:[]};shotFlights[key].indices.push(p.fragmentIndex??0);
 }
 g.shotCheckpoints??={};const checkpoints=g.shotCheckpoints[own.id]??={};
 for(const [id,flight] of Object.entries(shotFlights)){
  let checkpoint=checkpoints[id];if(checkpoint?.generation!==flight.spec.time)checkpoint=null;
  if(!checkpoint&&g.time-flight.spec.time<2)checkpoint=checkpoints[id]={generation:flight.spec.time,time:flight.spec.time,shards:[]};
  if(!checkpoint||Math.floor(g.time/2)!==Math.floor(checkpoint.time/2)||checkpoint.shards.length>0&&flight.indices.some(i=>!checkpoint.shards.some(v=>v[0]===i))){
   checkpoint=checkpoints[id]={generation:flight.spec.time,time:g.time,shards:displayProjectiles(projectiles).filter(p=>String(p.shotId)===id).map(p=>[p.fragmentIndex??0,...p.position,...p.velocity])};
  }
  flight.checkpoint=checkpoint;
 }
 for(const id of Object.keys(checkpoints))if(!shotFlights[id])delete checkpoints[id];
 const knownDestroyed=g.rivals?contacts.every(t=>t.destroyed):tr.destroyed||(tr.firm&&tr.hull<=0);const h=g.heist;
 const status=h?(['victory','defeat'].includes(h.phase)?h.phase:'active'):own.destroyed?(knownDestroyed?'draw':'defeat'):knownDestroyed?'victory':'active';
 return {scenario:g.scenario,...(g.school?{school:{interceptions:g.school.interceptions,hits:g.school.hits,launches:g.school.launches}}:{}),environment:clone(g.environment),time:g.time,status,railgunStatus:railgunStatus(own,{active:status==='active',projectileCount:projectileLoad(g.projectiles)}),own:clone(own),ships:[clone(own),...contacts],contacts,contact,...(h?{heist:{phase:h.phase,failureAge:g.time-h.failedAt||0,clock:h.clock,window:h.window,escapeGoal:h.escapeGoal,sweaty:h.sweaty,champHit:h.champHit}}:{}),missileWarnings:[...missileDetections.values()],railgunAlerts:(own.railgunAlerts||[]).map(a=>{const approach=incoming.filter(p=>p.shotId===a.id).sort((x,y)=>x.closestApproach-y.closestApproach)[0];return {...clone(a),...(approach?{arrivalAt:g.time+approach.eta,closestApproach:approach.closestApproach}:{} )};}),shotFlights,projectiles:displayProjectiles(projectiles).map(p=>({id:p.id,shotId:p.shotId,kind:p.kind,payload:p.payload,owner:p.owner,...(p.kind==='missile'&&p.owner===own.id?{targetId:p.targetId}:{}),forward:p.forward,burning:p.burning,burnRemaining:p.burnRemaining,guidance:p.guidance,position:[...p.position],velocity:[...p.velocity],estimated:!!p.estimated,observationTime:p.observationTime})),incoming,range:len(sub(contact.position,own.position)),relativeSpeed:len(sub(contact.velocity,own.velocity)),events:clone(g.events.filter(e=>e.target===own.id||(e.owner===own.id&&['fire','launch','emp'].includes(e.type))||(sensors&&e.position&&signalArrived(g.time,own.position,e)))),effects:clone(g.effects.filter(e=>signalArrived(g.time,own.position,e)))};
}



