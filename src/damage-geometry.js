import {CARGO_RADIUS} from './ship-mass.js';
import {add,sub,scale,dot,cross,unit} from './flight.js';
import {WHITE_CAT_MODEL_SCALE as S,WHITE_CAT_CENTER_Y as C} from './ship-geometry.js';
// Authored bore is .26 model units across and represents 1 physical meter.
// Visual size is preserved; damage dimensions are calibrated from that bore.
export const DAMAGE_METER=.26*S;
const x=y=>(y-C)*S;
export const DAMAGE_VOLUMES={
 hull:[{id:'spine',min:x(-11),max:x(8),radius:2.05*S},{id:'cargo',min:x(8),max:x(16.18),radius:CARGO_RADIUS}],
 core:{id:'core',min:x(-9.65),max:x(5.8),radius:DAMAGE_METER},
 manifold:{id:'manifold',min:x(5.8),max:x(7.3),radius:2*DAMAGE_METER},
};
export function toLocal(ship,relative){const f=unit(ship.forward||[0,0,1]),u=unit(ship.up||[0,1,0]),r=unit(cross(f,u));return [dot(relative,f),dot(relative,u),dot(relative,r)].map((v,i)=>v+(ship.centerOfMass?.[i]||0));}
export function toWorld(ship,local){local=local.map((v,i)=>v-(ship.centerOfMass?.[i]||0));return add(ship.position,add(scale(ship.forward,local[0]),add(scale(ship.up,local[1]),scale(cross(ship.forward,ship.up),local[2]))));}
// Finite capped cylinder interval, including segments starting inside.
export function cylinderInterval(a,b,c){const d=sub(b,a);let lo=0,hi=1;if(Math.abs(d[0])<1e-12){if(a[0]<c.min||a[0]>c.max)return null;}else{const u=(c.min-a[0])/d[0],v=(c.max-a[0])/d[0];lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));}
 const A=d[1]**2+d[2]**2,B=2*(a[1]*d[1]+a[2]*d[2]),D=a[1]**2+a[2]**2-c.radius**2;
 if(A<1e-12){if(D>0)return null;}else{const disc=B*B-4*A*D;if(disc<0)return null;const root=Math.sqrt(disc);lo=Math.max(lo,(-B-root)/(2*A));hi=Math.min(hi,(-B+root)/(2*A));}return lo<=hi&&hi>=0&&lo<=1?[Math.max(0,lo),Math.min(1,hi)]:null;}
export function firstHullHit(a,b){return DAMAGE_VOLUMES.hull.map(c=>({c,interval:cylinderInterval(a,b,c)})).filter(h=>h.interval).sort((a,b)=>a.interval[0]-b.interval[0])[0]||null;}
export function hullNormal(point,c){if(Math.abs(point[0]-c.min)<.01)return [-1,0,0];if(Math.abs(point[0]-c.max)<.01)return [1,0,0];return unit([0,point[1],point[2]]);}
export function sphereInterval(a,b,center,radius){const d=sub(b,a),o=sub(a,center),A=dot(d,d),B=2*dot(o,d),C=dot(o,o)-radius*radius;if(A<1e-12)return C<=0?[0,1]:null;const D=B*B-4*A*C;if(D<0)return null;const lo=(-B-Math.sqrt(D))/(2*A),hi=(-B+Math.sqrt(D))/(2*A);return hi<0||lo>1?null:[Math.max(0,lo),Math.min(1,hi)];}
export function triggerManifold(ship){const f=ship.damage.fusion;if(f.state!=='online')return;f.state='pending';f.timer=2;ship.throttle=0;ship.engines=0;}
export function advanceFusion(ship,dt){const f=ship.damage.fusion;if(ship.destroyed)return 0;let remaining=dt,burn=0;while(remaining>1e-10){if(f.state==='online')return null;if(f.state==='offline')break;const used=Math.min(remaining,f.timer);if(f.state==='ejecting')burn+=used;f.timer-=used;remaining-=used;if(f.timer<=1e-9){if(f.state==='pending'){f.state='ejecting';f.timer=5;f.ejected=true;}else{f.state='offline';f.timer=0;f.serviceHours=6;}}}if(f.state!=='offline'||burn>0)ship.throttle=0;ship.engines=0;return 3*9.80665*burn/dt;}
