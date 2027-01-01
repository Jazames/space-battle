import {encounterOrbits,dogfightAltitudeKm} from './encounter-orbits.js';
import {DOGFIGHT_PASS_SECONDS,weaponsLocked,belowHorizon} from './dogfight.js';
import {schoolFormation,beginSchool,followStudent,schoolInput} from './flight-school.js';
import {formation,startHeist,heistInput,hunterCommand,advanceHeist,alertHunters} from './heist.js';
import {shipModel,fliesOutbound} from './fleet.js';
import {advanceProjectiles} from './projectile-step.js';
import {projectileIndex} from './projectile-index.js';
import {projectileSnapshot} from './projectile-snapshot.js';
import {displayProjectiles} from './projectile-display.js';
import {WHITE_CAT_CENTER_OF_MASS} from './ship-mass.js';
import {orbitalStep,orbitalGravity,prepareGravity} from './orbital.js';
import {advanceBattery,cycleGun,railgunStatus} from './railgun.js';
import {observeRailgunAlerts} from './railgun-alerts.js';
import {SHOT_VERSION} from './shot-seed.js';
import {RAILGUN_SPEED,FRAGMENT_ANGLE,shotPattern,DEFAULT_DISPERSION,FRAGMENT_COUNTS,MAX_ACTIVE_PROJECTILES} from './ballistics.js';
import {toWorld} from './damage-geometry.js';
import {initializeSensors} from './sensor-suite.js';
import {initializeSystems,updateSystems} from './ship-systems.js';
import {advanceFusion} from './damage-geometry.js';
import {aiObservation,explainAI} from './ai-observation.js';
import {createCrew,updateCrew,MAX_FUSION_ACCELERATION} from './crew.js';
import {muzzlePosition} from './ship-geometry.js';
import {applyEMP,initializeCombat,launchMissile,splitRound,destroy} from './combat.js';
import {createEnvironment} from './astronomy.js';
import {initializeFlight,controlFlight,aiCommand,predictedIntercept,add,sub,scale,dot,len,unit} from './flight.js';
import {recordHistory,updateSensors,maskTrack,recordProjectiles,observedProjectiles,signalArrived} from './sensors.js';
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
 const dogfight=scenario==='dogfight';
 if(dogfight)options={...options,dogfight,altitudeKm:options.altitudeKm??dogfightAltitudeKm(options.body)};
 const environment=createEnvironment(options),r=environment.radius+environment.altitudeKm*1000,phase=environment.phaseDeg*Math.PI/180,inc=environment.inclinationDeg*Math.PI/180;
 const rotate=([x,y,z])=>{const a=x*Math.cos(phase)-y*Math.sin(phase),b=x*Math.sin(phase)+y*Math.cos(phase);return [a,b*Math.cos(inc)-z*Math.sin(inc),b*Math.sin(inc)+z*Math.cos(inc)];};
 const pilots=['player','enemy'];
 if(scenario==='multiplayer')for(const id of ['guest2','guest3'])if(options.models?.[id])pilots.push(id);
 const group=pilots.length>2;
 const orbits=dogfight||scenario==='multiplayer'?encounterOrbits(environment,pilots.length,rotate,dogfight?DOGFIGHT_PASS_SECONDS:undefined):null;
 const ships=pilots.map((id,i)=>{
  const model=shipModel(options.models?.[id]);
  const start=orbits?.starts[i]??{position:rotate([0,r,i*30000]),velocity:rotate([-Math.sqrt(environment.mu/r),0,0])};
  return {id,model:model.id,name:model.name,...start,centerOfMass:[...WHITE_CAT_CENTER_OF_MASS],
   hull:100,sensors:100,engines:100,strain:0,blackout:0,sensorBlackout:0,cooldown:0,
   empCooldown:0,thrust:0,emittingUntil:5,radius:65};
 });
 if(school)schoolFormation(ships);
 if(heist)formation(ships,environment);
 const g={scenario,environment,time:0,status:'active',ships,projectiles:[],events:[],tracks:{},nextId:1,commands:{},history:[]};
 initializeCombat(g);for(const s of ships){s.crew=createCrew();initializeSystems(s);initializeSensors(s);s.damage.chemical={fuel:100,health:100};s.driveMode='fusion';s.radius=140;}
 for(const s of ships){
  const other=ships.find(t=>t!==s);
  const outbound=s.id==='enemy'&&aiScenarios.has(scenario)&&fliesOutbound(s.model);
  initializeFlight(s,group?sub(orbits.meeting,s.position):s.schoolForward??(outbound?sub(s.position,other.position):sub(other.position,s.position)));
  if(orbits)s.up=unit(sub(orbits.meeting,scale(s.forward,dot(s.forward,orbits.meeting))));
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
 if(dogfight)for(const s of ships){
  // Freighters still flee on sight. Everyone else begins on the coasting pass.
  s.throttle=s.id==='enemy'&&fliesOutbound(s.model) ? .22 : 0;
  s.thrust=MAX_FUSION_ACCELERATION*s.throttle;
  s.properAcceleration=scale(s.forward,s.thrust);s.acceleration=add(s.gravity,s.properAcceleration);
  const other=ships.find(t=>t!==s);
  g.tracks[other.id].acceleration=[...s.acceleration];g.tracks[other.id].thrust=s.thrust;
  maskTrack(g,other,s,g.tracks[other.id]);
 }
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
function tick(g,dt,inputs){
 const locked=weaponsLocked(g.scenario,g.time);
 const player=g.heist?heistInput(g,inputs.player??{},dt):g.school?schoolInput(g,inputs.player??{}):inputs.player;
 const leadVelocity=g.school&&[...g.ships[0].velocity];
 if(g.heist&&!player)return;
 const previousSecond=Math.floor(g.time+1e-8);g.time+=dt;
 if(Math.floor(g.time+1e-8)!==previousSecond){const {date,body,altitudeKm,phaseDeg,inclinationDeg}=g.environment;g.environment=createEnvironment({date,body,altitudeKm,phaseDeg,inclinationDeg,dogfight:g.scenario==='dogfight'},Math.floor(g.time+1e-8));}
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
  if(active&&s.id==='enemy'&&aiScenarios.has(g.scenario)&&!g.tracks[s.id].hidden&&!inputs.enemy&&!g.commands.enemy){const o=aiObservation(s,g.tracks[s.id],g.time,observedProjectiles(g,s));g.aiStates??={};c=aiCommand(o.own,o.track,o.time,{scenario:g.scenario,weaponsLocked:locked,projectiles:o.projectiles,state:g.aiStates[s.id]??={},difficulty:g.aiDifficulty});if(g.scenario==='tutorial-encounter'){c.throttle=.05;c.yaw=c.pitch=c.roll=0;c.fire=c.fire&&g.time%6<.1;c.shot={size:'fine',...shotPattern(c.aimRange,Math.max(0,c.aimRange-.3*RAILGUN_SPEED)*.024)};}g.aiDebug=explainAI(o,c);}
  if(s.cameraBlackout>0)s.cameraBlackout=s.cameraBlackout>dt+1e-9?s.cameraBlackout-dt:0;
  for(const key of ['missileCooldown','cooldown','empCooldown','sensorBlackout'])s[key]=Math.max(0,s[key]-dt);
  if(s.missileCooldown<1e-9)s.missileCooldown=0;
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
  if(!locked&&active&&s.blackout<=0&&s.weapons>0&&s.damage.powerAvailable>10&&!(s.crew.find(m=>m.name==='Gunner')?.health<=0)){
   launchMissile(g,s,c,s.gunDirection);
   // During a fast flyby the previous frame's aim is already stale.
   // Test the actual mount after traversing to this frame's solution.
   const aligned=(c.closePass||c.returnFire)&&g.heist?.phase==='chase'&&s.id!=='player'&&s.gunError<.002&&g.time>=(s.nextVolley??0);
   const ambush=g.heist?.phase==='ambush'&&s.id!=='player';
   if(aligned||c.fire&&(!ambush||s.gunError<c.fireTolerance)){
    const projectileCount=projectileIndex(g.projectiles).load;
    // Distant salvos must leave space for a full five-shot player burst.
    const reserved=c.returnFire&&projectileCount+6*FRAGMENT_COUNTS.fine>MAX_ACTIVE_PROJECTILES;
    if(!reserved&&railgunStatus(s,{active,projectileCount}).ready){
     fire(g,s,c,dt);
     if(aligned)s.nextVolley=g.time+8;
     // Count only accepted shots. The mining torchship stays on Hard's
     // continuous fire schedule while the escorts stagger their bursts.
     if(ambush&&c.volleyDelay)s.nextVolley=g.time+c.volleyDelay;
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
 const index=projectileIndex(g.projectiles);
 g.shotSpecs??={};for(const p of index.rounds)if(p.seed!==undefined&&!g.shotSpecs[p.shotId])g.shotSpecs[p.shotId]={version:SHOT_VERSION,phase:'round',seed:p.seed,shotId:p.shotId,owner:p.owner,size:p.size,count:p.fragmentCount,dispersion:p.dispersion,delay:p.delay,firedAt:p.firedAt,origin:p.origin,initialVelocity:p.initialVelocity,launchVelocity:[...p.launchVelocity],time:g.time,position:[...p.position],velocity:[...p.velocity],baseId:p.id};
 const activeShots=index.groups;for(const id of Object.keys(g.shotSpecs||{}))if(!activeShots.has(Number(id)))delete g.shotSpecs[id];for(const id of Object.keys(g.cloudErrors||{}))if(!activeShots.has(Number(id)))delete g.cloudErrors[id];recordProjectiles(g);g.effects=g.effects.filter(e=>g.time-e.time<e.duration);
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

export function step(g,dt,inputs={}){dt=Math.max(0,Math.min(1,Number(dt)||0));while(dt>1e-9){const h=Math.min(dt,1/60);tick(g,h,inputs);dt-=h;}return g;}
function replayFlights(g,own,sensors,visible){
 const shotFlights={};
 for(const p of visible){
  const spec=g.shotSpecs?.[p.shotId];if(!['round','fragment'].includes(p.kind)||!spec)continue;
  if(p.owner!==own.id&&(!sensors||!own.railgunAlerts?.some(a=>a.id===p.shotId)))continue;
  const key=String(p.shotId);shotFlights[key]??={spec,indices:[]};shotFlights[key].indices.push(p.fragmentIndex??0);
 }
 g.shotCheckpoints??={};const checkpoints=g.shotCheckpoints[own.id]??={};
 for(const [id,flight] of Object.entries(shotFlights)){
  let checkpoint=checkpoints[id];if(checkpoint?.generation!==flight.spec.time)checkpoint=null;
  if(!checkpoint&&g.time-flight.spec.time<2)checkpoint=checkpoints[id]={generation:flight.spec.time,time:flight.spec.time,shards:[]};
  if(!checkpoint||Math.floor(g.time/2)!==Math.floor(checkpoint.time/2)||checkpoint.shards.length>0&&flight.indices.some(i=>!checkpoint.shards.some(v=>v[0]===i))){
   checkpoint=checkpoints[id]={generation:flight.spec.time,time:g.time,shards:visible.filter(p=>String(p.shotId)===id).map(p=>[p.fragmentIndex??0,...p.position,...p.velocity])};
  }
  flight.checkpoint=checkpoint;
 }
 for(const id of Object.keys(checkpoints))if(!shotFlights[id])delete checkpoints[id];
 return shotFlights;
}
export function snapshot(g,viewer='player',{pack=false,replay=true}={}){
 const own=g.ships.find(s=>s.id===viewer)||g.ships[0],tr=g.tracks[own.id];
 const asContact=tr=>{
 const target=tr.id?tr:g.ships.find(s=>s!==own);
 // The 10 Hz track already includes light-delay compensation. Advance only
 // from its last simulation update so ship and sight share a reference time.
 const elapsed=g.heist?.sampleAt&&!tr.destroyed?g.time-g.heist.lastSample:0;
 const a=tr.acceleration||[0,0,0];
 const position=elapsed?add(tr.position,add(scale(tr.velocity,elapsed),scale(a,.5*elapsed*elapsed))):[...tr.position];
 const velocity=elapsed?add(tr.velocity,scale(a,elapsed)):[...tr.velocity];
 return {id:target.id,model:target.model,name:target.name,...(tr.hidden?{hidden:true}:{}),position,velocity,acceleration:[...(tr.acceleration||[0,0,0])],centerOfMass:[...(tr.centerOfMass||[0,0,0])],forward:[...(tr.forward||[0,0,1])],up:[...(tr.up||[0,1,0])],destroyed:!!tr.destroyed||(tr.firm&&tr.hull<=0),firm:tr.firm,estimated:!tr.firm,uncertainty:tr.uncertainty,observationTime:tr.time,rangeKnown:tr.rangeKnown!==false,bearing:tr.bearing,quality:tr.quality,evidence:tr.evidence,...(tr.firm?{hull:tr.hull,thrust:tr.thrust,guns:tr.observed?.guns?.map(gun=>({...gun})),lastShot:tr.observed?.lastShot?{...tr.observed.lastShot}:undefined}:{})};
 };
 const contact=asContact(tr),contacts=g.rivals?Object.values(g.rivals[own.id]).map(asContact):g.heist||g.school?Object.values((g.heist||g.school).contacts).filter(t=>!t.hidden).map(asContact):tr.hidden?[]:[contact];
 const received=e=>signalArrived(g.time,own.position,e)&&!belowHorizon(g,own.position,e.emissionPosition||e.position);
 const sensors=own.sensorBlackout<=0&&own.sensors>0;
 const missileWarnings=[];
 const projectiles=observedProjectiles(g,own,true,missileWarnings);
 const visible=displayProjectiles(projectiles);
 const incoming=sensors?projectiles.filter(p=>p.owner!==own.id).map(p=>{const r=sub(p.position,own.position),v=sub(p.velocity,own.velocity),eta=Math.max(0,-dot(r,v)/(dot(v,v)||1));return {id:p.id,shotId:p.shotId,eta,closestApproach:len(add(r,scale(v,eta))),predicted:true};}):[];
 // Only remote peers reconstruct a shot from its seed. Local worker
 // updates carry the actual visible tracers and need no replay checkpoints.
 const shotFlights=replay?replayFlights(g,own,sensors,visible):{};
 const nearest=new Map();
 for(const p of incoming){
  if(p.shotId==null)continue;
  const best=nearest.get(p.shotId);
  if(!best||best.closestApproach>p.closestApproach)nearest.set(p.shotId,p);
 }
 const knownDestroyed=g.rivals?contacts.every(t=>t.destroyed):tr.destroyed||(tr.firm&&tr.hull<=0);const h=g.heist;
 const status=h?(['victory','defeat'].includes(h.phase)?h.phase:'active'):own.destroyed?(knownDestroyed?'draw':'defeat'):knownDestroyed?'victory':'active';
 return {scenario:g.scenario,...(g.school?{school:{interceptions:g.school.interceptions,hits:g.school.hits,launches:g.school.launches}}:{}),environment:clone(g.environment),time:g.time,status,railgunStatus:railgunStatus(own,{active:status==='active',locked:weaponsLocked(g.scenario,g.time),projectileCount:projectileIndex(g.projectiles).load}),own:clone(own),ships:[clone(own),...contacts],contacts,contact,...(h?{heist:{phase:h.phase,...(h.breakaway?{breakaway:h.breakaway}:{}),failureAge:g.time-h.failedAt||0,clock:h.clock,window:h.window,escapeGoal:h.escapeGoal,sweaty:h.sweaty,champHit:h.champHit}}:{}),missileWarnings,railgunAlerts:(own.railgunAlerts||[]).map(a=>{const approach=nearest.get(a.id);return {...clone(a),...(approach?{arrivalAt:g.time+approach.eta,closestApproach:approach.closestApproach}:{} )};}),shotFlights,...projectileSnapshot(visible,incoming,own.id,pack),range:len(sub(contact.position,own.position)),relativeSpeed:len(sub(contact.velocity,own.velocity)),events:clone(g.events.filter(e=>e.target===own.id||(e.owner===own.id&&['fire','launch','emp'].includes(e.type))||(sensors&&e.position&&received(e)))),effects:clone(g.effects.filter(received))};
}



