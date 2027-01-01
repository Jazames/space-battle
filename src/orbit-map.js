import {add,sub,scale,len,dot,cross,unit} from './flight.js';
import {attachOrbitControls} from './camera-controls.js';

const tau=2*Math.PI;
const home={alpha:-Math.PI/2,beta:.85};
export function mapProjection({alpha,beta}){
 const front=[-Math.cos(alpha)*Math.sin(beta),-Math.cos(beta),-Math.sin(alpha)*Math.sin(beta)];
 const right=unit(cross(front,[0,1,0])),up=cross(right,front);
 return p=>[dot(p,right),-dot(p,up)];
}

// A fixed-size 3D cone projected by the same camera as the orbital paths.
// The base faces the viewer when the ship points into the screen.
export function headingCone(forward,project){
 const f=unit(forward),right=unit(cross(f,Math.abs(f[1])<.9?[0,1,0]:[1,0,0])),up=cross(f,right);
 const tip=project(scale(f,33)),base=scale(f,9),ring=[],faces=[];
 for(let i=0;i<24;i++){
  const a=tau*i/24;
  ring.push(project(add(base,add(scale(right,7*Math.cos(a)),scale(up,7*Math.sin(a))))));
 }
 const winding=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length];
  if(winding(a,b,tip)>=0)continue;
  // A light above the viewer keeps the curved surface visible even side-on.
  const mid=tau*(i+.5)/ring.length;
  const radial=add(scale(right,Math.cos(mid)),scale(up,Math.sin(mid)));
  const [nx,ny]=project(unit(add(radial,scale(f,7/24))));
  const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
  const light=35+58*Math.max(0,-.36*nx-.55*ny+.75*nz);
  faces.push({points:[a,b,tip],color:'hsl(193 88% '+light+'%)'});
 }
 return {tip,faces,base:winding(...ring.slice(0,3))>0?ring:null};
}
function drawHeading(g,forward,project,x,y){
 const {faces,base}=headingCone(forward,project);
 g.save();g.translate(x,y);g.lineJoin='round';
 function polygon(points,fill,stroke,width){
  g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);
  g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=width;g.stroke();
 }
 // Give the silhouette a dark edge over dense red contact tracks.
 for(const face of faces)polygon(face.points,'#051420','#051420',3);
 for(const face of faces)polygon(face.points,face.color,face.color,.8);
 if(base)polygon(base,'#124359','#a0efff',1);
 g.restore();
}

