import {WHITE_CAT_CENTER_OF_MASS} from './ship-mass.js';
import {RCS_LAYOUT} from './rcs-layout.js';
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=v=>Math.hypot(...v);
const zero=()=>[0,0,0];
// Provisional mass properties: CG lies just inside the cargo-side junction.
// Ratings retain playable maneuver rates; authored mesh contains no mass/thrust data.
export function initializeRCS(ship){
 ship.mass??=80000;ship.centerOfMass??=[...WHITE_CAT_CENTER_OF_MASS];ship.inertia??=[55000000,160000000,160000000];ship.angularMomentum??=zero();ship.angularVelocity??=zero();
 return ship.rcs??={thrusters:RCS_LAYOUT.map(t=>({...t,position:[...t.position],direction:[...t.direction],maxForce:2000000,health:100,firing:0})),force:zero(),torque:zero(),acceleration:zero(),authority:1};
}
export function damageThruster(ship,id,damage){const t=initializeRCS(ship).thrusters.find(t=>t.id===id);if(t){t.health=Math.max(0,t.health-Math.max(0,damage));if(!t.health)t.firing=0;}}
// Bounded nonnegative least squares allocates the desired torque while penalizing
// unwanted translation. Every column is recalculated from its actual CG lever arm.
export function allocateThrusters(ship,desiredTorque,enabled=true){
 const rcs=initializeRCS(ship),power=enabled?Math.max(0,Math.min(1,(ship.damage?.systems?.attitude??100)/100,(ship.damage?.powerAvailable??100)/100)):0;
 // Paired steering jets can supply a bounded pure couple with no net
 // translation. They share the same angular momentum integrator as ships.
 if(rcs.maxTorque!=null){
  const demand=norm(desiredTorque);
  rcs.authority=demand?Math.min(1,rcs.maxTorque*power/demand):1;
  rcs.torque=desiredTorque.map(v=>v*rcs.authority);
  rcs.force=zero();
  return rcs;
 }
 const columns=rcs.thrusters.map(t=>{const force=t.direction.map(v=>v*t.maxForce*t.health/100*power),torque=cross(t.position.map((v,i)=>v-ship.centerOfMass[i]),force);return {force,torque,column:[...force.map(v=>v*3),...torque.map(v=>v/60)]};});
 const target=[0,0,0,...desiredTorque.map(v=>v/60)],residual=[...target],levels=columns.map(()=>0);
 if(norm(desiredTorque)>1e-6&&power>0)for(let pass=0;pass<48;pass++)for(let k=0;k<columns.length;k++){
  const a=columns[k].column,denom=dot(a,a);if(denom<1e-12)continue;
  const next=Math.max(0,Math.min(1,levels[k]+dot(a,residual)/denom)),change=next-levels[k];levels[k]=next;for(let i=0;i<6;i++)residual[i]-=a[i]*change;
 }
 rcs.force=zero();rcs.torque=zero();for(let k=0;k<columns.length;k++){rcs.thrusters[k].firing=levels[k];for(let i=0;i<3;i++){rcs.force[i]+=columns[k].force[i]*levels[k];rcs.torque[i]+=columns[k].torque[i]*levels[k];}}
 rcs.authority=norm(desiredTorque)>1?Math.max(0,Math.min(1,1-norm(desiredTorque.map((v,i)=>v-rcs.torque[i]))/norm(desiredTorque))):1;
 return rcs;
}
function rotate(v,axis,angle){const c=Math.cos(angle),s=Math.sin(angle),d=dot(axis,v),k=cross(axis,v);return v.map((x,i)=>x*c+k[i]*s+axis[i]*d*(1-c));}
export function advanceAttitude(ship,desiredWorldRate,dt,enabled=true){
 initializeRCS(ship);
 if(norm(ship.angularMomentum)<.001&&norm(desiredWorldRate)<1e-10){ship.angularMomentum=zero();ship.angularVelocity=zero();ship.rcs.force=zero();ship.rcs.torque=zero();ship.rcs.acceleration=zero();for(const t of ship.rcs.thrusters)t.firing=0;return;}
 let worldImpulse=zero();const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps;
 for(let n=0;n<steps;n++){
  const axes=[ship.forward,ship.up,cross(ship.forward,ship.up)],local=v=>axes.map(a=>dot(v,a)),world=v=>[0,1,2].map(i=>axes.reduce((s,a,k)=>s+a[i]*v[k],0));
  const momentum=local(ship.angularMomentum),omega=momentum.map((v,i)=>v/ship.inertia[i]),target=local(desiredWorldRate),gyro=cross(omega,momentum);
  const torque=omega.map((v,i)=>ship.inertia[i]*(target[i]-v)/.12+gyro[i]);
  const rcs=allocateThrusters(ship,torque,enabled),worldTorque=world(rcs.torque),oldRate=world(omega);
  ship.angularMomentum=ship.angularMomentum.map((v,i)=>v+worldTorque[i]*h);
  const newRate=world(local(ship.angularMomentum).map((v,i)=>v/ship.inertia[i])),rate=oldRate.map((v,i)=>(v+newRate[i])/2),speed=norm(rate);
  if(speed>1e-12){const axis=rate.map(v=>v/speed);ship.forward=rotate(ship.forward,axis,speed*h);ship.up=rotate(ship.up,axis,speed*h);}
  const fl=norm(ship.forward);ship.forward=ship.forward.map(v=>v/fl);const projection=dot(ship.up,ship.forward);ship.up=ship.up.map((v,i)=>v-projection*ship.forward[i]);const ul=norm(ship.up);ship.up=ship.up.map(v=>v/ul);
  const force=world(rcs.force);worldImpulse=worldImpulse.map((v,i)=>v+force[i]*h/ship.mass);
 }
 ship.angularVelocity=[ship.forward,ship.up,cross(ship.forward,ship.up)].map((axis,i)=>dot(ship.angularMomentum,axis)/ship.inertia[i]);
 ship.rcs.acceleration=worldImpulse.map(v=>dt>0?v/dt:0);
}
