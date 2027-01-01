import {add,sub,scale,len,dot,unit,cross,rotate,aiCommand,initializeFlight,futureRoots,predictedIntercept} from './flight.js';
import {navigate,steer} from './ai-navigation.js';
import {observeVolley} from './ai-behavior.js';
import {signalArrived} from './sensors.js';
import {aboveHorizon} from './celestial-geometry.js';
export {aboveHorizon};
import {RAILGUN_SPEED,shotPattern} from './ballistics.js';
import {projectileIndex} from './projectile-index.js';
import {advanceBattery} from './railgun.js';
import {STANDARD_GRAVITY as G,updateCrew} from './crew.js';
import {mountLayouts} from './ship-geometry.js';
import {shipModel} from './fleet.js';
import {orbitalStep,orbitalGravity} from './orbital.js';
import {createEnvironment} from './astronomy.js';
import {escapeFlight} from './breakaway.js';

// Leela's 7.3 g calculation in chapter 19 is the rejected straight-line plan.
// Crew tolerances govern sustained flight. The drive still has its full burst range.
const pilotLimit=5.5,pursuitLimit=4;
const pursuitCount=36,perimeter=6e6,minimumChase=300;
const chaseFireRange=200000,chaseAimRange=300000,interceptRange=12000,fightFireRange=110000;
const interceptors=['Sweaty','Black-Cat','Tuf-Voyaging','Fast-Burn-Liner'];
const models=['Tuf-Voyaging','Fast-Burn-Liner','Black-Cat'];
const outerArc=[
 [3,-16],[30,7],[69,-20],[107,-8],[146,5],[176,-18],
 [12,35],[52,44],[84,65],[113,31],[139,53],[168,29]
];
const polar=unit([0,-.398,.917]);

const distance=(a,b)=>len(sub(a.position,b.position));

