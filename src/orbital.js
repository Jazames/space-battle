import {AstroTime,GeoMoon,JupiterMoons} from '../vendor/astronomy.js';
const AU=149597870700,parentSamples=new Map();
// Five-second ephemeris samples are linearly interpolated in inertial EQJ;
// the bounded shared cache also serves future prediction without target truth.
export function parentPosition(context,seconds=0){
 const absolute=context.tt*86400+(context.offset||0)+seconds,bucket=Math.floor(absolute/5),fraction=absolute/5-bucket;
 function sample(index){const key=context.body+':'+index;let value=parentSamples.get(key);if(!value){const t=AstroTime.FromTerrestrialTime(index*5/86400),v=context.body==='Moon'?GeoMoon(t):JupiterMoons(t)[context.body.toLowerCase()];value=[-v.x*AU,-v.y*AU,-v.z*AU];if(parentSamples.size>=4096)parentSamples.delete(parentSamples.keys().next().value);parentSamples.set(key,value);}return value;}
 const a=sample(bucket),b=sample(bucket+1);return a.map((v,i)=>v+(b[i]-v)*fraction);
}
// Body-centred acceleration subtracts the parent's pull on the origin.
// https://docs.tudat.space/en/stable/user-guide/state-propagation/propagation-setup/translational/third-body-acceleration.html
export function differentialGravity(position,parent,mu){const x=parent[0]-position[0],y=parent[1]-position[1],z=parent[2]-position[2],direct=mu/Math.hypot(x,y,z)**3,indirect=mu/Math.hypot(...parent)**3;return [x*direct-parent[0]*indirect,y*direct-parent[1]*indirect,z*direct-parent[2]*indirect];}
// Prepare a field once per shared instant, rather than once per projectile.
export function prepareGravity(context,seconds=0){if(!context)return null;const parent=parentPosition(context,seconds),k=context.parentMu/Math.hypot(...parent)**3;return {parent,parentMu:context.parentMu,indirect:[parent[0]*k,parent[1]*k,parent[2]*k]};}
// Shared spherical-gravity velocity Verlet step, in metres and seconds.
export function orbitalGravity(position,mu,context,seconds=0,out=[0,0,0]){
 const px=position[0],py=position[1],pz=position[2],r=Math.hypot(px,py,pz),k=r>0?-mu/r**3:0;
 out[0]=px*k;out[1]=py*k;out[2]=pz*k;
 if(!context||!(mu>0))return out;
 const field=context.parent?context:prepareGravity(context,seconds),parent=field.parent,x=parent[0]-px,y=parent[1]-py,z=parent[2]-pz,direct=field.parentMu/Math.hypot(x,y,z)**3;
 out[0]=out[0]+x*direct-field.indirect[0];
 out[1]=out[1]+y*direct-field.indirect[1];
 out[2]=out[2]+z*direct-field.indirect[2];
 return out;
}
const ZERO_ACCELERATION=[0,0,0];
// A fragment batch can supply its own output and acceleration buffers. The
// position must be distinct from the start, but velocity can update in place.
export function orbitalStep(position,velocity,dt,mu,proper=ZERO_ACCELERATION,context,seconds=0,endContext,reuse){
 // For an unpowered fragment in a static field, the previous endpoint's
 // exact acceleration is also the next step's starting acceleration.
 const coast=reuse&&!context&&!endContext&&proper===ZERO_ACCELERATION;
 const a=coast&&reuse.mu===mu&&reuse.x===position[0]&&reuse.y===position[1]&&reuse.z===position[2]
  ? reuse.acceleration : orbitalGravity(position,mu,context,seconds,reuse?.acceleration);
 const ax=a[0]+proper[0],ay=a[1]+proper[1],az=a[2]+proper[2];
 const h=.5*dt*dt,p=reuse?.position??[0,0,0],v=reuse?.velocity??[0,0,0];
 p[0]=position[0]+velocity[0]*dt+ax*h;
 p[1]=position[1]+velocity[1]*dt+ay*h;
 p[2]=position[2]+velocity[2]*dt+az*h;
 const next=orbitalGravity(p,mu,endContext||context,endContext?0:seconds+dt,a);
 next[0]+=proper[0];next[1]+=proper[1];next[2]+=proper[2];
 const half=.5*dt;
 v[0]=velocity[0]+(ax+next[0])*half;
 v[1]=velocity[1]+(ay+next[1])*half;
 v[2]=velocity[2]+(az+next[2])*half;
 if(reuse){
  reuse.mu=coast?mu:NaN;
  reuse.x=p[0];reuse.y=p[1];reuse.z=p[2];
 }
 return reuse??{position:p,velocity:v,acceleration:next};
}
export function propagateOrbit(position,velocity,time,mu,proper=[0,0,0],context){
 // Small steps resolve curvature, with a work bound for very distant forecasts.
 const orbitalScale=Math.sqrt(Math.hypot(...position)**3/mu);
 const count=Math.max(1,Math.min(8192,Math.ceil(time/Math.min(2,orbitalScale/500))));
 let state={position:[...position],velocity:[...velocity]};
 for(let i=0;i<count;i++)state=orbitalStep(state.position,state.velocity,time/count,mu,proper,context,i*time/count);
 return state;
}
function solve(matrix,rhs){
 const a=matrix.map((row,i)=>[...row,rhs[i]]),n=rhs.length;
 for(let i=0;i<n;i++){
  let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;
  [a[i],a[pivot]]=[a[pivot],a[i]];if(Math.abs(a[i][i])<1e-14)return null;
  const divisor=a[i][i];for(let k=i;k<=n;k++)a[i][k]/=divisor;
  for(let j=0;j<n;j++)if(j!==i){const factor=a[j][i];for(let k=i;k<=n;k++)a[j][k]-=factor*a[i][k];}
 }
 return a.map(row=>row[n]);
}
// Shoot from a known own state toward an observed constant-proper-acceleration
// track. No target truth or future control commands enter this calculation.
export function refineOrbitalIntercept(own,track,origin,speed,seed){
 const mu=own.orbitMu;if(!(mu>0)||!seed.reachable)return null;
 const gravity=orbitalGravity(own.position,mu,own.gravityContext);
 if(!own.gravity||Math.hypot(...gravity.map((v,i)=>v-own.gravity[i]))>1e-5*Math.max(1,Math.hypot(...gravity)))return null;
 const targetGravity=orbitalGravity(track.position,mu,own.gravityContext),proper=(track.acceleration||targetGravity).map((v,i)=>v-targetGravity[i]);
 let x=[...seed.direction.map(v=>v*speed),seed.time];
 const evaluate=q=>{
  const t=q[3],target=propagateOrbit(track.position,track.velocity,t,mu,proper,own.gravityContext).position;
  const round=propagateOrbit(origin,own.velocity.map((v,i)=>v+q[i]),t,mu,[0,0,0],own.gravityContext).position;
  return {target,residual:[...round.map((v,i)=>v-target[i]),(Math.hypot(...q.slice(0,3))-speed)*t]};
 };
 for(let iteration=0;iteration<12;iteration++){
  const result=evaluate(x),error=Math.hypot(...result.residual);
  if(error<.05)return {time:x[3],direction:x.slice(0,3).map(v=>v/speed),targetPosition:result.target,proper};
  const columns=x.map((v,j)=>{const h=j===3?Math.max(.001,Math.abs(v)*1e-5):.05,q=[...x];q[j]+=h;const f=evaluate(q).residual;return f.map((v,i)=>(v-result.residual[i])/h);});
  const delta=solve(result.residual.map((_,i)=>columns.map(c=>c[i])),result.residual.map(v=>-v));if(!delta)return null;
  let accepted=false;
  for(let damping=1;damping>=1/64;damping/=2){const candidate=x.map((v,i)=>v+damping*delta[i]);if(candidate[3]>0&&candidate.every(Number.isFinite)&&Math.hypot(...evaluate(candidate).residual)<error){x=candidate;accepted=true;break;}}
  if(!accepted)return null;
 }
 return null;
}




