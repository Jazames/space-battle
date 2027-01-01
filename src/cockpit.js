import {createMap,surface} from './orbit-map.js';
import {sensorOperatingQuality} from './sensor-suite.js';
import {firstThreat,missileTracks,latestShooter} from './attack-alerts.js';
import {cross,unit,sub,dot,len,add,scale} from './flight.js';

const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function pilotQuality(ship){
 const lens=ship.sensorSuite?.clusters[0]?.instruments.find(i=>i.band==='visible-wide');
 const blackout=ship.cameraBlackout??ship.sensorBlackout;
 return lens?sensorOperatingQuality(ship,lens,blackout):blackout>0?0:1;
}
export function pilotRange(contact,own){
 const metres=len(sub(contact.position,own.position));
 const approximate=!contact.firm||contact.rangeKnown===false;
 return (approximate?'~':'')+(metres<1000?Math.round(metres)+' m':(metres/1000).toFixed(metres<100000?1:0)+' km');
}

// Flight coordinates are relative to the current orbital body. A roll
// changes the projected bearings but never the orbital reference axes.
export function pilotDirections({position,velocity}){
 const marks=[];
 function pair(axis,shape,color,positive,negative){
  marks.push({vector:axis,shape,color,label:positive,reverse:false},
   {vector:scale(axis,-1),shape,color,label:negative,reverse:true});
 }
 const radial=unit(position);
 if(len(velocity)>1){
  const along=unit(velocity);
  pair(along,'velocity','#68dbff','VEL','RETRO');
  const normal=cross(radial,along);
  // A radial trajectory has no unique orbital plane.
  if(len(normal)>1e-6)pair(unit(normal),'normal','#edabff','NORMAL','ANTI-NORMAL');
 }
 if(len(position)>0)pair(radial,'radial','#ffd087','RAD OUT','RAD IN');
 return marks;
}

function orbitalSymbol(g,x,y,{shape,reverse}){
 const sign=reverse?-1:1;
 if(shape==='velocity'){
  g.arc(x,y,7,0,Math.PI*2);
  if(reverse){
   g.moveTo(x-4,y-4);g.lineTo(x+4,y+4);
   g.moveTo(x-4,y+4);g.lineTo(x+4,y-4);
  }
 }else if(shape==='normal'){
  g.moveTo(x,y-9*sign);g.lineTo(x+8,y+6*sign);g.lineTo(x-8,y+6*sign);g.closePath();
 }else{
  g.moveTo(x,y-10);g.lineTo(x+10,y);g.lineTo(x,y+10);g.lineTo(x-10,y);g.closePath();
  g.moveTo(x-4,y);g.lineTo(x+4,y);
  if(!reverse){g.moveTo(x,y-4);g.lineTo(x,y+4);}
 }
}