export function formation(ships,env){
 const p=ships[0],sun=env.sunDirection;
 const r=env.radius+env.altitudeKm*1000,speed=Math.sqrt(env.mu/r);
 const side=unit(cross(polar,sun)),normal=cross(polar,side);
 p.position=scale(polar,r);
 p.velocity=scale(side,speed);
 p.model='white-cat';p.name='White Cat';

 // Initialize the separate Act 3 group through the normal ship factory.
 for(let i=0;i<pursuitCount+interceptors.length;i++){
  const model=shipModel(i<3?'Lonestar':i<pursuitCount?models[i%models.length]:interceptors[i-pursuitCount]);
  const ship={...structuredClone(p),id:'hunter-'+i,name:model.name+' '+(i+1),model:model.id};
  ships[i+1]=ship;
  if(i<3){
   // Opposing circular orbits. At first sight the connecting ray is
   // tangent to Sedna, so the central angle is the sum of both horizons.
   const radius=r+i*8000,v=Math.sqrt(env.mu/radius);
   const horizon=Math.acos(env.radius/r)+Math.acos(env.radius/radius);
   const angle=horizon+30*(speed/r+v/radius);
   ship.position=rotate(scale(polar,radius),normal,angle);
   ship.velocity=rotate(scale(side,-v),normal,angle);
   ship.behindSedna=true;
   continue;
  }
  if(i>=24&&i<pursuitCount){
   // Two staggered arcs across the anti-solar hemisphere, including the
   // high-latitude exit. Give the outer group a lead on a sustained dash.
   const j=i-24;
   // Uneven inclinations overlap the obvious straight and polar exits.
   const [azimuth,elevation]=outerArc[j];
   const axis=unit(add(rotate(side,polar,azimuth*Math.PI/180),scale(polar,Math.tan(elevation*Math.PI/180))));
   ship.position=add(p.position,scale(axis,perimeter-130000*(j%5)));
   ship.velocity=add(p.velocity,scale(axis,-2600));
   continue;
  }
  const ring=rotate(side,polar,2*Math.PI*(i%8)/8);
  // A distant picket covers a straight prograde dash. Turning out of
  // the orbital plane can spoil its intercept before White Cat passes it.
  const axis=i===15?unit(add(rotate(side,polar,-.49),scale(polar,-.31))):i===16?unit(add(side,scale(polar,.08))):
   i<18?unit(add(sun,add(scale(ring,.55),scale(polar,(i%5-2)*.16)))):
   unit(add(ring,scale(polar,i%2?.7:-.35)));
  const range=950000+(i*73913)%740000;
  const position=add(p.position,scale(axis,range));
  const velocity=add(p.velocity,scale(unit(sub(add(p.position,scale(polar,range*.55)),position)),850+i%6*195));
  Object.assign(ship,{position,velocity});
 }
}
function track(s,time){
 return {id:s.id,model:s.model,name:s.name,position:[...s.position],velocity:[...s.velocity],forward:[...s.forward],up:[...s.up],
  acceleration:[...s.acceleration],hull:s.hull,destroyed:s.destroyed,time,firm:!s.destroyed,uncertainty:1,thrust:s.engineThrust||0};
}
function acquire(g){
 const [player,...ships]=g.ships;
 g.tracks={};
 g.heist.contacts=Object.fromEntries(ships.map(s=>[s.id,track(s,g.time)]));
 for(const s of ships)g.tracks[s.id]=track(player,g.time);
 g.tracks.player=g.heist.contacts[ships.find(s=>!s.destroyed&&!s.behindSedna)?.id??ships[0].id];
}
export function startHeist(g){
 const [p,...ships]=g.ships;
 g.heist={phase:'intro',clock:0,window:0};
 p.crew=[p.crew[0],p.crew[3]];
 for(const m of p.crew)m.toleranceG=pilotLimit;
 initializeFlight(p,p.velocity);
 p.up=[...polar];
 for(const s of ships){
  for(const m of s.crew)m.toleranceG=pursuitLimit;
  initializeFlight(s,s.behindSedna?s.velocity:sub(p.position,s.position));
 }
 g.heist.reserve=g.ships.splice(-interceptors.length);
 acquire(g);
 for(const s of g.ships)if(s.behindSedna){
  g.heist.contacts[s.id].hidden=true;
  g.heist.contacts[s.id].firm=g.tracks[s.id].firm=false;
 }
}
function planBreakaway(g){
 const active=g.ships.filter(s=>!s.destroyed);
 const flight=escapeFlight(active.map(s=>({
  position:s.position,velocity:s.velocity,thrust:s===g.ships[0]?pilotLimit*G:availableThrust(s)
 })),g.environment.mu);
 g.heist.breakaway=flight.film;
 // Only anonymous projected points go to the display. Keep the actual
 // state in the simulation, keyed by ship so losses cannot shift slots.
 g.heist.cutoff=Object.fromEntries(active.map((s,i)=>[s.id,flight.ends[i]]));
}

