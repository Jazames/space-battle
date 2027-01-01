const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
export function directionMarker(direction,own,renderer,box,position){
 const n=Math.hypot(...direction);
 if(n<.001)return null;
 const d=direction.map(v=>v/n);
 // Project a nearby target at its actual distance to account for camera offset.
 const p=renderer.project(position??own.position.map((v,i)=>v+d[i]*1000000),own.position);
 const cx=box.width/2,cy=box.height/2;
 const mx=Math.min(position?35:75,box.width/4),my=Math.min(position?32:110,box.height/4);
 if(p.visible&&p.x>=mx&&p.x<=box.width-mx&&p.y>=my&&p.y<=box.height-my)return {x:p.x,y:p.y,offscreen:false,behind:false};
 const axes=renderer.cameraAxes(),behind=dot(d,axes.forward||[0,0,1])<=0;let dx,dy;
 if(behind){dx=dot(d,axes.right||[1,0,0]);dy=-dot(d,axes.up||[0,1,0]);}else{dx=p.x-cx;dy=p.y-cy;}
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<.0001){dx=0;dy=1;}
 const k=Math.min((cx-mx)/Math.max(.0001,Math.abs(dx)),(cy-my)/Math.max(.0001,Math.abs(dy)));
 return {x:cx+dx*k,y:cy+dy*k,offscreen:true,behind,angle:Math.atan2(dy,dx)};
}
function drawTarget(ctx,own,renderer,box,target,panels){
 const direction=target.position.map((v,i)=>v-own.position[i]);
 const m=directionMarker(direction,own,renderer,box,target.position);
 if(!m)return;
 // On screen, point at the track square and leave the intercept pip clear.
 // Off screen, use the same camera-relative bearing as the flight markers.
 const angle=m.offscreen?m.angle:m.x<116?Math.PI:0;
 const dx=Math.cos(angle),dy=Math.sin(angle);
 const distance=m.offscreen?0:-17;
 const x=m.x+distance*dx,y=m.y+distance*dy;
 const label=m.behind?'TARGET · BEHIND':'TARGET';
 const color=target.kind==='missile'?'#ff7079':'#9fffe8';
 ctx.save();
 ctx.font='bold 11px system-ui';
 const width=(ctx.measureText(label)?.width||label.length*7)+12;
 // Keep the tag beside the arrow so it doesn't cover a parallel velocity vector.
 const left=Math.max(4,Math.min(box.width-width-4,dx<0?x+20:x-20-width));
 let top=Math.max(4,Math.min(box.height-24,y-10));
 for(const panel of panels){
  if(panel.y+panel.height<=0||panel.y>=box.height||panel.y+panel.height>box.height/2)continue;
  if(Math.max(x,left+width)<panel.x||Math.min(x,left)>panel.x+panel.width||top+20<panel.y)continue;
  top=Math.max(top,panel.y+panel.height+6);
 }
 ctx.fillStyle='#03141ef2';ctx.fillRect(left,top,width,20);
 ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(label,left+width/2,top+14);
 const tipY=top+10;
 ctx.translate(x,tipY);
 ctx.rotate(tipY>y+1?Math.atan2(m.y-tipY,m.x-x):angle);
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-15,-7);ctx.lineTo(-11,0);ctx.lineTo(-15,7);ctx.closePath();
 ctx.strokeStyle='#03141e';ctx.lineWidth=3;ctx.stroke();ctx.fill();
 ctx.restore();
}
export function drawFlightMarkers(ctx,s,renderer,box,target,panels=[]){const speed=Math.hypot(...s.own.velocity),items=[{direction:s.own.forward,label:'NOSE',color:'#edf4ff',nose:true}];if(speed>=1)items.push({direction:s.own.velocity,label:'VELOCITY · '+(speed/1000).toFixed(2)+' km/s',color:'#63dcff'});
 for(const item of items){const m=directionMarker(item.direction,s.own,renderer,box);if(!m)continue;ctx.save();ctx.strokeStyle=item.color;ctx.fillStyle=item.color;ctx.lineWidth=1.6;ctx.globalAlpha=.85;ctx.beginPath();
  if(item.nose){ctx.moveTo(m.x,m.y-7);ctx.lineTo(m.x-6,m.y+5);ctx.lineTo(m.x+6,m.y+5);ctx.lineTo(m.x,m.y-7);}else{ctx.arc(m.x,m.y,7,0,Math.PI*2);ctx.moveTo(m.x-13,m.y);ctx.lineTo(m.x-7,m.y);ctx.moveTo(m.x+7,m.y);ctx.lineTo(m.x+13,m.y);ctx.moveTo(m.x,m.y-13);ctx.lineTo(m.x,m.y-7);}ctx.stroke();
  if(m.offscreen){const a=m.angle;ctx.beginPath();ctx.moveTo(m.x+Math.cos(a)*17,m.y+Math.sin(a)*17);ctx.lineTo(m.x+Math.cos(a+.7)*10,m.y+Math.sin(a+.7)*10);ctx.moveTo(m.x+Math.cos(a)*17,m.y+Math.sin(a)*17);ctx.lineTo(m.x+Math.cos(a-.7)*10,m.y+Math.sin(a-.7)*10);ctx.stroke();}
  ctx.font='11px system-ui';ctx.textAlign=m.x>box.width*.65?'right':m.x<box.width*.35?'left':'center';ctx.fillText(item.label+(m.behind?' · BEHIND':''),m.x,m.y+(item.nose?-15:24));if(!item.nose)ctx.fillText((s.environment?.body||'Body')+' reference frame',m.x,m.y+38);ctx.restore();
 }
 if(target&&!target.destroyed&&!target.hidden)drawTarget(ctx,s.own,renderer,box,target,panels);
}
