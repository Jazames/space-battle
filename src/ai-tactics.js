import {penetratingSize} from './fleet.js';
import {navigate} from './ai-navigation.js';
import {RAILGUN_SPEED,shotPattern,footprintDiameter} from './ballistics.js';
import {add,sub,scale,dot,len} from './flight.js';
import {difficultyFor,observeVolley,firingPlan,lowerLevelShot,missilePlan} from './ai-behavior.js';
const reaction=.35;
const clone=x=>structuredClone(x);
// Observations are extrapolated to the sample time by sensors. Advance only the
// extra time spent waiting for the next decision; never inspect the world target.
const forecast=(target,elapsed)=>({...target,position:add(target.position,add(scale(target.velocity,elapsed),scale(target.acceleration||[0,0,0],.5*elapsed*elapsed))),velocity:add(target.velocity,scale(target.acceleration||[0,0,0],elapsed))});
export function tacticalCommand(own,track,time,options,interceptFor){
 const level=difficultyFor(options.difficulty),random=options.random??Math.random;
 const state=options.state??{};
 if(state.level!==level||time<state.lastTime){
  for(const key of Object.keys(state))delete state[key];
  state.level=level;
 }
 let event={};
 if(!state.view||time>=state.nextReaction){
  state.view=clone({track,projectiles:options.projectiles||[],alerts:own.railgunAlerts});
  state.nextReaction=time+reaction;
  state.decisionTime=time;
  event=observeVolley(state,state.view,time);
 }
 state.lastTime=time;
 const view=state.view,tick=state.decisionTime,elapsed=time-tick;
 const threats=view.projectiles.filter(p=>p.owner!==own.id&&Array.isArray(p.position)&&Array.isArray(p.velocity)).map(p=>forecast(p,elapsed)).map(p=>{
  const r=sub(p.position,own.position),v=sub(p.velocity,own.velocity),closing=-dot(r,v)/(dot(v,v)||1),miss=len(add(r,scale(v,Math.max(0,closing))));
  return {p,time:closing,miss};
 }).filter(x=>x.time>0&&x.time<18&&x.miss<(x.p.kind==='missile'?2500:650+(x.p.cloudRadius||0))).sort((a,b)=>a.time-b.time);
 const threat=threats[0],missile=level==='medium'?threats.find(x=>x.p.kind==='missile'):null;
 const opponent=forecast(view.track,elapsed);
 const target=missile?{...missile.p,acceleration:[0,0,0],firm:true}:opponent;
 const intercept=interceptFor(own,target),aim=intercept.direction;
 const uncertainty=Math.max(0,Number(target.uncertainty)||0);
 const crew=(own.crew||[]).filter(m=>(m.health??100)>0),rest=own.blackout>0||own.strain>60||crew.some(m=>m.blackout>0||m.strain>60);
 const safe=Math.max(0,Math.min(4.4,...crew.map(m=>m.toleranceG??4.4))-.35)/12;
 const {yaw,pitch,roll,throttle,evading}=navigate(own,opponent,state,level,time,event,threat,safe,random,options.scenario);
 const heat=own.railgunHeat||0;
 if(state){if(heat>=72)state.cooling=true;if(heat<=30)state.cooling=false;}
 const cooling=level==='hard'?heat>75:state.cooling;
 const armed=!options.weaponsLocked;
 const scheduled=armed&&firingPlan(state,level,own,time,event,random);
 const lower=(level==='novice'||level==='easy')&&options.scenario!=='tutorial-encounter';
 const {permission,size}=lower?lowerLevelShot(state,level,own,target,time,scheduled)
  :{permission:scheduled,size:missile?'fine':penetratingSize(target.model)};
 const finishing=lower&&size==='large';
 const ready=permission&&!own.railgunOverheated&&!cooling&&heat<=75&&(own.cooldown||0)<=0&&(own.weapons??100)>0&&(own.damage?.powerAvailable??100)>10&&!rest;
 const flightTime=intercept.time||0;
 const precise=!missile&&target.firm&&uncertainty<=8&&Math.max(0,tick-(target.time??tick))<=.2&&flightTime>0&&flightTime<=5;
 if(state){const acceleration=target.acceleration||[0,0,0],changed=state.precisionAcceleration&&len(sub(acceleration,state.precisionAcceleration))>.2;if(!precise||changed)state.precisionSince=null;else state.precisionSince??=time;state.precisionAcceleration=[...acceleration];}
 const focused=finishing||(!lower&&precise&&state.precisionSince!=null&&time-state.precisionSince>=1);
 // Radius at the intercept, not an angle tied to the initial target range.
 // A bounded maneuver allowance represents unknown future input, not hidden AI knowledge.
 const spreadRadius=missile?Math.min(12,3+uncertainty):focused?Math.max(8,uncertainty+5):Math.min(150,75+uncertainty+.125*flightTime*flightTime);
 const range=flightTime*RAILGUN_SPEED;
 const shot={size,...shotPattern(range,2*spreadRadius)};
 const actualRadius=footprintDiameter(range,shot)/2;
 // Keep barrel slew error inside the footprint instead of firing with a fixed
 // angular tolerance that can miss by hundreds of metres on distant shots.
 const alignment=Math.min(.002,Math.atan(Math.max(1,actualRadius*.35)/Math.max(100,intercept.distance||RAILGUN_SPEED*flightTime)));
 const launch=armed&&missilePlan(state,level,options.scenario,own,time,random)&&view.track.firm===true
  &&!view.track.destroyed&&!rest;
 // A live mount controller can test alignment after this frame's slew.
 const aligned=Math.acos(Math.max(-1,Math.min(1,dot(aim,own.gunDirection))))<alignment;
 const fire=armed&&ready&&intercept.reachable&&target.firm&&(options.deferAlignment||aligned);
 return {driveMode:own.damage?.fusion?.state==='offline'?'chemical':'fusion',repairCompartment:own.damage?.compartments?.find(c=>c.breaches?.some(b=>!b.sealed))?.id,aimDirection:aim,aimRange:intercept.distance,throttle:rest?0:throttle,yaw,pitch,roll,evading,fire,...(options.deferAlignment?{fireTolerance:alignment}:{}),launch,missile:'conventional',shot,tactic:missile?'missile-defense':evading?'evade':cooling?'cooling':focused?'precision-fire':'engage',targetId:missile?.p.id};
}


