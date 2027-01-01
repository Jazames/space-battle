const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
// The closest point of the sight line must clear the reference sphere.
export function aboveHorizon(a,b,radius){
 const ab=sub(b,a),t=Math.max(0,Math.min(1,-dot(a,ab)/(dot(ab,ab)||1)));
 return Math.hypot(a[0]+ab[0]*t,a[1]+ab[1]*t,a[2]+ab[2]*t)>=radius;
}
export function axisOrientation(axis){
 const y=unit([axis.north.x,axis.north.y,axis.north.z]);
 // IAU reference equatorial node: RA(alpha + 90 degrees).
 const alpha=axis.ra*Math.PI/12,w=(axis.spin%360)*Math.PI/180;
 const node=[-Math.sin(alpha),Math.cos(alpha),0],quarter=cross(y,node);
 const x=node.map((v,i)=>v*Math.cos(w)+quarter[i]*Math.sin(w));
 return {x,y,z:cross(x,y),model:'IAU 2015 / Astronomy Engine'};
}
export function lockedOrientation(position,parent,north){
 const y=unit(north),toward=unit(sub(parent,position));
 const x=unit(toward.map((v,i)=>v-dot(toward,y)*y[i]));
 return {x,y,z:cross(x,y),model:'Approximate synchronous Jupiter-facing meridian; no libration'};
}
// Fraction of the apparent solar disk visible. Sphere silhouettes, no atmosphere.
export function diskVisibility(sunRadius,occluderRadius,separation){
 const r=sunRadius,R=occluderRadius,d=Math.max(0,separation);
 if(d>=r+R)return 1;
 if(d<=Math.abs(R-r))return R>=r?0:1-R*R/(r*r);
 const clamp=x=>Math.max(-1,Math.min(1,x));
 const area=r*r*Math.acos(clamp((d*d+r*r-R*R)/(2*d*r)))+R*R*Math.acos(clamp((d*d+R*R-r*r)/(2*d*R)))-.5*Math.sqrt(Math.max(0,(-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R)));
 return Math.max(0,Math.min(1,1-area/(Math.PI*r*r)));
}
export function solarVisibility(point,bodies,excludeId){
 const sun=bodies.find(b=>b.id==='Sun');if(!sun)return 1;
 const s=sub(sun.position,point),sd=Math.hypot(...s),sr=Math.asin(Math.min(1,sun.radius/sd));
 let visibility=1;
 for(const body of bodies){
  if(body.id==='Sun'||body.id===excludeId)continue;
  const v=sub(body.position,point),d=Math.hypot(...v);
  if(d<=body.radius||d>=sd||dot(s,v)<=0)continue;
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(s,v)/(sd*d))));
  visibility=Math.min(visibility,diskVisibility(sr,Math.asin(Math.min(1,body.radius/d)),angle));
 }
 return visibility;
}
