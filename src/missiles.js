import {belowHorizon} from './dogfight.js';
import {cylinderInterval} from './damage-geometry.js';
import {add,sub,scale,dot,len,unit,cross,futureRoots} from './flight.js';
import {advanceAttitude} from './rcs.js';
import {MISSILE_BURN_SECONDS,missileMassRatio,missileReach,missileSpeedGain} from './missile-motor.js';
export {MISSILE_BURN_SECONDS};
export const MISSILE_RADIUS=.8;
const C=299792458;
// Earliest reachable intercept under a constant measured target acceleration.
// Recomputed during flight; orbit curvature and future maneuvers remain estimates.
export function interceptSolution(missile,track,gravity=[0,0,0]){
 const r=sub(track.position,missile.position),v=sub(track.velocity,missile.velocity),a=sub(track.acceleration||[0,0,0],gravity),burn=Math.max(0,missile.burnRemaining);
 const displacement=t=>add(r,add(scale(v,t),scale(a,.5*t*t)));
 const reach=t=>missileReach(t,burn);
 const horizon=Math.max(0,MISSILE_BURN_SECONDS-(missile.age??0));
 // At high closing speeds a whole firing solution can fit between two
 // search samples. Include each closest approach to catch short passes.
 const extrema=futureRoots([dot(r,v),dot(v,v)+dot(r,a),1.5*dot(v,a),.5*dot(a,a)]);
 let previous=0,t=0;
 for(const end of [...extrema.filter(t=>t<horizon),horizon]){
  do{
   previous=t;t=Math.min(end,t*1.12+.05);
  }while(t<end&&len(displacement(t))>reach(t));
  if(len(displacement(t))<=reach(t))break;
 }
 if(!horizon||len(displacement(t))>reach(t))return {time:null,direction:unit(displacement(Math.min(30,len(r)/Math.max(100,len(v)))))};
 for(let i=0;i<35;i++){const mid=(previous+t)/2;if(len(displacement(mid))>reach(mid))previous=mid;else t=mid;}
 return {time:t,direction:unit(displacement(t))};
}
// Compare the target and missile at the same instant. The simulation
// clock already marks the end of this substep, but the missile has not
// moved yet. A one-tick lead at 18 km/s would miss by 300 metres.
function observe(g,p,now){
 const frames=g.history||[];
 for(let i=frames.length-1;i>=0;i--){
  const frame=frames[i],target=frame.ships.find(s=>s.id===p.targetId);
  const age=now-frame.time;
  if(!target||age<len(sub(target.position,p.position))/C)continue;
  p.lock=target.hull>0&&!belowHorizon(g,p.position,target.position);
  if(p.lock)p.track={
   position:add(target.position,add(scale(target.velocity,age),scale(target.acceleration,.5*age*age))),
   velocity:add(target.velocity,scale(target.acceleration,age)),
   acceleration:[...target.acceleration],time:frame.time
  };
  return;
 }
}
// The modeled body is a 6 m cylinder. A balanced jet pair provides
// 180 degrees/s² at launch. The autopilot requests at most 90 degrees/s.
const dryMass=1000;
const transverseInertia=(6**2+3*MISSILE_RADIUS**2)/12;
const steeringTorque=Math.PI*transverseInertia*dryMass*missileMassRatio();
function airframe(forward){
 const ref=Math.abs(forward[1])<.9?[0,1,0]:[1,0,0];
 return {forward,up:unit(cross(forward,ref)),centerOfMass:[0,0,0],
  angularMomentum:[0,0,0],angularVelocity:[0,0,0],rcs:{thrusters:[],maxTorque:steeringTorque}};
}
function steer(body,desired,remaining,dt){
 const mass=dryMass*missileMassRatio(remaining);
 // Propellant carries its share of angular momentum out with it.
 if(body.mass)body.angularMomentum=scale(body.angularMomentum,mass/body.mass);
 body.mass=mass;
 body.inertia=[.5*mass*MISSILE_RADIUS**2,mass*transverseInertia,mass*transverseInertia];
 const turn=cross(body.forward,desired),sine=len(turn);
 const angle=Math.atan2(sine,dot(body.forward,desired));
 // Exactly opposite bearings have no unique turn axis.
 const axis=sine>1e-10?scale(turn,1/sine):body.up;
 const speed=Math.min(Math.PI/2,angle*3,Math.sqrt(2*steeringTorque*angle/body.inertia[1]));
 advanceAttitude(body,scale(axis,speed),dt);
 return body.forward;
}

