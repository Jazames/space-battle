import {fliesOutbound} from './fleet.js';
import {RAILGUN_SPEED} from './ballistics.js';
import {add,sub,scale,dot,len,unit,cross} from './flight.js';
import {difficultyFor,observeVolley,firingPlan,missilePlan} from './ai-behavior.js';
const reaction=.35;
const clone=x=>structuredClone(x);
// Observations are extrapolated to the sample time by sensors. Advance only the
// extra time spent waiting for the next decision; never inspect the world target.
const forecast=(target,elapsed)=>({...target,position:add(target.position,add(scale(target.velocity,elapsed),scale(target.acceleration||[0,0,0],.5*elapsed*elapsed))),velocity:add(target.velocity,scale(target.acceleration||[0,0,0],elapsed))});
export function tacticalCommand(own,track,time,options,interceptFor){
 const maneuverSide=[...String(own.id||'ship')].reduce((sum,c)=>sum+c.charCodeAt(0),0)%2?1:-1;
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
 const outbound=fliesOutbound(own.model);
 const threat=outbound?null:threats[0],missile=level==='medium'?threats.find(x=>x.p.kind==='missile'):null;
 const target=missile?{...missile.p,acceleration:[0,0,0],firm:true}:forecast(view.track,elapsed);
 const intercept=interceptFor(own,target),aim=intercept.direction,range=Math.max(100,len(sub(target.position,own.position)));
 const uncertainty=Math.max(0,Number(target.uncertainty)||0);
 const crew=(own.crew||[]).filter(m=>(m.health??100)>0),rest=own.blackout>0||own.strain>60||crew.some(m=>m.blackout>0||m.strain>60);
 const safe=Math.max(0,Math.min(4.4,...crew.map(m=>m.toleranceG??4.4))-.35)/12;
 // Turn the hull toward the engagement instead of holding the original heading
 // after a pass. Brake against measured relative velocity before a close pass.
 const relativeVelocity=sub(target.velocity,own.velocity),closing=-dot(sub(target.position,own.position),relativeVelocity)/range;
 const braking=!missile&&range<60000&&closing>350;
 const course=outbound?own.forward:braking?unit(relativeVelocity):unit(sub(view.track.position,own.position));
 const right=unit(cross(own.forward,own.up));
 let yaw=outbound?0:dot(course,right)*.9,pitch=outbound?0:dot(course,own.up)*.9;
 if(dot(course,own.forward)<-.5&&Math.abs(yaw)<.15)yaw=.7*maneuverSide;
 if(threat){const incoming=unit(sub(threat.p.position,own.position)),escape=scale(unit(cross(incoming,own.up)),maneuverSide);yaw=Math.max(-1,Math.min(1,dot(escape,unit(cross(own.forward,own.up)))));pitch=Math.max(-1,Math.min(1,dot(escape,own.up)));}
 const heat=own.railgunHeat||0;
 if(state){if(heat>=72)state.cooling=true;if(heat<=30)state.cooling=false;}
 const cooling=level==='hard'?heat>75:state.cooling;
 const permission=firingPlan(state,level,own,time,event,random);
 const ready=permission&&!own.railgunOverheated&&!cooling&&heat<=75&&(own.cooldown||0)<=0&&(own.weapons??100)>0&&(own.damage?.powerAvailable??100)>10&&!rest;
 const flightTime=intercept.time||0;
 const precise=!missile&&target.firm&&uncertainty<=8&&Math.max(0,tick-(target.time??tick))<=.2&&flightTime>0&&flightTime<=5;
 if(state){const acceleration=target.acceleration||[0,0,0],changed=state.precisionAcceleration&&len(sub(acceleration,state.precisionAcceleration))>.2;if(!precise||changed)state.precisionSince=null;else state.precisionSince??=time;state.precisionAcceleration=[...acceleration];}
 const coarse=precise&&state?.precisionSince!=null&&time-state.precisionSince>=1;
 const delay=Math.max(0,Math.min(10,flightTime-(missile?.15:.4)));
 const spreadDistance=Math.max(1,RAILGUN_SPEED*Math.max(1/60,flightTime-delay));
 // Radius at the intercept, not an angle tied to the initial target range.
 // A bounded maneuver allowance represents unknown future input, not hidden AI knowledge.
 const spreadRadius=missile?Math.min(12,3+uncertainty):coarse?Math.max(8,uncertainty+5):Math.min(150,75+uncertainty+.125*flightTime*flightTime);
 const dispersion=Math.min(.12,Math.atan(spreadRadius/spreadDistance));
 const actualRadius=Math.tan(dispersion)*spreadDistance;
 // Keep barrel slew error inside the footprint instead of firing with a fixed
 // angular tolerance that can miss by hundreds of metres on distant shots.
 const alignment=Math.min(.002,Math.atan(Math.max(1,actualRadius*.35)/Math.max(100,intercept.distance||RAILGUN_SPEED*flightTime)));
 const launch=missilePlan(state,level,options.scenario,own,time,random)&&view.track.firm===true
  &&!view.track.destroyed&&!rest;
 return {driveMode:own.damage?.fusion?.state==='offline'?'chemical':'fusion',repairCompartment:own.damage?.compartments?.find(c=>c.breaches?.some(b=>!b.sealed))?.id,aimDirection:aim,aimRange:intercept.distance,throttle:rest?0:Math.min(safe,outbound ? .22 : threat?safe:!missile&&range<30000&&closing<350?.08:.22),yaw,pitch,roll:threat?.15*maneuverSide:0,fire:ready&&intercept.reachable&&target.firm&&Math.acos(Math.max(-1,Math.min(1,dot(aim,own.gunDirection))))<alignment,launch,missile:'conventional',shot:{dispersion,delay,size:missile?'fine':coarse?'large':'medium'},tactic:missile?'missile-defense':threat?'evade':cooling?'cooling':coarse?'precision-fire':'engage',targetId:missile?.p.id};
}


