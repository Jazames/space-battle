import {add,sub,scale,dot,len,unit,cross} from './flight.js';
import {MAX_FUSION_ACCELERATION as maxG} from './crew.js';
import {fliesOutbound} from './fleet.js';
import {RAILGUN_SPEED} from './ballistics.js';
import {DOGFIGHT_PASS_SECONDS} from './dogfight.js';

const clamp=(x,n)=>Math.max(-n,Math.min(n,x));
const lateral=(v,axis)=>sub(v,scale(axis,dot(v,axis)));
const limit=(v,n)=>len(v)>n?scale(unit(v),n):v;
const zero=[0,0,0];

// A coasting reference follows the same local gravity as the pilot. Only
// cross-track drift matters, so along-track thrust need not be integrated.
function reference(state,own,axis,time){
 const path=state.path??={axis,position:own.position,velocity:own.velocity,time};
 const dt=time-path.time,g=own.gravity??zero;
 path.position=add(path.position,scale(add(path.velocity,scale(g,dt/2)),dt));
 path.velocity=add(path.velocity,scale(g,dt));
 path.time=time;
 return {axis:path.axis,offset:lateral(sub(own.position,path.position),path.axis),
  drift:lateral(sub(own.velocity,path.velocity),path.axis)};
}

function sideVector(axis,up,angle){
 let side=cross(axis,up);
 if(len(side)<.01)side=cross(axis,Math.abs(axis[0])<.9?[1,0,0]:[0,1,0]);
 side=unit(side);
 return add(scale(side,Math.cos(angle)),scale(cross(side,axis),Math.sin(angle)));
}

export function steer(own,acceleration,safe,evading){
 const course=unit(acceleration),facing=dot(course,own.forward);
 const right=unit(cross(own.forward,own.up));
 let yaw=clamp(dot(course,right)*2,1),pitch=clamp(dot(course,own.up)*2,1);
 if(facing<0&&Math.hypot(yaw,pitch)<.2)yaw=1;
 return {yaw,pitch,roll:0,evading,
  throttle:Math.min(safe,len(acceleration)/maxG)*Math.max(0,facing)};
}

export function navigate(own,target,state,level,time,event,threat,safe,random,scenario,chaseCourse){
 if(fliesOutbound(own.model))return {yaw:0,pitch:0,roll:0,throttle:Math.min(.22,safe),evading:false};
 const delta=sub(target.position,own.position),range=len(delta),axis=unit(delta);
 const relative=sub(target.velocity,own.velocity),closing=-dot(relative,axis);
 const path=reference(state,own,axis,time);
 const easy=level==='easy',hard=level==='hard';
 const trigger=level==='novice'?event.third:event.newVolley;
 if(trigger){
  const eta=event.arrival?event.arrival-time:threat?.time??range/RAILGUN_SPEED;
  state.side=-(state.side??-1);
  const angle=easy||level==='novice'?(state.side>0?0:Math.PI):random()*2*Math.PI;
  const direction=sideVector(path.axis,own.up,angle);
  const distance=hard?3000+random()*4000:level==='medium'?4000:easy?2000:1000;
  const baseline=easy?zero:add(path.offset,scale(path.drift,eta));
  state.dodge={until:time+Math.max(.5,eta),direction,distance,baseline,turnAt:hard?time+2+random()*4:Infinity};
 }
 if(state.dodge?.until<=time)state.dodge=null;
 const dodge=state.dodge;
 const capacity=safe*maxG;
 if(hard){
  // Match lateral velocity and close or open the gap to 50 km.
  const error=range-50000;
  const speed=Math.sign(error)*Math.min(1200,Math.sqrt(2*capacity*.55*Math.abs(error)),Math.abs(error)/12);
  let demand=limit(add(scale(axis,(speed-closing)/5),scale(lateral(relative,axis),1/8)),capacity);
  if(dodge){
   if(time>=dodge.turnAt){
    dodge.direction=sideVector(axis,own.up,random()*2*Math.PI);
    dodge.turnAt=time+2+random()*4;
   }
   // Sedna pursuers sidestep the volley while continuing to lead
   // White Cat. The ordinary hard AI tries to settle at 50 km.
   if(chaseCourse){
    const side=Math.min(capacity,2*dodge.distance/Math.max(1,dodge.until-time)**2);
    return steer(own,add(scale(unit(chaseCourse),capacity),scale(dodge.direction,side)),safe,true);
   }
   demand=add(scale(demand,.65),scale(dodge.direction,capacity*dodge.distance/7000));
  }
  return steer(own,demand,safe,!!dodge);
 }
 const intercept=unit(add(delta,scale(relative,Math.min(30,range/1500))));
 const braking=range<60000&&closing>350;
 const forward=braking?unit(relative):intercept;
 // A straight burn would turn the 300-second pass into a much earlier encounter.
 // Once the pilot changes trajectory, resume ordinary pursuit.
 if(scenario==='dogfight'&&target.thrust>.1)state.pursuing=true;
 const onPass=scenario==='dogfight'&&!state.pursuing&&time<DOGFIGHT_PASS_SECONDS;
 const cruise=onPass ? 0 : range<30000&&closing<350 ? .08 : easy ? .30 : .22;
 let demand=scale(forward,Math.min(capacity,maxG*cruise));
 if(dodge){
  const remaining=Math.max(2,dodge.until-time);
  const aim=add(dodge.baseline,scale(dodge.direction,dodge.distance));
  const correction=sub(sub(aim,path.offset),scale(path.drift,remaining));
  const across=limit(scale(correction,2/(remaining*remaining)),capacity*(easy ? .35 : .8));
  const along=Math.min(maxG*cruise,Math.sqrt(Math.max(0,capacity**2-len(across)**2)));
  demand=add(scale(path.axis,along),across);
 }else if(easy&&dot(axis,path.axis)>0&&!braking&&(!onPass||state.side)){
  // Ease back onto the initial intercept line between alternating dodges.
  const correction=add(scale(path.offset,onPass?-.01:-.008),scale(path.drift,-.18));
  demand=add(scale(path.axis,len(demand)),limit(correction,capacity*.45));
 }
 return steer(own,demand,safe,!!dodge);
}
