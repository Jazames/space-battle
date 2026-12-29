import {cylinderInterval} from './damage-geometry.js';
import {add,sub,scale,dot,len,unit,cross} from './flight.js';
import {MISSILE_BURN_SECONDS,missileReach,missileSpeedGain} from './missile-motor.js';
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
 let previous=0,t=Math.min(.05,horizon);
 while(t<horizon&&len(displacement(t))>reach(t)){
  previous=t;t=Math.min(horizon,t*1.12+.05);
 }
 if(!horizon||len(displacement(t))>reach(t))return {time:null,direction:unit(displacement(Math.min(30,len(r)/Math.max(100,len(v)))))};
 for(let i=0;i<35;i++){const mid=(previous+t)/2;if(len(displacement(mid))>reach(mid))previous=mid;else t=mid;}
 return {time:t,direction:unit(displacement(t))};
}
function observe(g,p){const targetId=p.targetId,frames=g.history||[];for(let i=frames.length-1;i>=0;i--){const frame=frames[i],target=frame.ships.find(s=>s.id===targetId);if(!target||g.time-frame.time<len(sub(target.position,p.position))/C)continue;const age=g.time-frame.time;p.lock=target.hull>0;if(p.lock)p.track={position:add(target.position,add(scale(target.velocity,age),scale(target.acceleration,.5*age*age))),velocity:add(target.velocity,scale(target.acceleration,age)),acceleration:[...target.acceleration],time:frame.time};return;}}
const EVADE_DISTANCE=1000;
function beginEvasion(p,gravity){
 const axis=p.track&&p.lock?interceptSolution(p,p.track,gravity).direction:p.forward;
 const ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u);
 const angle=Math.random()*2*Math.PI;
 p.evasion={direction:add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle))),
  offset:[0,0,0],drift:[0,0,0]};
}
// Follow a second, undodged guidance solution in relative coordinates.
// Both paths share local gravity, so only differences in thrust accumulate.
function evade(p,dt,gravity,acceleration){
 const e=p.evasion;
 const nominal={age:p.age,position:add(p.position,e.offset),velocity:add(p.velocity,e.drift),burnRemaining:p.burnRemaining};
 const direction=p.track&&p.lock?interceptSolution(nominal,p.track,gravity).direction:[0,0,0];
 const delta=scale(sub(direction,e.direction),acceleration);
 e.offset=add(e.offset,add(scale(e.drift,dt),scale(delta,.5*dt*dt)));
 e.drift=add(e.drift,scale(delta,dt));
 if(len(e.offset)>=EVADE_DISTANCE)delete p.evasion;
 return e.direction;
}
export function missileAcceleration(g,p,dt,gravity){
 observe(g,p);p.burning=false;
 if(p.burnRemaining<=1e-9||p.age>=MISSILE_BURN_SECONDS){p.burnRemaining=0;p.guidance='coasting';return [0,0,0];}
 // React to any received muzzle flash from the target. The launcher's
 // intended aim and the round's direction are unavailable to the seeker.
 for(const pulse of p.practice?[]:g.weaponSignals||[]){
  if(pulse.owner!==p.targetId||pulse.time<p.launchedAt||p.seenFire.includes(pulse.id)||
   g.time-pulse.time<len(sub(pulse.position,p.position))/C)continue;
  p.seenFire.push(pulse.id);
  if(!p.evasion)beginEvasion(p,gravity);
 }
 const burn=Math.min(dt,p.burnRemaining,MISSILE_BURN_SECONDS-p.age),acceleration=missileSpeedGain(burn,p.burnRemaining)/dt;
 let direction;
 if(p.evasion){
  direction=evade(p,dt,gravity,acceleration);p.guidance='evading';
 }else if(p.track&&p.lock){
  const solution=interceptSolution(p,p.track,gravity);
  direction=solution.direction;p.interceptTime=solution.time;p.guidance='intercept';
 }else{p.guidance='lost-lock';return [0,0,0];}
 p.burnRemaining=p.burnRemaining>burn+1e-9?p.burnRemaining-burn:0;
 p.burning=p.burnRemaining>0;p.forward=unit(direction);
 if(!p.burnRemaining)p.guidance='coasting';
 return scale(p.forward,acceleration);
}
export function createMissile(g,s,payload,aim){const track=g.tracks[s.id],target=g.ships.find(t=>track.id?t.id===track.id:t.id!==s.id);return {id:g.nextId++,kind:'missile',payload,owner:s.id,targetId:target.id,position:add(s.position,scale(aim,120)),velocity:add(s.velocity,scale(aim,100)),forward:[...aim],age:0,radius:MISSILE_RADIUS,launchedAt:g.time,burnRemaining:MISSILE_BURN_SECONDS,burning:true,seenFire:[],lock:!!track.firm,guidance:'intercept',track:structuredClone(track)};}
// Relative swept segment collision prevents fast fragments tunneling through missiles.
export function missileHitTime(a0,a1,b0,b1,radius,forward=null){if(forward){const axis=unit(forward),ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u),local=p=>[dot(p,axis),dot(p,u),dot(p,v)],interval=cylinderInterval(local(sub(a0,b0)),local(sub(a1,b1)),{min:-3,max:3,radius});return interval?interval[0]:null;}const r=sub(a0,b0),d=sub(sub(a1,a0),sub(b1,b0)),A=dot(d,d),B=2*dot(r,d),K=dot(r,r)-radius*radius;if(K<=0)return 0;if(A<1e-12)return null;const D=B*B-4*A*K;if(D<0)return null;const t=(-B-Math.sqrt(D))/(2*A);return t>=0&&t<=1?t:null;}
