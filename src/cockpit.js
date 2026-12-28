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
 const labels=[];
 function mark(vector,color,label,velocity=false,contact=false){
  const d=unit(vector),depth=dot(d,f),z=Math.max(.0001,depth);
  let a=dot(d,r)*x*zoom/z,b=-dot(d,u)*y*zoom/z;
  if(depth<=0&&Math.hypot(a,b)<1)b=h;
  const factor=Math.max(1,Math.abs(a)/Math.max(1,x-28),Math.abs(b)/Math.max(1,y-66));
  const px=x+a/factor,py=y+b/factor;
  g.strokeStyle=g.fillStyle=color;g.beginPath();
  if(factor>1||depth<=0){
   g.save();g.translate(px,py);g.rotate(Math.atan2(b,a));g.moveTo(-6,-5);g.lineTo(3,0);g.lineTo(-6,5);g.restore();
  }else if(velocity)g.arc(px,py,7,0,Math.PI*2);
  else g.rect(px-10,py-10,20,20);
  g.stroke();
  const text=label+(depth<0?' · AFT':''),half=g.measureText(text).width/2+4;
  const tx=clamp(px,half,w-half);
  let ty=py+(velocity?20:-16);
  if(contact){
   const offset=[-16,24,-30,38,-44,52].find(n=>py+n>58&&py+n<h-36&&
    labels.every(l=>Math.abs(l.y-py-n)>12||Math.abs(l.x-tx)>half+l.half));
   if(offset===undefined)return;
   ty=py+offset;
   if(Math.abs(offset)>24){
    g.save();g.globalAlpha=.5;g.beginPath();g.moveTo(px,py+Math.sign(offset)*11);
    g.lineTo(tx,ty+(offset<0?3:-10));g.stroke();g.restore();
   }
  }
  labels.push({x:tx,y:ty,half});g.fillText(text,tx,ty);
 }
 if(s.school?.goal)mark(s.school.goal,'#65ff80','TARGET');
 if(len(own.velocity)>1)mark(own.velocity,cyan,'VEL',true);
 const origin=own.position.map((v,i)=>v+80*f[i]);
 const contacts=s.contacts||[s.contact];
 // Give the locked target first choice of label placement in dense groups.
 const lock=contacts.find(c=>c.id===selected);
 for(const c of lock?[lock,...contacts.filter(c=>c!==lock)]:contacts){
  if(c.destroyed||own.sensorBlackout>0)continue;
  const v=sub(c.position,origin),locked=selected===c.id;
  if(locked||dot(unit(v),f)>.5)mark(v,locked?'#9fffe8':'#ff986f',(locked?'SELECTED · ':'')+pilotRange(c,own),false,true);
 }
 for(const b of s.environment.celestialBodies){
  const offset=sub(b.position,origin),depth=dot(offset,f);
  if(depth>0&&Math.max(Math.abs(dot(offset,r)),Math.abs(dot(offset,u)))*zoom<depth*.86&&b.radius/depth*zoom>.003){
   mark(offset,'#9cb8ce',b.id);
  }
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