function instruments({ctx:g,w,h},s,zoom,selected,quality){
 const own=s.own,x=w/2,y=h/2,f=own.forward,u=own.up,r=unit(cross(f,u));
 const cyan='#68dbff',white='#e6f7ff';
 g.textAlign='center';
 if(!quality){
  g.fillStyle='#ffac76';g.fillText('FORWARD CAMERA OFFLINE',x,y);
  return;
 }
 if(quality<.99){g.fillStyle='rgba(2,8,14,'+(1-quality)+')';g.fillRect(0,0,w,h);}
 const vertical=unit(own.position),pitch=Math.asin(clamp(dot(vertical,f),-1,1));
 g.save();g.translate(x,y);g.rotate(Math.atan2(dot(vertical,r),dot(vertical,u)));
 g.strokeStyle='#a7d3e977';g.fillStyle='#a7d3e9';
 for(let angle=-90;angle<=90;angle+=10){
  const delta=pitch-angle*Math.PI/180;
  if(Math.abs(delta)>1)continue;
  const offset=Math.tan(delta)*y*zoom;
  if(Math.abs(offset)>y*.48)continue;
  for(const side of [-1,1])g.fillRect(34*side,offset,side*(angle===0?32:17),1);
  g.fillText(angle,80,offset+4);
 }
 g.restore();
 g.fillStyle=white;
 for(const direction of [-1,1]){
  g.fillRect(x+4*direction,y,11*direction,1);g.fillRect(x,y+4*direction,1,11*direction);
 }
 const marks=[],arrows=[];
 function mark(vector,color,label,orbital=null){
  const d=unit(vector),depth=dot(d,f),z=Math.max(.0001,depth);
  let a=dot(d,r)*x*zoom/z,b=-dot(d,u)*y*zoom/z;
  // At the exact antipode there is no preferred turn. Keep it steady as
  // tiny orbit changes carry the bearing through the tail of the ship.
  const aft=orbital&&depth<-.99996;
  if(aft||depth<=0&&Math.hypot(a,b)<1){a=0;b=h;}
  const factor=Math.max(1,Math.abs(a)/Math.max(1,x-(orbital?16:28)),Math.abs(b)/Math.max(1,y-66));
  let px=x+a/factor,py=y+b/factor;
  const edge=factor>1||depth<=0;
  g.strokeStyle=g.fillStyle=color;g.beginPath();
  const angle=Math.atan2(b,a);
  if(orbital&&edge){
   // Several directions can share an edge bearing during a radial burn.
   for(let i=0;i<arrows.length&&arrows.some(p=>Math.hypot(p.x-px,p.y-py)<15);i++){
    px-=16*Math.cos(angle);py-=16*Math.sin(angle);
   }
   arrows.push({x:px,y:py});
  }
  if(edge&&!aft){
   g.save();g.translate(px,py);g.rotate(angle);g.moveTo(-6,-5);g.lineTo(3,0);g.lineTo(-6,5);g.restore();
  }else if(orbital)orbitalSymbol(g,px,py,orbital);
  else g.rect(px-10,py-10,20,20);
  if(orbital){g.strokeStyle='#03101eda';g.lineWidth=3.5;g.stroke();g.strokeStyle=color;g.lineWidth=1.5;}
  g.stroke();
  g.lineWidth=1;
  const text=label+(depth<(orbital?-.001:0)?' · AFT':''),half=g.measureText(text).width/2+4;
  marks.push({px,py,half,text,color,orbital,edge});
 }
 const origin=own.position.map((v,i)=>v+80*f[i]);
 const contacts=s.contacts||[s.contact];
 function contact(c){
  if(!c||c.destroyed||own.sensorBlackout>0)return;
  const v=sub(c.position,origin),locked=selected===c.id;
  if(locked||dot(unit(v),f)>.5)mark(v,locked?'#9fffe8':'#ff986f',(locked?'SELECTED · ':'')+pilotRange(c,own));
 }
 // Reserve label space for the lesson and selected contact first.
 if(s.school?.goal)mark(s.school.goal,'#65ff80','TARGET');
 const lock=contacts.find(c=>c.id===selected);
 contact(lock);
 for(const m of pilotDirections(own))mark(m.vector,m.color,m.label,m);
 for(const c of contacts)if(c!==lock)contact(c);
 for(const b of s.environment.celestialBodies){
  const offset=sub(b.position,origin),depth=dot(offset,f);
  if(depth>0&&Math.max(Math.abs(dot(offset,r)),Math.abs(dot(offset,u)))*zoom<depth*.86&&b.radius/depth*zoom>.003){
   mark(offset,'#9cb8ce',b.id);
  }
 }
 // Project all symbols first so even a later arrow cannot cover a label.
 const labels=[];
 for(const {px,py,half,text,color,orbital,edge} of marks){
  const free=(tx,ty)=>ty>56&&ty<h-48&&tx>=half&&tx<=w-half&&
   marks.every(m=>Math.abs(m.py-(ty-4))>14||Math.abs(m.px-tx)>half+10)&&
   labels.every(l=>Math.abs(l.y-ty)>12||Math.abs(l.x-tx)>half+l.half);
  // Put text beside a top or bottom edge arrow. A side label is also a
  // fallback when a contact sits too close to another symbol.
  const side=[px+half+12,px-half-12].find(tx=>free(tx,py+4));
  const center=clamp(px,half,w-half);
  const offsets=orbital?[22,-16,36,-30,50,-44]:[-16,24,-30,38,-44,52];
  const offset=offsets.find(n=>free(center,py+n));
  const beside=side!==undefined&&(offset===undefined||edge&&orbital&&Math.abs(px-x)<x-24);
  if(!beside&&offset===undefined)continue;
  const tx=beside?side:center,ty=beside?py+4:py+offset;
  g.fillStyle=color;
  if(!beside&&Math.abs(offset)>24&&!orbital){
   g.save();g.strokeStyle=color;g.globalAlpha=.5;g.beginPath();g.moveTo(px,py+Math.sign(offset)*11);
   g.lineTo(tx,ty+(offset<0?3:-10));g.stroke();g.restore();
  }
  g.strokeStyle='#03101e';g.lineWidth=3;g.strokeText(text,tx,ty);g.lineWidth=1;
  labels.push({x:tx,y:ty,half});g.fillText(text,tx,ty);
 }
 const body=s.environment.celestialBodies.find(b=>b.id===s.environment.body);
 if(body){
  const altitude=len(sub(own.position,body.position))-body.radius;
  const closing=-dot(own.velocity,vertical);
  g.fillStyle=closing>0&&altitude/closing<60?'#ff946c':cyan;
  g.fillText((closing>0&&altitude/closing<60?'DESCENT WARNING · ':'')+body.id+'  '+(altitude/1000).toFixed(1)+' km',x,44);
 }
}

