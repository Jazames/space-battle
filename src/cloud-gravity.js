import {includeShard,resetBounds} from './projectile-clouds.js';
import {orbitalGravity} from './orbital.js';
function fieldAt(position,mu,field){const acceleration=orbitalGravity(position,mu,field),j=new Float64Array(9);
 const add=(v,m)=>{const r=Math.hypot(...v),k=m/r**3,h=3*m/r**5;for(let a=0;a<3;a++)for(let b=0;b<3;b++)j[a*3+b]+=h*v[a]*v[b]-(a===b?k:0);};
 add(position,mu);if(field)add(position.map((v,i)=>v-field.parent[i]),field.parentMu);return {acceleration,j};}
function curvature(center,radius,mu,field){const r=Math.hypot(...center)-radius;if(r<=0)return Infinity;let bound=48*mu/r**4;if(field){const d=Math.hypot(...center.map((v,i)=>v-field.parent[i]))-radius;if(d<=0)return Infinity;bound+=48*field.parentMu/d**4;}return bound;}
export function advanceCloud(c,dt,mu,start,end,targets,errorBudgets){
 if(c.shards.length<8||c.shards[0].kind!=='fragment')return false;
 // Exact integration near every potential collision partner.
 for(const t of targets){let d2=0;for(let i=0;i<3;i++){const d=Math.max(0,c.min[i]-t.position[i],t.position[i]-c.max[i]);d2+=d*d;}if(d2<(5000+(t.radius||140))**2)return false;}
 const center=c.min.map((v,i)=>(v+c.max[i])*.5),velocity=c.vmin.map((v,i)=>(v+c.vmax[i])*.5),radius=Math.hypot(...c.max.map((v,i)=>(v-c.min[i])*.5)),spreadSpeed=Math.hypot(...c.vmax.map((v,i)=>(v-c.vmin[i])*.5));
 const a=fieldAt(center,mu,start),nextCenter=center.map((v,i)=>v+velocity[i]*dt+.5*a.acceleration[i]*dt*dt),nextRadius=radius+spreadSpeed*dt+10*dt*dt,b=fieldAt(nextCenter,mu,end);
 const accelerationError=Math.max(curvature(center,radius,mu,start)*radius*radius,curvature(nextCenter,nextRadius,mu,end)*nextRadius*nextRadius);
 const increment=accelerationError*dt*Math.max(dt,c.remaining),used=errorBudgets[c.id]||0;
 // Conservative accumulated future displacement budget: at most five millimetres.
 if(!Number.isFinite(increment)||used+increment>.005)return false;errorBudgets[c.id]=used+increment;
 const half=.5*dt,h=.5*dt*dt;
 resetBounds(c);
 c.before??=[];
 for(let i=0;i<c.shards.length;i++){
  const p=c.shards[i],x=p.position[0]-center[0],y=p.position[1]-center[1],z=p.position[2]-center[2],j=a.j,k=b.j;
  const ax=a.acceleration[0]+j[0]*x+j[1]*y+j[2]*z,ay=a.acceleration[1]+j[3]*x+j[4]*y+j[5]*z,az=a.acceleration[2]+j[6]*x+j[7]*y+j[8]*z;
  // Ping-pong the two endpoints. The old one stays available to swept
  // collision tests even when another fuse subdivides this tick.
  const position=c.before[i]||[0,0,0],v=p.velocity;
  c.before[i]=p.position;
  position[0]=p.position[0]+v[0]*dt+ax*h;
  position[1]=p.position[1]+v[1]*dt+ay*h;
  position[2]=p.position[2]+v[2]*dt+az*h;
  const dx=position[0]-nextCenter[0],dy=position[1]-nextCenter[1],dz=position[2]-nextCenter[2];
  v[0]+=half*(ax+b.acceleration[0]+k[0]*dx+k[1]*dy+k[2]*dz);
  v[1]+=half*(ay+b.acceleration[1]+k[3]*dx+k[4]*dy+k[5]*dz);
  v[2]+=half*(az+b.acceleration[2]+k[6]*dx+k[7]*dy+k[8]*dz);
  p.position=position;
  p.age+=dt;
  includeShard(c,p);
 }
 return true;
}
