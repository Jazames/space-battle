import {missileTracks} from './attack-alerts.js';
import {diskPoint} from './shot-seed.js';
import {directionMarker,drawFlightMarkers} from './flight-markers.js';
import {footprintDiameter} from './ballistics.js';
import {muzzlePosition} from './ship-geometry.js';
import {predictedIntercept,add,sub,scale,len} from './flight.js';
export function clusterRailgunFlashes(flashes,time,radius=72){
 const groups=[];
 for(const flash of flashes){
  if(!Number.isFinite(flash.point?.x)||!Number.isFinite(flash.point?.y))continue;
  let group=groups.find(g=>Math.hypot(g.x-flash.point.x,g.y-flash.point.y)<=radius);
  if(!group){group={x:flash.point.x,y:flash.point.y,flashes:[],nearest:null};groups.push(group);}
  group.flashes.push(flash);
  const arrival=flash.alert.arrivalAt;
  if(Number.isFinite(arrival)&&arrival>=time&&(!group.nearest||arrival<group.nearest.alert.arrivalAt))group.nearest=flash;
 }
 for(const group of groups)group.nearest??=group.flashes.at(-1);
 return groups.sort((a,b)=>(a.nearest.alert.arrivalAt>=time?a.nearest.alert.arrivalAt:Infinity)-(b.nearest.alert.arrivalAt>=time?b.nearest.alert.arrivalAt:Infinity));
}
const overlaps=(a,b)=>a.x<b.x+b.width+6&&a.x+a.width+6>b.x&&a.y<b.y+b.height+6&&a.y+a.height+6>b.y;
export function createInterceptCache(solve=predictedIntercept){
 let snapshot=null,entries=new Map();
 return {
  reset(){snapshot=null;entries.clear();},
  solve(s,contact){
   if(snapshot!==s){snapshot=s;entries.clear();}
   // Compare solver inputs as well as identity: debug tools and callers may edit
   // a snapshot in place. Pointer/lock changes do not invalidate physics.
   const o=s.own,signature=JSON.stringify([o.centerOfMass,o.position,o.velocity,o.forward,o.up,o.model,o.activeGun,o.gunAzimuth,o.gunDirection,o.gravity,o.acceleration,o.properAcceleration,o.orbitMu,o.gravityContext,contact.position,contact.velocity,contact.acceleration]);
   const previous=entries.get(contact);
   if(previous?.signature===signature)return previous.result;
   const result=solve(o,contact);entries.set(contact,{signature,result});return result;
  }
 };
}
export function placeHUDLabel(anchor,width,height,bounds,obstacles=[]){
 const candidates=[];
 for(const dy of [-54,28,-86,60,-118,92])for(const dx of [24,-width-24])candidates.push({x:anchor.x+dx,y:anchor.y+dy,width,height});
 for(let y=84;y<bounds.height-height-10;y+=height+12)for(const x of [bounds.width/2-width/2,12,bounds.width-width-12])candidates.push({x,y,width,height});
 return candidates.find(r=>r.x>=8&&r.y>=8&&r.x+r.width<=bounds.width-8&&r.y+r.height<=bounds.height-8&&!obstacles.some(o=>overlaps(r,o)))||null;
}
// Use the missile's launch target even when the pilot changes gun locks.
// These cues are display-only and never enter the railgun pick list.
function drawOutbound(ctx,s,renderer,box){
 if(s.own.sensorBlackout>0)return;
 const contacts=s.contacts||[s.contact],labels=[];
 function locate(position){
  const p=renderer.project(position,s.own.position);
  if(p.visible&&p.x>=10&&p.y>=10&&p.x<=box.width-10&&p.y<=box.height-10)return p;
  return directionMarker(sub(position,s.own.position),s.own,renderer,box);
 }
 for(const m of s.projectiles||[]){
  if(m.kind!=='missile'||m.owner!==s.own.id)continue;
  const at=locate(m.position);
  if(!at)continue;
  const target=contacts.find(c=>c.id===m.targetId&&!c.destroyed);
  const end=target&&locate(target.position);
  ctx.save();ctx.strokeStyle=ctx.fillStyle='#55acff';
  if(end){
   const dx=end.x-at.x,dy=end.y-at.y,length=Math.hypot(dx,dy);
   const count=Math.min(64,Math.ceil(length/10));
   for(let i=1;i<count;i++){
    const t=i/count;
    if(t*length<9||(1-t)*length<8)continue;
    ctx.globalAlpha=.95-.45*t;
    ctx.beginPath();ctx.arc(at.x+t*dx,at.y+t*dy,1.8,0,2*Math.PI);ctx.fill();
   }
   ctx.globalAlpha=1;
  }
  ctx.lineWidth=2;
  ctx.save();ctx.translate(at.x,at.y);
  if(at.offscreen){
   ctx.rotate(at.angle);ctx.beginPath();ctx.moveTo(-5,-6);ctx.lineTo(4,0);ctx.lineTo(-5,6);ctx.stroke();
  }else{
   ctx.rotate(Math.PI/4);ctx.strokeRect(-5,-5,10,10);ctx.fillRect(-1.5,-1.5,3,3);
  }
  ctx.restore();
  const x=Math.max(6,Math.min(box.width-84,at.x+(end&&end.x>at.x?-92:14)));
  const y=[26,-18,46,-38,66,-58].map(d=>at.y+d).find(y=>y>18&&y<box.height-8&&
   labels.every(l=>Math.abs(l.x-x)>80||Math.abs(l.y-y)>18));
  if(y!==undefined){
   labels.push({x,y});
   ctx.beginPath();ctx.moveTo(at.x,at.y+Math.sign(y-at.y)*7);ctx.lineTo(x+(x<at.x?76:0),y-4);ctx.lineWidth=1;ctx.stroke();
   ctx.fillStyle='#06162bed';ctx.fillRect(x,y-13,76,18);
   ctx.fillStyle='#72bdff';ctx.textAlign='left';ctx.font='bold 12px system-ui';ctx.fillText('our missile',x+5,y);
  }
  ctx.restore();
 }
}
export function createGunneryHUD(canvas,renderer){
 const intercepts=createInterceptCache();
 const samples={fine:36,medium:18,large:7};
 const ctx=canvas.getContext('2d');let pointer={x:0,y:0},previousWidth=0,previousHeight=0,active=null,lockedId=null,leaders=[];
 function setPointer(x,y){pointer={x,y};}
 let previous,targets;
 function tracks(s){
  if(s!==previous){previous=s;targets=[...(s.contacts||[s.contact]),...missileTracks(s)];}
  return targets;
 }
 function targetFor(s){const contacts=tracks(s).filter(c=>!c.destroyed);let best=null,bestDistance=Infinity;for(const c of contacts){const p=renderer.project(c.position,s.own.position);if(p.visible){const d=Math.hypot(p.x-pointer.x,p.y-pointer.y);if(d<bestDistance){best=c;bestDistance=d;}}}return best||contacts[0];}
 function reset(){lockedId=null;leaders=[];intercepts.reset();}
 function click(x,y){const hit=leaders.filter(p=>Math.hypot(x-p.x,y-p.y)<=18).sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];lockedId=hit?.id??null;return lockedId;}
 function aim(s){active=tracks(s).find(c=>c.id===lockedId&&!c.destroyed)||targetFor(s);const lead=active?intercepts.solve(s,active):null,range=lead?.reachable?lead.distance:active?len(sub(active.position,s.own.position)):10000;const locked=active?.id===lockedId&&lead?.reachable;return {direction:locked?lead.direction:renderer.aimDirection(pointer.x,pointer.y,range),target:active,range,locked};}
 function draw(s,shot){
  const box=canvas.getBoundingClientRect(),ratio=devicePixelRatio||1;if(canvas.width!==Math.round(box.width*ratio)||canvas.height!==Math.round(box.height*ratio)){canvas.width=Math.round(box.width*ratio);canvas.height=Math.round(box.height*ratio);}ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,box.width,box.height);
  if(previousWidth!==box.width||previousHeight!==box.height){
   pointer={x:box.width*(previousWidth?pointer.x/previousWidth:.5),y:box.height*(previousHeight?pointer.y/previousHeight:.5)};
   previousWidth=box.width;previousHeight=box.height;
  }
  const solution=aim(s),own=s.own,axes=renderer.cameraAxes();
  ctx.font='12px system-ui';leaders=[];
  const intercepting=s.school&&s.missileWarnings?.length;
  for(const contact of tracks(s)){
   const missile=contact.kind==='missile';
   if(contact.destroyed){const p=renderer.project(contact.position,own.position);if(p.visible){ctx.fillStyle='#ffb688';ctx.fillText('DESTROYED',p.x+14,p.y-10);}continue;}
   const secondary=s.school&&contact.id!==(s.school.marked||lockedId||'enemy');
   if(!missile&&(secondary||intercepting||s.heist&&contact.id!==active?.id)){
    const point=renderer.project(contact.position,own.position);
    if(intercepting&&s.projectiles.some(p=>{
     if(p.kind!=='missile'||p.owner===own.id)return false;
     const m=renderer.project(p.position,own.position);
     return m.visible&&Math.hypot(m.x-point.x,m.y-point.y)<40;
    }))continue;
    if(point.visible){
     leaders.push({id:contact.id,x:point.x,y:point.y});
     ctx.strokeStyle=contact.firm?'#ff9779':'#ad9973';
     ctx.strokeRect(point.x-5,point.y-5,10,10);
     if(secondary&&!intercepting){
      ctx.fillStyle=ctx.strokeStyle;
      ctx.fillText(contact.name,point.x+9,point.y-7);
     }
    }
    continue;
   }
   const projected=renderer.project(contact.position,own.position),lead=intercepts.solve(s,contact),a=sub(contact.acceleration||[0,0,0],own.gravity||[0,0,0]);
   if(projected.visible&&s.school?.marked===contact.id){
    ctx.save();ctx.strokeStyle=ctx.fillStyle='#ffdc54';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(projected.x,projected.y,22,0,Math.PI*2);ctx.stroke();
    ctx.fillText('PRACTICE TARGET',projected.x-50,projected.y-30);ctx.restore();
   }
   if(projected.visible&&!contact.firm){const edge=renderer.project(add(contact.position,scale(axes.right,contact.uncertainty)),own.position);const radius=Math.max(8,Math.min(600,Math.hypot(edge.x-projected.x,edge.y-projected.y)));ctx.save();ctx.setLineDash([4,5]);ctx.strokeStyle='#e4ce7b77';ctx.beginPath();ctx.arc(projected.x,projected.y,radius,0,Math.PI*2);ctx.stroke();ctx.restore();}
   if(projected.visible){leaders.push({id:contact.id,x:projected.x,y:projected.y});ctx.strokeStyle=missile?'#ff414e':lockedId===contact.id?'#9fffe8':contact.firm?'#f7bd87':'#e4ce7b';ctx.strokeRect(projected.x-8,projected.y-8,16,16);ctx.fillStyle=ctx.strokeStyle;ctx.fillText(`${missile?'MISSILE':contact.firm?(contact.rangeKnown===false?'TRACK · EST. RANGE':'TRACK'):'ESTIMATE'} ${(len(sub(contact.position,own.position))/1000).toFixed(1)} km`,projected.x+14,projected.y-10);}
   if(!lead.reachable){if(projected.visible)ctx.fillText('NO INTERCEPT AT CURRENT ACCELERATION',projected.x+14,projected.y+18);continue;}
   // Spread the dots over the entire solved flight time, with more samples for
   // long forecasts. The endpoint is exactly the same point used by aim lock.
   const count=Math.min(48,Math.max(6,Math.ceil(6+6*Math.log2(1+lead.time/10))));
   for(let i=1;i<=count;i++){
    const fraction=i/count,t=lead.time*fraction,p=i===count?lead.position:add(contact.position,add(scale(sub(contact.velocity,own.velocity),t),scale(a,.5*t*t))),point=renderer.project(p,own.position);
    if(!point.visible)continue;
    ctx.globalAlpha=.1+.5*fraction;ctx.fillStyle=missile?'#ff6069':contact.firm?'#ffd0a1':'#e7d276';ctx.beginPath();ctx.arc(point.x,point.y,i===count?7:2+fraction,0,Math.PI*2);ctx.fill();
    if(i===count){leaders.push({id:contact.id,x:point.x,y:point.y});ctx.globalAlpha=.9;
     const duration=lead.time<120?lead.time.toFixed(1)+'s':(lead.time/60).toFixed(1)+' min';
     ctx.fillText((lockedId===contact.id?'LOCKED · ':'')+'+'+duration+' intercept · '+(lead.rangeAtIntercept/1000).toFixed(1)+' km range',point.x+12,point.y+16);
     ctx.fillText((lead.distance/1000).toFixed(1)+' km shot travel',point.x+12,point.y+32);
     ctx.strokeStyle=missile?'#ff414e':lockedId===contact.id?'#85ffee':'#ffd0a1';ctx.strokeRect(point.x-12,point.y-12,24,24);
    }
   }ctx.globalAlpha=1;
  }
  drawOutbound(ctx,s,renderer,box);
  const flashes=[];
  for(const alert of (s.railgunAlerts||[]).slice(-96)){
   const point=renderer.project(alert.position,own.position);
   if(!point.visible||point.x<0||point.y<0||point.x>box.width||point.y>box.height)continue;
   flashes.push({alert,point});
   const age=Math.max(0,s.time-alert.observedAt);
   ctx.save();ctx.strokeStyle='#4baaff';ctx.fillStyle='#8bcaff';ctx.lineWidth=2;
   if(age<1.5){ctx.globalAlpha=1-age/1.5;ctx.beginPath();ctx.arc(point.x,point.y,12+age*45,0,Math.PI*2);ctx.stroke();}
   ctx.restore();
  }
  const panels=[];
  // Read actual responsive panel bounds rather than duplicating CSS breakpoints.
  if(typeof document!=='undefined')for(const element of document.querySelectorAll('header,#contactCards,.ship-status,.target-status,.weapon-dock,.drive-status,.crew-panel,#missileWarning,#dogfightCountdown')){
   if(element.hidden)continue;const r=element.getBoundingClientRect();if(r.width&&r.height)panels.push({x:r.left-box.left,y:r.top-box.top,width:r.width,height:r.height});
  }
  const obstacles=leaders.map(p=>({x:p.x-24,y:p.y-24,width:340,height:86})).concat(panels);
  for(const group of clusterRailgunFlashes(flashes,s.time).slice(0,4)){
   const alert=group.nearest.alert,eta=alert.arrivalAt-s.time,count=group.flashes.length;
   const title='RAILGUN FLASH'+(count>1?' ×'+count:'');
   const detail=Number.isFinite(eta)&&eta>0?'~'+eta.toFixed(1)+'s '+(alert.closestApproach===undefined?'possible arrival':'closest pass · '+Math.round(alert.closestApproach)+'m'):'arrival window';
   const measured=Math.max(ctx.measureText(title)?.width||title.length*7,ctx.measureText(detail)?.width||detail.length*7),width=Math.min(box.width-16,measured+18);
   const label=placeHUDLabel(group,width,40,box,obstacles);if(!label)continue;obstacles.push(label);
   ctx.save();ctx.globalAlpha=.95;ctx.fillStyle='#071725eb';ctx.fillRect(label.x,label.y,label.width,label.height);ctx.strokeStyle='#4baaff';ctx.lineWidth=1;ctx.strokeRect(label.x,label.y,label.width,label.height);
   ctx.beginPath();ctx.moveTo(group.x,group.y);ctx.lineTo(Math.max(label.x,Math.min(label.x+label.width,group.x)),Math.max(label.y,Math.min(label.y+label.height,group.y)));ctx.stroke();
   ctx.fillStyle='#8bcaff';ctx.fillText(title,label.x+8,label.y+15);ctx.fillStyle='#d1e8ff';ctx.fillText(detail,label.x+8,label.y+31);ctx.restore();
  }
  const centerWorld=add(muzzlePosition(own),scale(own.gunDirection,solution.range)),center=renderer.project(centerWorld,own.position);
  const footprint=footprintDiameter(solution.range,shot)/2;
  const edge=renderer.project(add(centerWorld,scale(axes.right,footprint)),own.position);
  if(center.visible){const radius=Math.max(3,Math.min(1500,Math.hypot(edge.x-center.x,edge.y-center.y)));ctx.strokeStyle=own.cooldown>0?'#e6b87b':'#8ae3d4';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(center.x,center.y,radius,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(center.x-6,center.y);ctx.lineTo(center.x+6,center.y);ctx.moveTo(center.x,center.y-6);ctx.lineTo(center.x,center.y+6);ctx.stroke();
   const count=samples[shot.size];ctx.fillStyle='#b5f5e6';for(let i=0;i<count;i++){const [x,y]=diskPoint(count,i,42);ctx.globalAlpha=.2+.25*Math.sin(i+s.time)**2;ctx.beginPath();ctx.arc(center.x+x*radius,center.y+y*radius,shot.size==='large'?2:1,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=.85;ctx.fillText(`${(footprint*2).toFixed(0)} m dispersion`,center.x+radius+10,center.y);ctx.globalAlpha=1;
  }
  ctx.strokeStyle='#ecf7ff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(pointer.x,pointer.y,4,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#ffffff33';if(center.visible){ctx.beginPath();ctx.moveTo(pointer.x,pointer.y);ctx.lineTo(center.x,center.y);ctx.stroke();}
  // The cursor's fallback contact isn't a selection. A selected track still
  // gets its bearing when there is no reachable firing solution.
  drawFlightMarkers(ctx,s,renderer,box,active?.id===lockedId?active:null,panels);
  return solution;
 }
 return {select(id){lockedId=id??null;},get selected(){return lockedId;},setPointer,aim,draw,click,reset};
}