const EVADE_DISTANCE=1000;
function beginEvasion(p,gravity){
 const axis=interceptSolution(p,p.track,gravity).direction;
 const ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u);
 const angle=Math.random()*2*Math.PI;
 p.evasion={direction:add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle))),
  offset:[0,0,0],drift:[0,0,0],
  reference:{...airframe(p.forward),up:p.up,angularMomentum:p.angularMomentum,mass:p.mass}};
}
// Follow a second, undodged guidance solution in relative coordinates.
// Both paths share local gravity, so only differences in thrust accumulate.
function evade(p,dt,gravity,acceleration){
 const e=p.evasion;
 const nominal={age:p.age,position:add(p.position,e.offset),velocity:add(p.velocity,e.drift),burnRemaining:p.burnRemaining};
 const aim=interceptSolution(nominal,p.track,gravity).direction;
 const reference=steer(e.reference,aim,p.burnRemaining,dt);
 const actual=steer(p,e.direction,p.burnRemaining,dt);
 const delta=scale(sub(reference,actual),acceleration);
 e.offset=add(e.offset,add(scale(e.drift,dt),scale(delta,.5*dt*dt)));
 e.drift=add(e.drift,scale(delta,dt));
 if(len(e.offset)>=EVADE_DISTANCE)delete p.evasion;
}
export function missileAcceleration(g,p,dt,gravity){
 // Multiplayer checkpoints from before the attitude model have a nose
 // direction but no spin state or undodged reference airframe.
 if(!p.rcs){
  Object.assign(p,airframe(unit(p.forward)));
  if(p.evasion)p.evasion.reference=airframe(p.forward);
 }
 observe(g,p,g.time-dt);p.burning=false;
 if(p.burnRemaining<=1e-9||p.age>=MISSILE_BURN_SECONDS){p.burnRemaining=0;p.guidance='coasting';return [0,0,0];}
 if(!p.track||!p.lock){
  p.guidance='lost-lock';delete p.evasion;
  steer(p,p.forward,p.burnRemaining,dt);
  return [0,0,0];
 }
 // React to any received muzzle flash from the target. The launcher's
 // intended aim and the round's direction are unavailable to the seeker.
 for(const pulse of p.practice?[]:g.weaponSignals||[]){
  if(pulse.owner!==p.targetId||pulse.time<p.launchedAt||p.seenFire.includes(pulse.id)||
   g.time-pulse.time<len(sub(pulse.position,p.position))/C)continue;
  p.seenFire.push(pulse.id);
  if(belowHorizon(g,p.position,pulse.position))continue;
  if(!p.evasion)beginEvasion(p,gravity);
 }
 const burn=Math.min(dt,p.burnRemaining,MISSILE_BURN_SECONDS-p.age),acceleration=missileSpeedGain(burn,p.burnRemaining)/dt;
 if(p.evasion){
  evade(p,dt,gravity,acceleration);p.guidance='evading';
 }else{
  const solution=interceptSolution(p,p.track,gravity);
  steer(p,solution.direction,p.burnRemaining,dt);
  p.interceptTime=solution.time;p.guidance='intercept';
 }
 p.burnRemaining=p.burnRemaining>burn+1e-9?p.burnRemaining-burn:0;
 p.burning=p.burnRemaining>0;
 if(!p.burnRemaining)p.guidance='coasting';
 return scale(p.forward,acceleration);
}
export function createMissile(g,s,payload,aim){
 const track=g.tracks[s.id],target=g.ships.find(t=>track.id?t.id===track.id:t.id!==s.id);
 const forward=len(aim)>0?unit(aim):[...s.forward];
 return {id:g.nextId++,kind:'missile',payload,owner:s.id,targetId:target.id,
  position:add(s.position,scale(forward,120)),velocity:add(s.velocity,scale(forward,100)),
  ...airframe(forward),age:0,radius:MISSILE_RADIUS,launchedAt:g.time,
  burnRemaining:MISSILE_BURN_SECONDS,burning:true,seenFire:[],lock:!!track.firm,
  guidance:'intercept',track:structuredClone(track)};
}
// Relative swept segment collision prevents fast fragments tunneling through missiles.
export function missileHitTime(a0,a1,b0,b1,radius,forward=null){if(forward){const axis=unit(forward),ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u),local=p=>[dot(p,axis),dot(p,u),dot(p,v)],interval=cylinderInterval(local(sub(a0,b0)),local(sub(a1,b1)),{min:-3,max:3,radius});return interval?interval[0]:null;}const r=sub(a0,b0),d=sub(sub(a1,a0),sub(b1,b0)),A=dot(d,d),B=2*dot(r,d),K=dot(r,r)-radius*radius;if(K<=0)return 0;if(A<1e-12)return null;const D=B*B-4*A*K;if(D<0)return null;const t=(-B-Math.sqrt(D))/(2*A);return t>=0&&t<=1?t:null;}
