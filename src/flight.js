import {initializeRCS,advanceAttitude} from './rcs.js';
import {refineOrbitalIntercept,propagateOrbit} from './orbital.js';
import {tacticalCommand} from './ai-tactics.js';
import {RAILGUN_SPEED} from './ballistics.js';
import {initializeBattery,selectGun} from './railgun.js';
import {mountLayouts,muzzlePosition} from './ship-geometry.js';
export const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,n)=>a.map(v=>v*n),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.hypot(...a),unit=a=>scale(a,1/(len(a)||1));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
export function rotate(v,axis,angle){axis=unit(axis);return add(add(scale(v,Math.cos(angle)),scale(cross(axis,v),Math.sin(angle))),scale(axis,dot(axis,v)*(1-Math.cos(angle))));}
export function initializeFlight(s,forward){s.forward=unit(forward);s.up=unit(sub([0,1,0],scale(s.forward,dot([0,1,0],s.forward))));if(len(s.up)<.1)s.up=[1,0,0];s.throttle=0;s.gunAzimuth=0;s.gunElevation=0;s.gunDirection=[...s.forward];s.acceleration=[0,0,0];s.properAcceleration=[0,0,0];initializeBattery(s);initializeRCS(s);s.angularMomentum=[0,0,0];s.angularVelocity=[0,0,0];}
function vector(v,fallback){return Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)&&len(v)>.01?unit(v):fallback;}
// Keep the turn axis in camera coordinates for the duration of a gesture.
// Recomputing it from the nose every tick stalls when the nose reaches the
// requested screen edge. A fresh press picks a new axis for the current view.
function screenTurn(s,c,right,up){
 const yaw=clamp(c.yaw,-1,1),pitch=clamp(c.pitch,-1,1);
 if(!yaw&&!pitch){s.screenTurn=null;return [0,0,0];}
 const view=vector(c.cameraForward,unit(cross(up,right)));
 const basis=[right,up,view];
 if(s.screenTurn?.yaw!==yaw||s.screenTurn.pitch!==pitch){
  const direction=unit(add(scale(right,yaw),scale(up,pitch)));
  let axis=cross(s.forward,direction);
  if(len(axis)<.05)axis=scale(cross(view,direction),dot(s.forward,view)<-.0001?-1:1);
  const normal=unit(axis);
  s.screenTurn={yaw,pitch,components:basis.map(v=>dot(normal,v))};
 }
 return scale(unit(basis.reduce((sum,v,i)=>add(sum,scale(v,s.screenTurn.components[i])),[0,0,0])),.55*Math.hypot(yaw,pitch));
}
export function controlFlight(s,c,dt){
 if(s.blackout>0||(s.crew?.[0]?.health??100)<=0)s.throttle=0;
 if(s.blackout<=0&&(s.crew?.[0]?.health??100)>0&&Number.isFinite(c.throttle))s.throttle=clamp(c.throttle,0,1);
 if(s.hull<=0){s.throttle=0;return;}
 const rightAxis=unit(cross(s.forward,s.up)),camera=c.controlFrame==='camera';
 const yawAxis=camera?vector(c.cameraUp,s.up):s.up,pitchAxis=camera?vector(c.cameraRight,unit(cross(s.forward,yawAxis))):rightAxis,rollAxis=s.forward;
 if(!camera)s.screenTurn=null;
 const steer=camera?screenTurn(s,c,pitchAxis,yawAxis):add(scale(yawAxis,-clamp(c.yaw,-1,1)*.55),scale(pitchAxis,clamp(c.pitch,-1,1)*.55));
 const desiredRate=add(steer,scale(rollAxis,clamp(c.roll,-1,1)*.7));
 advanceAttitude(s,desiredRate,dt,s.blackout<=0&&(s.crew?.[0]?.health??100)>0);
 const desired=vector(c.aimDirection,s.gunDirection),right=unit(cross(s.up,s.forward));
 if(!mountLayouts[s.model]){slew(s,s,desired,s.up,right,dt);return;}
 const target=s.guns&&c.aimRange>0?add(muzzlePosition(s),scale(desired,c.aimRange)):null;
 for(const [index,gun] of (s.guns??[s]).entries()){
  const {zero}=mountLayouts[s.model][index];
  const localUp=add(scale(s.up,Math.cos(zero)),scale(right,Math.sin(zero)));
  const localRight=unit(cross(localUp,s.forward));
  const direction=target?unit(sub(target,muzzlePosition(s,index))):desired;
  slew(s,gun,direction,localUp,localRight,dt);
 }
 if(s.guns)selectGun(s);
}
function slew(s,gun,desired,up,right,dt){
 let elevation=Math.acos(clamp(dot(desired,s.forward),-1,1));
 let azimuth=Math.atan2(dot(desired,right),dot(desired,up));
 // Authored carriage follows a 200-degree track, including physical end stops.
 const minimum=-Math.PI/18,maximum=Math.PI*19/18;
 if(azimuth<minimum)azimuth+=2*Math.PI;
 if(azimuth>maximum)azimuth=(azimuth-maximum<minimum+2*Math.PI-azimuth)?maximum:minimum;
 // Prefer a reachable direction over a shorter move to an inaccurate end stop.
 const rawAzimuth=Math.atan2(dot(desired,right),dot(desired,up));
 const candidates=[{azimuth,elevation}];
 for(const alternateElevation of [-elevation,2*Math.PI-elevation]){
  if(alternateElevation < -Math.PI/9-1e-10 || alternateElevation > 10*Math.PI/9+1e-10)continue;
  for(let turn=-1;turn<=1;turn++){
   const alternate=rawAzimuth+Math.PI+turn*2*Math.PI;
   if(alternate>=minimum&&alternate<=maximum)candidates.push({azimuth:alternate,elevation:alternateElevation});
  }
 }
 const error=c=>1-dot(desired,add(scale(s.forward,Math.cos(c.elevation)),scale(add(scale(up,Math.cos(c.azimuth)),scale(right,Math.sin(c.azimuth))),Math.sin(c.elevation))));
 const travel=c=>Math.max(Math.abs(c.azimuth-gun.gunAzimuth)/.7,Math.abs(c.elevation-gun.gunElevation)/.42);
 candidates.sort((a,b)=>Math.abs(error(a)-error(b))>1e-10?error(a)-error(b):travel(a)-travel(b));
 if(s.guns)gun.canReach=error(candidates[0])<1e-10;
 ({azimuth,elevation}=candidates[0]);
 const angularDelta=azimuth-gun.gunAzimuth;
 if(s.blackout<=0&&s.weapons>0&&(s.damage?.powerAvailable??100)>10){gun.gunAzimuth+=clamp(angularDelta,-.7*dt,.7*dt);gun.gunElevation+=clamp(elevation-gun.gunElevation,-.42*dt,.42*dt);}
 gun.gunDirection=unit(add(scale(s.forward,Math.cos(gun.gunElevation)),scale(add(scale(up,Math.cos(gun.gunAzimuth)),scale(right,Math.sin(gun.gunAzimuth))),Math.sin(gun.gunElevation))));
 gun.gunError=Math.acos(clamp(dot(desired,gun.gunDirection),-1,1));
}
// Positive flight times for projectile and powered pursuit forecasts.
// Coefficients are supplied in ascending powers of time.
export function futureRoots(coefficients){
 const evaluate=(coeff,t)=>coeff.reduceRight((sum,c)=>sum*t+c,0);
 function roots(coeff,maximum){
  while(coeff.length>1&&coeff.at(-1)===0)coeff.pop();
  if(coeff.length===1)return [];
  if(coeff.length===2){const t=-coeff[0]/coeff[1];return t>=0&&t<=maximum?[t]:[];}
  const extrema=roots(coeff.slice(1).map((c,i)=>c*(i+1)),maximum);
  const bounds=[0,...extrema,maximum],found=[];
  for(let i=0;i<bounds.length-1;i++){
   let low=bounds[i],high=bounds[i+1],fl=evaluate(coeff,low),fh=evaluate(coeff,high);
   const nearZero=(value,t)=>Math.abs(value)<=1e-12*coeff.reduce((sum,c,j)=>sum+Math.abs(c)*t**j,1);
   if(nearZero(fl,low))found.push(low);
   if(fl*fh<0){
    for(let j=0;j<256&&high-low>1e-12*Math.max(1,Math.abs(low));j++){const mid=(low+high)/2,fm=evaluate(coeff,mid);if((fl<0)===(fm<0)){low=mid;fl=fm;}else high=mid;}
    found.push((low+high)/2);
   }
   if(nearZero(fh,high))found.push(high);
  }
  return found.sort((x,y)=>x-y);
 }
 while(coefficients.length>1&&coefficients.at(-1)===0)coefficients.pop();
 // Fujiwara's polynomial root bound covers every finite solution, rather than
 // truncating the forecast at a fixed number of seconds.
 const degree=coefficients.length-1,leading=Math.abs(coefficients.at(-1));
 const horizon=degree?2*Math.max(...coefficients.slice(0,-1).map((c,i)=>Math.pow(Math.abs(c)/leading,1/(degree-i)))):0;
 return Number.isFinite(horizon)?roots(coefficients,horizon).filter(t=>t>1e-8):[];
}
export function predictedIntercept(own,track,speed=RAILGUN_SPEED){
 const origin=muzzlePosition(own),r=sub(track.position,origin),v=sub(track.velocity,own.velocity);
 // A round inherits launch velocity, then falls freely: the firing ship's
 // continued engine acceleration has no effect on it.
 const a=sub(track.acceleration||[0,0,0],own.gravity||[0,0,0]);
 // |r + vt + at�/2|� = speed� t�. Isolate roots between derivative
 // extrema, then bisect; fixed-point iteration can diverge for fast targets.
 const coefficients=[dot(r,r),2*dot(r,v),dot(v,v)+dot(r,a)-speed*speed,dot(v,a),.25*dot(a,a)];
 const times=futureRoots(coefficients);
 const reachable=times.length>0,time=reachable?times[0]:null;
 if(!reachable)return {time:null,direction:unit(r),position:[...track.position],targetPosition:null,distance:null,reachable:false};
 const relative=add(r,add(scale(v,time),scale(a,.5*time*time)));
 // Compensated aim point and actual future world position are distinct: aiming
 // must account for inherited launcher velocity and the round's free fall.
 const targetPosition=add(track.position,add(scale(track.velocity,time),scale(track.acceleration||[0,0,0],.5*time*time)));
 const refined=refineOrbitalIntercept(own,track,origin,speed,{time,direction:unit(relative),reachable});
 if(refined){const t=refined.time,direction=unit(refined.direction),futureOwn=propagateOrbit(own.position,own.velocity,t,own.orbitMu,own.properAcceleration||[0,0,0],own.gravityContext).position;return {time:t,direction,position:add(origin,scale(direction,speed*t)),targetPosition:refined.targetPosition,distance:speed*t,rangeAtIntercept:len(sub(refined.targetPosition,futureOwn)),reachable:true};}
 return {time,direction:unit(relative),position:add(origin,relative),targetPosition,distance:speed*time,rangeAtIntercept:len(sub(targetPosition,add(own.position,add(scale(own.velocity,time),scale(own.acceleration||own.gravity||[0,0,0],.5*time*time))))),reachable};
}
// The AI receives an observer snapshot, never the target's true world state.
export function aiCommand(own,track,time,options={}){return tacticalCommand(own,track,time,options,predictedIntercept);}