export function createCockpit(renderer,hud,settings){
 const bridge=$('bridge'),divider=$('divider'),pilot=$('pilotFeed'),combat=$('space');
 let current,zoom=1,nextPilot=0,nextVitals=0;
 function focus(id){
  const target=current?.contacts?.find(c=>c.id===id)||current&&missileTracks(current).find(c=>c.id===id);
  if(target){renderer.focus(target.position,target.kind==='missile');if(bridge.dataset.full==='F3')toggle('F2');}
 }
 function focusAlert(threat,button){
  if(!threat)return;
  if(bridge.dataset.full&&bridge.dataset.full!=='F2')toggle('F2');
  hud.select(threat.position?threat.id:null);
  renderer.focus(threat.position||add(current.own.position,scale(threat.bearing,1e6)),true);
  button.blur();
 }
 $('missileWarning').onclick=e=>focusAlert(current&&firstThreat(current),e.currentTarget);
 $('railgunWarning').onclick=e=>focusAlert(current&&latestShooter(current),e.currentTarget);
 const map=createMap($('mapFeed'),hud,focus,settings);
 combat.ondblclick=()=>{if(!settings.swapMouse)focus(hud.selected);};
 pilot.oncontextmenu=e=>e.preventDefault();
 pilot.onwheel=e=>{
  e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),1,8);
  $('magnification').textContent=zoom.toFixed(1)+'×';nextPilot=0;
 };
 function width(value){
  bridge.style.setProperty('--split-vw',clamp(value,20,40)+'vw');
 }
 try{width(Number(localStorage.getItem('bridge-width'))||200/7);}catch{width(200/7);}
 divider.onpointerdown=e=>{if(e.button===0)divider.setPointerCapture(e.pointerId);};
 divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId))width(e.clientX/innerWidth*100);};
 function save(){try{localStorage.setItem('bridge-width',parseFloat(bridge.style.getPropertyValue('--split-vw')));}catch{}}
 divider.onpointerup=save;
 divider.ondblclick=()=>{width(200/7);save();};
 function toggle(key){
  if(key==='F4'){$('aiAudit').hidden=!$('aiAudit').hidden;return;}
  bridge.dataset.full=bridge.dataset.full===key?'':key;nextPilot=0;
  for(const b of bridge.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===bridge.dataset.full);
 }
 for(const b of bridge.querySelectorAll('[data-view]'))b.onclick=()=>toggle(b.dataset.view);
 for(const id of ['locationButton','networkButton','restart','help'])$(id).addEventListener('click',()=>$('more').open=false);
 document.addEventListener('pointerdown',e=>{if(!$('more').contains(e.target))$('more').open=false;});
 $('crewButton').onclick=()=>$('crewDetails').showModal();
 $('health').onclick=()=>$('systemsButton').click();
 return {toggle,reset(){map.reset();nextPilot=0;current=null;},draw(s,now,shot){
  if(s.school&&!current){
   const [a,b]=s.contacts;
   renderer.focus(scale(add(a.position,b.position),.5),true);
  }
  const entering=s.heist?.phase==='ambush'&&current?.heist?.phase!=='ambush';
  current=s;
  if(entering){
   hud.select(s.heist.sweaty);
   focus(s.heist.sweaty);
  }
  if(['spin','burn','escape'].includes(s.heist?.phase)){renderer.drawViews(null,zoom);return;}
  if(hud.selected!=null&&!s.contacts?.some(c=>c.id===hud.selected&&!c.destroyed)&&!missileTracks(s).some(p=>p.id===hud.selected))hud.select(null);
  const redraw=pilot.clientWidth&&now>=nextPilot,quality=pilotQuality(s.own);
  const surfaceInfo=redraw?surface(pilot):null;
  renderer.drawViews(redraw&&quality?pilot:null,zoom);
  if(redraw){
   instruments(surfaceInfo,s,zoom,hud.selected,quality);
   nextPilot=now+(combat.clientWidth?50:0);
  }
  if(combat.clientWidth)hud.draw(s,shot);
  map.draw(s,now);
  if(now<nextVitals)return;
  nextVitals=now+100;
  const crew=s.own.crew;
  $('crewButton').textContent=crew.map(c=>c.name.replace('Ship’s ','')+' '+Math.round(c.strain)+'%').join('   ');
  $('crewButton').classList.toggle('alarm',crew.some(c=>c.strain>=70||c.health<=0||c.blackout>0));
 }};
}