// Osculating two-body conic in the local primary's reference frame.
// Sample in true anomaly to close bound orbits exactly, even at atlas scales.
export function orbitPath({position:r,velocity:v},mu,reach){
 const h=cross(r,v),p=dot(h,h)/mu;
 if(!(p>1e-5))return [r,add(r,scale(unit(v),reach))];
 const x=unit(r),y=cross(unit(h),x);
 const e=sub(scale(cross(v,h),1/mu),x),a=dot(e,x),b=dot(e,y);
 const points=[r];
 for(let i=1;i<=512;i++){
  const angle=tau*i/512,c=Math.cos(angle),s=Math.sin(angle),den=1+a*c+b*s;
  if(den<1e-10){
   const last=points.at(-1);
   points.push(add(last,scale(unit(last),reach)));
   break;
  }
  points.push(scale(add(scale(x,c),scale(y,s)),p/den));
 }
 return points;
}
export function surface(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
 }
 const ctx=canvas.getContext('2d');
 ctx.setTransform(d,0,0,d,0,0);
 ctx.clearRect(0,0,w,h);
 ctx.font='11px ui-monospace, monospace';
 return {ctx,w,h};
}
// Anchor the expanding wave to the measured launch point in the
// shooter's inertial frame. Keep it legible even at solar-system zoom.
export function flashWave(alert,s,k){
 const age=s.time-alert.observedAt;
 if(age<0||age>=2)return null;
 const source=s.contacts?.find(c=>c.id===alert.owner&&c.firm);
 const position=source?add(alert.position,scale(source.velocity,s.time-alert.firedAt)):alert.position;
 return {position,radius:3+age*Math.max(18,8000*k),alpha:(1-age/2)*.6};
}
export function createMap(canvas,hud,focus,settings){
 const camera={...home},controls=attachOrbitControls(canvas,camera,settings);
 let radius=250000,hits=[],next=0,mode=null;
 const reset=()=>{controls.reset();Object.assign(camera,home);next=0;};
 document.getElementById('resetMap').onclick=reset;
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onauxclick=e=>{if(e.button===1)reset();else if(e.button===2&&settings.swapMouse)select(e);};
 canvas.onwheel=e=>{
  e.preventDefault();
  radius=Math.min(1e13,Math.max(500,radius*Math.exp(e.deltaY*.0016)));next=0;
 };
 function pick(e){
  const dist=p=>Math.hypot(e.offsetX-p.x,e.offsetY-p.y);
  return hits.filter(p=>dist(p)<15).sort((a,b)=>dist(a)-dist(b))[0];
 }
 function select(e){hud.select(pick(e)?.id);next=0;}
 canvas.onclick=e=>{if(!settings.swapMouse)select(e);};
 canvas.ondblclick=e=>{if(settings.swapMouse)return;const hit=pick(e);if(hit)focus(hit.id);};
 return {reset,draw(s,now){
  if(!canvas.clientWidth||(!controls.dragging&&now<next))return;
  const scaleMode=s.school?'school':s.scenario==='dogfight'?'dogfight':['intro','chase'].includes(s.heist?.phase)?'wide':'normal';
  if(mode!==scaleMode){
   mode=scaleMode;
   // Leave room for the 500 km opening contact and its range label.
   radius={school:52000,dogfight:750000,wide:6500000,normal:250000}[mode];
  }
  next=now+50;hits=[];
  const {ctx:g,w,h}=surface(canvas),cx=w/2,cy=h/2,k=Math.min(cx,cy)/radius;
  const {own,environment:env}=s,project=mapProjection(camera);
  const screen=v=>{const [x,y]=project(v);return [cx+x*k,cy+y*k];};
  const relative=p=>screen(sub(p,own.position));
  const circle=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,tau);};
  const km=d=>d>=1e9?(d/1e9).toFixed(2)+' Gm':(d/1000).toLocaleString('en',{maximumFractionDigits:2})+' km';
  document.getElementById('mapScale').textContent=km(radius);
  for(const body of env.celestialBodies){
   const [x,y]=relative(body.position),r=Math.max(3,body.radius*k);
   if(x+r<0||x-r>w||y+r<0||y-r>h)continue;
   const shade=g.createRadialGradient(x-r*.4,y-r*.4,0,x,y,r);
   shade.addColorStop(0,'#426581');shade.addColorStop(1,'#101f30');
   circle(x,y,r);g.fillStyle=shade;g.fill();g.strokeStyle='#577d97';g.stroke();
   g.fillStyle='#9dc9da';g.fillText(body.id,x+6,y+15);
  }
  const axis=unit(own.position),normal=unit(cross(axis,own.velocity)),along=cross(normal,axis);
  g.strokeStyle='#254051';
  for(let j=1;j<=4;j++){
   g.beginPath();
   for(let i=0;i<=96;i++){
    const t=tau*i/96;
    g.lineTo(...screen(scale(add(scale(axis,Math.cos(t)),scale(along,Math.sin(t))),radius*j/4)));
   }
   g.stroke();
  }
  function path(ship,color,self){
   const points=orbitPath(ship,own.orbitMu||env.mu,radius*4);
   let [x,y]=relative(points[0]),travel=0;
   g.fillStyle=color;
   for(const p of points.slice(1)){
    const [u,v]=relative(p),dx=u-x,dy=v-y,d=Math.hypot(dx,dy);
    if(!d)continue;
    // Clip before placing dots, including when the camera sees a tiny arc.
    let lo=0,hi=1;
    for(const [start,delta,size] of [[x,dx,w],[y,dy,h]]){
     if(!delta){if(start<0||start>size)hi=-1;continue;}
     const a=-start/delta,b=(size-start)/delta;
     lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    }
    for(let t=Math.ceil((travel+d*lo)/6)*6-travel,n=0;t<=d*hi&&n<=Math.hypot(w,h)/6+1;t+=6,n++){
     g.globalAlpha=self ? .95 : (ship.firm ? .95 : .45)*Math.max(0,1-(travel+t)/(Math.min(w,h)*.65));
     circle(x+dx*t/d,y+dy*t/d,1.25);g.fill();
    }
    travel+=d;x=u;y=v;
    if((self&&hi<1)||(!self&&travel>Math.min(w,h)))break;
   }
   g.globalAlpha=1;
  }
  for(const alert of s.railgunAlerts||[]){
   const wave=flashWave(alert,s,k);
   if(!wave)continue;
   const [x,y]=relative(wave.position),r=wave.radius;
   const glow=g.createRadialGradient(x,y,0,x,y,r);
   glow.addColorStop(0,'#94dfff15');glow.addColorStop(.86,'#95dbff50');glow.addColorStop(1,'#a6e7ffbf');
   g.save();g.globalAlpha=wave.alpha;g.fillStyle=glow;circle(x,y,r);g.fill();g.restore();
  }
  path(own,'white',true);
  for(const c of s.contacts||[s.contact]){
   if(c.destroyed)continue;
   const color=c.friendly?'#56dfff':c.firm?'#ff626f':'#ffbe66';
   path(c,color,false);
   const delta=sub(c.position,own.position),[x,y]=screen(delta);
   g.strokeStyle=color;g.fillStyle=color;
   g.setLineDash([2,4]);g.beginPath();g.moveTo(x,y);
   g.lineTo(...screen(sub(delta,scale(normal,dot(normal,delta)))));g.stroke();
   if(!c.firm){circle(x,y,Math.max(9,c.uncertainty*k));g.stroke();}
   g.setLineDash([]);circle(x,y,4);g.fill();
   if(s.school?.marked===c.id){g.strokeStyle='#ffdc54';circle(x,y,12);g.stroke();}
   if(hud.selected===c.id){g.strokeStyle='#9fffe8';g.strokeRect(x-9,y-9,18,18);}
   g.fillText((c.firm?'':'~ ')+km(len(delta)),x+12,y-6);
   hits.push({x,y,id:c.id});
  }
  drawHeading(g,own.forward,project,cx,cy);
  g.fillStyle='white';circle(cx,cy,4);g.fill();
  g.fillStyle='#85b3ca';g.fillText('↔ '+km(radius/4)+' / ring',12,h-12);
 }};
}