function regroup(g){
 const [p,...hunters]=g.ships,h=g.heist,mu=g.environment.mu;
 if(!h.cutoff)planBreakaway(g);
 const burn=h.breakaway.duration;
 for(const s of g.ships){
  if(h.cutoff[s.id])Object.assign(s,h.cutoff[s.id]);
  else for(let j=0;j<burn;j++)Object.assign(s,orbitalStep(s.position,s.velocity,1,mu));
 }
 delete h.breakaway;delete h.cutoff;
 // White Cat has lost thrust. Allow a vanguard to catch up by burning
 // for half the outage and coasting the rest. A burn lasting b seconds
 // adds a*b*(t-b/2) metres by time t. Never move a ship into a fixed slot.
 let coast=360;
 const live=hunters.filter(s=>!s.destroyed&&availableThrust(s)>0);
 while(coast<5400&&live.filter(s=>{
  const delta=add(sub(p.position,s.position),scale(sub(p.velocity,s.velocity),coast));
  return len(delta)<=availableThrust(s)*.375*coast**2;
 }).length<Math.min(5,live.length))coast+=30;
 for(let t=0;t<coast;t++)Object.assign(p,orbitalStep(p.position,p.velocity,1,mu));
 // Keep the staggered flybys. Give the rest of the fleet another minute
 // under power so nearby stragglers can join the leading group.
 const powered=coast/2+60;
 for(const [i,s] of hunters.entries()){
  delete s.behindSedna;
  const eta=i===0?18:45+7*(i%9),t=coast+eta;
  const delta=sub(add(sub(p.position,s.position),scale(p.velocity,eta)),scale(s.velocity,t));
  const a=scale(unit(delta),s.destroyed?0:Math.min(availableThrust(s),len(delta)/(powered*(t-powered/2))));
  for(let j=0;j<coast;j++)Object.assign(s,orbitalStep(s.position,s.velocity,1,mu,j<powered?a:undefined));
  s.nextVolley=g.time+burn+coast+7+i*1.4;
 }
 for(const s of g.ships){
  s.throttle=s.engineThrust=s.thrust=0;s.properAcceleration=[0,0,0];s.gravity=s.acceleration;
  s.forward=unit(s===p?p.velocity:sub(p.position,s.position));
  let side=cross(s.forward,s.up);
  if(len(side)<1e-6)side=cross(s.forward,Math.abs(s.forward[1])<.9?[0,1,0]:[1,0,0]);
  s.up=unit(cross(side,s.forward));
  s.angularVelocity=[0,0,0];s.angularMomentum=[0,0,0];
  advanceBattery(s,burn+coast);
  s.cooldown=s.empCooldown=0;
  for(let t=0;t<coast;t++){
   updateCrew(s,1);
   if(s.crew.every(m=>!m.blackout&&!m.strain))break;
  }
 }
 resetEncounter(g,burn+coast);
 const near=hunters.filter(s=>!s.destroyed&&s.weapons>0&&s.ammo.emp>0).sort((a,b)=>distance(a,p)-distance(b,p));
 h.launcher=(near.find(s=>s.model==='Lonestar'&&distance(s,p)<500000)??near[0])?.id;
 h.phase='fight';h.clock=0;h.lastBlast=0;h.nextSalvo=null;h.openingSalvo=true;h.remaining=0;
}
function resetEncounter(g,elapsed){
 g.time+=elapsed;
 g.status='active';g.matchNotices={};g.shotSpecs={};g.shotCheckpoints={};g.cloudErrors={};
 g.heist.sampleAt=0;
 const {body,date,altitudeKm}=g.environment;
 g.environment=createEnvironment({body,date,altitudeKm},Math.floor(g.time));
 g.history=[];g.projectileHistory=[];g.projectiles=[];g.weaponSignals=[];g.effects=[];g.events=[];
 for(const s of g.ships){s.sensorBlackout=0;delete s.cameraBlackout;s.railgunAlerts=[];s.missileCooldown=0;delete s.orders;delete s.pursuit;}
 acquire(g);
}
function ambush(g){
 const h=g.heist,p=g.ships[0],elapsed=600;
 // Keep the actual velocity imparted by Leela. Stage the intercept around
 // the resulting orbit instead of teleporting the player to a fixed point.
 // Resolve recovery before testing prolonged unconsciousness.
 for(let i=0;i<elapsed;i++){
  Object.assign(p,orbitalStep(p.position,p.velocity,1,g.environment.mu));
  updateCrew(p,1);
 }
 advanceBattery(p,elapsed);
 p.cooldown=p.empCooldown=0;
 p.damage.heat=Math.max(0,p.damage.heat-elapsed*5*p.damage.systems.cooling*p.damage.coolant/10000);
 const flight=len(p.velocity)>1?unit(p.velocity):p.forward;
 const side=unit(cross(flight,Math.abs(flight[1])<.9?[0,1,0]:[1,0,0]));
 // Leela has turned prograde and lit the drive before handing back the helm.
 p.forward=flight;p.up=unit(cross(side,flight));
 p.angularVelocity=[0,0,0];p.angularMomentum=[0,0,0];
 p.driveMode='fusion';p.throttle=4/12;
 p.thrust=p.engineThrust=4*G;p.properAcceleration=scale(flight,p.thrust);
 p.acceleration=add(p.gravity||[0,0,0],p.properAcceleration);
 g.ships=[p,...h.reserve];delete h.reserve;
 for(const [i,s] of g.ships.slice(1).entries()){
  const direction=i===0?aftEscape(p,()=>.5):unit(add(scale(flight,-.4),rotate(side,flight,i*2*Math.PI/3)));
  // The group is already closing after the coast. Choose its approach
  // velocity so a 4 g burn meets White Cat's 5 g escape course in 3 min.
  const offset=scale(direction,600000),eta=180;
  const crossing=sub(scale(flight,.5*5*G*eta*eta),offset);
  const burn=scale(unit(crossing),pursuitLimit*G);
  s.position=add(p.position,offset);
  s.velocity=add(p.velocity,sub(scale(crossing,1/eta),scale(burn,.5*eta)));
  initializeFlight(s,burn);
  // Roll the approaching ship so its carriage can traverse across White
  // Cat's course. Keep the velocity, thrust axis and gun stops unchanged.
  const up=unit(cross(s.forward,sub(p.position,s.position)));
  s.up=rotate(up,s.forward,mountLayouts[s.model]?.[0].zero??0);
  s.gravity=orbitalGravity(s.position,g.environment.mu);
  s.nextVolley=g.time+elapsed+4+i*1.2;
  s.bracketAngle=i*Math.PI/3;
 }
 const boss=g.ships[1];boss.name='Mining torchship';
 h.phase='ambush';h.clock=0;h.sweaty=boss.id;h.launcher=null;
 resetEncounter(g,elapsed);
 refreshSnark(g);
}
// The Snark supplies exact state even when White Cat coasts or sensors fail.
// Only the pursuers receive it. White Cat still needs its own instruments.
function refreshSnark(g){
 const p=g.ships[0];
 for(const s of g.ships.slice(1)){
  g.tracks[s.id]={...track(p,g.time),uncertainty:0,rangeKnown:true,observed:{guns:[{gunAzimuth:p.gunAzimuth}]}};
 }
}
export function aftEscape(track,random=Math.random){
 // White Cat's 200° carriage leaves a gap around -right, outside the
 // 20° overtravel cone at the stern. Bias away from the measured barrel.
 const right=unit(cross(track.up,track.forward));
 const az=track.observed?.guns?.[0]?.gunAzimuth??0;
 const angle=(random()-.5)*.9-.25*Math.cos(az);
 return unit(sub(rotate(scale(right,-1),track.forward,angle),scale(track.forward,1.35)));
}
// Solve |r + vt + at²/2| = reach + thrust*t²/2. Pursuit aims at the
// crossing itself. The escape forecast allows a close intercept.
function crossingEquation(r,v,a,thrust,reach){
 return [dot(r,r)-reach**2,2*dot(r,v),dot(v,v)+dot(r,a)-reach*thrust,
  dot(v,a),(dot(a,a)-thrust*thrust)/4];
}
function availableThrust(s){
 return Math.min(pursuitLimit,12*s.engines/100*s.damage.thrustLimit)*G;
}
export function crossingCourse(r,v,a,thrust){
 const at=t=>add(add(r,scale(v,t)),scale(a,.5*t*t));
 const [first]=futureRoots(crossingEquation(r,v,a,thrust,0));
 if(first!==undefined)return at(first);
 // When no crossing is possible, steer for the smallest remaining gap.
 let best=0,miss=len(r);
 for(let t=.25;t<=600;t*=1.09){
  const half=.5*t*t;
  const x=r[0]+v[0]*t+a[0]*half,y=r[1]+v[1]*t+a[1]*half,z=r[2]+v[2]*t+a[2]*half;
  const gap=Math.hypot(x,y,z)-thrust*half;
  if(gap<miss){best=t;miss=gap;}
 }
 return at(best);
}
// Extrapolate the last sensor sample to the start of the physics tick.
// Sensor tracks are already corrected for light travel time.
function chaseTrack(g,tr,now){
 const dt=now-Math.max(g.heist.lastSample??now,tr.time??0);
 if(dt<=0)return tr;
 return {...tr,position:add(add(tr.position,scale(tr.velocity,dt)),scale(tr.acceleration,.5*dt*dt)),
  velocity:add(tr.velocity,scale(tr.acceleration,dt))};
}
// Only an emitted weapon can call in help. Select the group at launch so
// moving the cursor or switching locks cannot redirect an earlier attack.
export function alertHunters(g,targetId,aimDirection){
 const [player,...hunters]=g.ships;
 const visible=hunters.filter(s=>!s.behindSedna&&!s.destroyed&&s.hull>0);
 let target=visible.find(s=>s.id===targetId);
 if(!target&&targetId==null&&aimDirection){
  // Free aim has no lock. Use the nearest bearing within about two degrees.
  let best=Math.cos(Math.PI/90);
  for(const s of visible){
   const bearing=unit(sub(g.heist.contacts[s.id].position,player.position));
   const score=dot(aimDirection,bearing);
   if(score>best){best=score;target=s;}
  }
 }
 if(!target)return false;
 const allies=visible.filter(s=>s!==target&&s.weapons>0&&s.damage.powerAvailable>10&&
  s.crew[0].health>0&&!s.crew.some(m=>m.name==='Gunner'&&m.health<=0))
  .sort((a,b)=>distance(a,target)-distance(b,target))
  .slice(0,8).filter((s,i)=>i<2||distance(s,target)<=600000);
 for(const s of [target,...allies]){
  const state=s.pursuit??={};
  state.attack??={time:g.time,position:[...player.position]};
 }
 return true;
}
function chaseOrders(g,s,tr,state,course){
 // Only White Cat's observed launches trigger a response, never friendly fire.
 const alerts=(s.railgunAlerts||[]).filter(a=>a.owner==='player');
 const pursuit=()=>steer(s,course,pursuitLimit/12,false);
 if(!alerts.length&&!state.dodge)return pursuit();
 const received=state.received??0;
 const event=observeVolley(state,{alerts,projectiles:[]},g.time);
 if(state.received>received){
  // A round inherits launch velocity. Estimate when its expanding sphere
  // reaches this ship, irrespective of which hunter White Cat aimed at.
  const flash=alerts.at(-1),age=g.time-flash.firedAt;
  const pulse=g.weaponSignals?.find(p=>p.id===flash.id);
  const lifetime=pulse?.lifetime??35;
  const r=sub(sub(s.position,flash.position),scale(s.velocity,age)),v=sub(s.velocity,tr.velocity);
  const eta=futureRoots([dot(r,r),2*dot(r,v),dot(v,v)-RAILGUN_SPEED**2]).find(t=>t>=age&&t<=lifetime);
  event.newVolley=eta!==undefined;
  if(event.newVolley)event.arrival=flash.firedAt+eta;
 }
 if(!event.newVolley&&!state.dodge)return pursuit();
 const dodge=navigate(s,tr,state,'hard',g.time,event,null,pursuitLimit/12,Math.random,'sedna-heist',course);
 return dodge.evading?dodge:pursuit();
}
// Walk a three-round burst across the predicted intercept. Rotate the
// bracket between bursts and narrow it as flight time drops.
function bracketAim(s,c){
 const fired=s.shotsFired||0,slot=fired%3;
 c.volleyDelay=slot===2?3.75:.45;
 if(!slot||!c.aimRange)return;
 const axis=c.aimDirection,ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0];
 const angle=(s.bracketAngle??0)+Math.floor(fired/3)*Math.PI/4;
 const across=rotate(unit(cross(axis,ref)),axis,angle);
 const offset=Math.min(1200,.5*(c.aimRange/RAILGUN_SPEED)**2);
 c.aimDirection=unit(add(scale(axis,c.aimRange),scale(across,slot===1?offset:-offset)));
}
export function hunterCommand(g,s,now=g.time){
 if(s.behindSedna)return {throttle:0};
 const h=g.heist,state=s.pursuit??={},fight=h.phase==='fight',chase=h.phase==='chase';
 const tr=chase?chaseTrack(g,g.tracks[s.id],now):g.tracks[s.id];
 const ambush=h.phase==='ambush',special=ambush&&s.id===h.sweaty;
 if(ambush)state.nextReaction=g.time;
 const r=sub(tr.position,s.position),range=len(r),v=sub(tr.velocity,s.velocity);
 const approaching=ambush&&h.clock<180&&range>50000;
 const course=chase||approaching?crossingCourse(r,v,sub(tr.acceleration,s.gravity),availableThrust(s)):
  add(r,scale(v,Math.min(65,range/1600)));
 // Start traversing before the brief firing window on a high-speed pass.
 if(chase){
  const orders=chaseOrders(g,s,tr,state,course);
  const retaliating=state.attack&&signalArrived(g.time,s.position,state.attack);
  if(!tr.firm||(!retaliating&&range>chaseAimRange))return orders;
  const closePass=range<=chaseFireRange+1e-6; // Allow vector roundoff at exactly 200 km.
  const distant=retaliating&&!closePass;
  // Reserve at most one distant fine round per responder. Each one counts
  // as 1,536 future shards and can be in flight for several minutes.
  if(distant&&projectileIndex(g.projectiles).rounds.some(p=>p.owner===s.id))return orders;
  // A distant target may outrun the gun under continuous acceleration.
  // Try a coasting prediction before waiting for another firing solution.
  let aim=predictedIntercept(s,tr);
  if(!aim.reachable&&(closePass||retaliating))aim=predictedIntercept(s,{...tr,acceleration:orbitalGravity(tr.position,g.environment.mu)});
  if(!aim.reachable)return orders;
  // Keep the fine fragments dense enough to hit exposed equipment.
  const diameter=Math.min(500,.0096*aim.distance);
  return {...orders,aimDirection:aim.direction,aimRange:aim.distance,closePass,
   returnFire:!!distant,shot:{size:'fine',...shotPattern(aim.distance,diameter)}};
 }
 const c=aiCommand(s,tr,g.time,{state,difficulty:'hard',scenario:'sedna-heist',deferAlignment:ambush});
 c.launch=false;
 if(special){
  c.fire=c.fire&&g.time>=(s.nextVolley??0);
  if(approaching)Object.assign(c,steer(s,course,pursuitLimit/12,false));
  const pulse=s.railgunAlerts?.filter(a=>a.owner==='player').at(-1);
  if(pulse&&pulse.id!==s.lastPulse){
   s.lastPulse=pulse.id;s.dodgeUntil=g.time+Math.min(25,range/8000+4);s.jitter=Math.random();
  }
  if(g.time<s.dodgeUntil){
   const refuge=scale(aftEscape(tr,()=>s.jitter),20000);
   Object.assign(c,steer(s,add(add(r,refuge),scale(v,15)),pursuitLimit/12,true));
  }
 }else{
  Object.assign(c,steer(s,course,pursuitLimit/12,false));
  c.fire=c.fire&&(ambush||range<fightFireRange)&&g.time>=(s.nextVolley??0);
  if(ambush)bracketAim(s,c);
  else if(c.fire)s.nextVolley=g.time+18;
  c.shot.size=ambush||fight&&(s.shotsFired||0)%2?'medium':'fine';
  if(fight&&s.id===h.launcher&&tr.firm&&s.ammo.emp&&s.weapons>0&&s.blackout<=0&&s.missileCooldown<=0&&h.nextSalvo!=null&&g.time+1e-8>=h.nextSalvo&&(h.openingSalvo||range<500000)){
   const incoming=projectileIndex(g.projectiles).missiles.filter(p=>p.owner!=='player'&&p.targetId==='player').length;
   if(incoming>=3)return c;
   if(!h.remaining)h.remaining=h.openingSalvo?1:3-incoming;
   c.launch=true;c.missile='emp';h.nextSalvo=g.time+(--h.remaining?2:45);
   if(!h.remaining)h.openingSalvo=false;
  }
 }
 if(!tr.firm)c.fire=c.launch=false;
 return c;
}
export function heistInput(g,input,dt){
 const h=g.heist,p=g.ships[0];
 if(h.phase==='defeat'){
  if(g.time-h.failedAt<3-1e-8)return {throttle:0};
  if(input.proceed==='defeat'&&g.checkpoint){
   const checkpoint=g.checkpoint;
   for(const key of Object.keys(g))delete g[key];
   Object.assign(g,structuredClone(checkpoint),{checkpoint});
  }
  return null;
 }
 // A worker batch can contain more ticks after restoration. Ignore the
 // old failure screen's zero-throttle command until the next live input.
 if(input.proceed==='defeat')return null;
 if(['intro','outage','signal'].includes(h.phase)){
  if(input.proceed!==h.phase)return null;
  if(h.phase==='intro')h.phase='chase';
  else if(h.phase==='outage')regroup(g);
  else ambush(g);
  // One worker-local snapshot per encounter, with shared track references intact.
  g.checkpoint=structuredClone({...g,checkpoint:undefined});
 }
 if(h.phase==='victory')return null;
 if(h.phase==='escape'){
  flyClear(g,dt);
  return null;
 }
 if(h.phase==='ambush'&&input.proceed==='signal')input={...input,throttle:4/12,driveMode:'fusion'};
 const chosen=h.contacts[input.targetId];
 if(chosen&&!chosen.hidden&&!chosen.destroyed)g.tracks.player=chosen;
 if(g.tracks.player.destroyed)g.tracks.player=Object.values(h.contacts).find(t=>!t.hidden&&!t.destroyed)??g.tracks.player;
 if(h.phase==='fight'&&h.window>0&&input.leela&&p.damage.fusion.state==='online'&&p.engines>0){
  h.phase='spin';h.clock=h.window=0;
  h.axis=rotate(p.up,p.forward,Math.random()*2*Math.PI);
  h.angle=1+Math.random()*2.14;h.forward=p.forward;h.up=p.up;
 }
 h.clock+=dt;
 h.window=h.window>dt+1e-9?h.window-dt:0;
 if(h.phase==='spin'||h.phase==='burn'){
  const t=Math.min(1,h.clock/3),a=h.angle*t*t*(3-2*t);
  p.forward=rotate(h.forward,h.axis,a);p.up=rotate(h.up,h.axis,a);
  p.angularMomentum=[0,0,0];p.angularVelocity=[0,0,0];
  if(t===1)h.phase='burn';
  return {throttle:h.phase==='burn'?1:0,driveMode:'fusion'};
 }
 return input;
}
// A hunter can move up to 1/2 b t² from its inertial track in any
// direction. Use a close intercept for escape, independently of when guns
// open fire. Expand that sphere by the intercept distance and solve for contact
// with White Cat's sustained burn, assuming common local gravity.
export function canIntercept(player,hunter){
 if(hunter.destroyed||hunter.weapons<=0)return false;
 const r=sub(player.position,hunter.position),v=sub(player.velocity,hunter.velocity);
 if(len(r)<=interceptRange)return true;
 const a=scale(player.forward,Math.min(pilotLimit*G,player.engineThrust??0));
 const coefficients=crossingEquation(r,v,a,availableThrust(hunter),interceptRange);
 if(coefficients.at(-1)<0)return true;
 return futureRoots(coefficients).length>0;
}

