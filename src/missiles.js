import {cylinderInterval} from './damage-geometry.js';
import {add,sub,scale,dot,len,unit,cross} from './flight.js';
export const MISSILE_ACCELERATION=7*9.80665,MISSILE_BURN_SECONDS=300,MISSILE_RADIUS=.8;
const C=299792458;
// Earliest reachable intercept under a constant measured target acceleration.
// Recomputed during flight; orbit curvature and future maneuvers remain estimates.
export function interceptSolution(missile,track,gravity=[0,0,0]){
 const r=sub(track.position,missile.position),v=sub(track.velocity,missile.velocity),a=sub(track.acceleration||[0,0,0],gravity),burn=Math.max(0,missile.burnRemaining);
 const displacement=t=>add(r,add(scale(v,t),scale(a,.5*t*t)));
 const reach=t=>MISSILE_ACCELERATION*(t<=burn?.5*t*t:burn*t-.5*burn*burn);
 let previous=0,t=.05;while(t<300&&len(displacement(t))>reach(t)){previous=t;t=t*1.12+.05;}
 if(t>=300)return {time:null,direction:unit(displacement(Math.min(30,len(r)/Math.max(100,len(v)))))};
 for(let i=0;i<35;i++){const mid=(previous+t)/2;if(len(displacement(mid))>reach(mid))previous=mid;else t=mid;}
 return {time:t,direction:unit(displacement(t))};
}
function observe(g,p){const targetId=p.targetId,frames=g.history||[];for(let i=frames.length-1;i>=0;i--){const frame=frames[i],target=frame.ships.find(s=>s.id===targetId);if(!target||g.time-frame.time<len(sub(target.position,p.position))/C)continue;const age=g.time-frame.time;p.lock=target.hull>0;if(p.lock)p.track={position:add(target.position,add(scale(target.velocity,age),scale(target.acceleration,.5*age*age))),velocity:add(target.velocity,scale(target.acceleration,age)),acceleration:[...target.acceleration],time:frame.time};return;}}
export function missileAcceleration(g,p,dt,gravity){
 observe(g,p);p.burning=false;
 for(const pulse of p.practice?[]:g.weaponSignals||[]){if(pulse.owner!==p.targetId||pulse.time<p.launchedAt||p.seenFire.includes(pulse.id)||g.time-pulse.time<len(sub(pulse.position,p.position))/C)continue;p.seenFire.push(pulse.id);
  if(p.evadeRemaining<=0&&p.burnRemaining>0){const path=unit(sub(p.velocity,p.referenceVelocity)),axis=len(path)>.01?path:p.forward,ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u),angle=Math.random()*Math.PI*2;p.evadeDirection=add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle)));p.evadeRemaining=2+Math.random()*3;p.evadeDuration=p.evadeRemaining;}
 }
 if(p.burnRemaining<=1e-9){p.burnRemaining=0;p.guidance='coasting';return [0,0,0];}
 let direction;if(p.evadeRemaining>0){direction=p.evadeDirection;p.evadeRemaining=Math.max(0,p.evadeRemaining-dt);p.guidance='evading';}else if(p.track&&p.lock){const solution=interceptSolution(p,p.track,gravity);direction=solution.direction;p.interceptTime=solution.time;p.guidance='intercept';}else{p.guidance='lost-lock';return [0,0,0];}
 const burn=Math.min(dt,p.burnRemaining);p.burnRemaining=Math.max(0,p.burnRemaining-burn);p.burning=burn>0;p.forward=unit(direction);if(!p.burnRemaining)p.guidance='coasting';return scale(p.forward,MISSILE_ACCELERATION*burn/dt);
}
export function createMissile(g,s,payload,aim){const track=g.tracks[s.id],target=g.ships.find(t=>track.id?t.id===track.id:t.id!==s.id);return {id:g.nextId++,kind:'missile',payload,owner:s.id,targetId:target.id,position:add(s.position,scale(aim,120)),velocity:add(s.velocity,scale(aim,100)),referenceVelocity:[...s.velocity],forward:[...aim],age:0,radius:MISSILE_RADIUS,launchedAt:g.time,burnRemaining:MISSILE_BURN_SECONDS,burning:true,evadeRemaining:0,seenFire:[],lock:!!track.firm,guidance:'intercept',track:structuredClone(track)};}
// Relative swept segment collision prevents fast fragments tunneling through missiles.
export function missileHitTime(a0,a1,b0,b1,radius,forward=null){if(forward){const axis=unit(forward),ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(axis,ref)),v=cross(axis,u),local=p=>[dot(p,axis),dot(p,u),dot(p,v)],interval=cylinderInterval(local(sub(a0,b0)),local(sub(a1,b1)),{min:-3,max:3,radius});return interval?interval[0]:null;}const r=sub(a0,b0),d=sub(sub(a1,a0),sub(b1,b0)),A=dot(d,d),B=2*dot(r,d),K=dot(r,r)-radius*radius;if(K<=0)return 0;if(A<1e-12)return null;const D=B*B-4*A*K;if(D<0)return null;const t=(-B-Math.sqrt(D))/(2*A);return t>=0&&t<=1?t:null;}