export function advanceHeist(g){
 const h=g.heist,p=g.ships[0];
 // Physical CHAMP contact overrides even an open escape window.
 if(h.champHit){
  h.phase='defeat';h.window=0;
  p.throttle=p.engineThrust=p.thrust=p.engines=p.weapons=p.sensors=0;
  p.properAcceleration=[0,0,0];p.damage.powerAvailable=0;
  return;
 }
 if(p.destroyed||p.crew[0].health<=0||p.engines<=0||p.damage.fusion.state!=='online'){h.phase='defeat';return;}
 if(h.phase==='ambush'){
  refreshSnark(g);
  if(g.ships.find(s=>s.id===h.sweaty).destroyed){
   h.phase='escape';h.clock=0;h.forward=p.forward;h.up=p.up;
   const away=unit(p.position),axis=cross(p.forward,away);
   h.axis=len(axis)>1e-6?unit(axis):p.up;
   h.angle=Math.acos(Math.max(-1,Math.min(1,dot(p.forward,away))));
   g.projectiles=[];g.projectileHistory=[];g.weaponSignals=[];
   Object.assign(h.contacts[h.sweaty],{destroyed:true,firm:false,hull:0,thrust:0});
  }
 }
 if(h.phase==='chase'){
  for(const s of g.ships)if(s.behindSedna&&aboveHorizon(p.position,s.position,g.environment.radius)){
   delete s.behindSedna;
   delete s.orders;
   Object.assign(h.contacts[s.id],track(s,g.time),{hidden:false});
   g.tracks[s.id]=track(p,g.time);
  }
  const outward=dot(p.position,p.velocity)>0&&dot(p.velocity,p.velocity)>2*g.environment.mu/len(p.position);
  const hunters=g.ships.slice(1);
  const sternChase=hunters.every(s=>s.destroyed||(
   dot(sub(p.position,s.position),p.velocity)>0&&
   dot(sub(p.position,s.position),sub(p.velocity,s.velocity))>0));
  // The perimeter sets starting positions, not a finish line.
  const wait=Math.ceil(minimumChase-h.clock);
  h.escapeGoal=!outward?'Break orbit':wait>0?'Hold escape course · '+wait+' s':
   !sternChase&&hunters.some(s=>canIntercept(p,s))?'Evade interception':
   p.sensorBlackout?'Wait for sensors':null;
  h.intact=p.engines===100&&p.damage.fusion.state==='online'&&p.sensors>0&&p.sensorSuite.clusters.every(c=>c.instruments.some(i=>i.health>0&&i.ranging)&&c.instruments.some(i=>i.health>0&&i.band.startsWith('visible')));
  if(!h.intact)h.phase='defeat';
  else if(!h.escapeGoal){
   planBreakaway(g);
   h.phase='outage';p.throttle=p.thrust=p.engineThrust=0;p.properAcceleration=[0,0,0];
  }
 }
 if(h.phase==='fight'){
  for(const e of g.effects){
   if(!['emp','nuclear'].includes(e.type)||e.id<=h.lastBlast||distance(p,{position:e.emissionPosition??e.position})>1e6)continue;
   h.lastBlast=e.id;
   if(!h.window)h.window=10;
  }
 }
 if(h.phase==='burn'){
  if(h.clock>9){h.phase='defeat';return;}
  if(p.engineThrust>0)h.burning=true;
  if(h.burning&&p.blackout>0){
   p.engineThrust=p.throttle=p.thrust=0;p.properAcceleration=[0,0,0];h.phase='signal';h.clock=0;
  }
 }
}


// The mining torchship's destruction ends combat. Leela turns out of the formation and
// spends the short concealment from the core flash building outward speed.
function flyClear(g,dt){
 const p=g.ships[0],h=g.heist;
 h.clock+=dt;g.time+=dt;
 const t=Math.min(1,h.clock/2),angle=h.angle*t*t*(3-2*t);
 p.forward=rotate(h.forward,h.axis,angle);p.up=rotate(h.up,h.axis,angle);
 p.driveMode='fusion';p.throttle=t===1?pilotLimit/12:0;
 p.engineThrust=p.thrust=p.throttle*12*G*p.damage.thrustLimit*p.engines/100;
 p.properAcceleration=scale(p.forward,p.thrust);
 Object.assign(p,orbitalStep(p.position,p.velocity,dt,g.environment.mu,p.properAcceleration));
 for(const c of Object.values(h.contacts)){
  c.position=add(c.position,scale(c.velocity,dt));c.firm=false;
 }
 g.effects=g.effects.filter(e=>g.time-e.time<e.duration);
 if(h.clock>=7)h.phase='victory';
}
