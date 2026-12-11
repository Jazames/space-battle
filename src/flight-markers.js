const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
export function directionMarker(direction,own,renderer,box){const n=Math.hypot(...direction);if(n<.001)return null;const d=direction.map(v=>v/n),p=renderer.project(own.position.map((v,i)=>v+d[i]*1000000),own.position),cx=box.width/2,cy=box.height/2,mx=Math.min(75,box.width/4),my=Math.min(110,box.height/4);
 if(p.visible&&p.x>=mx&&p.x<=box.width-mx&&p.y>=my&&p.y<=box.height-my)return {x:p.x,y:p.y,offscreen:false,behind:false};
 const axes=renderer.cameraAxes(),behind=dot(d,axes.forward||[0,0,1])<=0;let dx,dy;
 if(behind){dx=dot(d,axes.right||[1,0,0]);dy=-dot(d,axes.up||[0,1,0]);}else{dx=p.x-cx;dy=p.y-cy;}
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<.0001){dx=0;dy=1;}
 const k=Math.min((cx-mx)/Math.max(.0001,Math.abs(dx)),(cy-my)/Math.max(.0001,Math.abs(dy)));
 return {x:cx+dx*k,y:cy+dy*k,offscreen:true,behind,angle:Math.atan2(dy,dx)};
}
export function drawFlightMarkers(ctx,s,renderer,box){const speed=Math.hypot(...s.own.velocity),items=[{direction:s.own.forward,label:'NOSE',color:'#edf4ff',nose:true}];if(speed>=1)items.push({direction:s.own.velocity,label:'VELOCITY · '+(speed/1000).toFixed(2)+' km/s',color:'#63dcff'});
 for(const item of items){const m=directionMarker(item.direction,s.own,renderer,box);if(!m)continue;ctx.save();ctx.strokeStyle=item.color;ctx.fillStyle=item.color;ctx.lineWidth=1.6;ctx.globalAlpha=.85;ctx.beginPath();
  if(item.nose){ctx.moveTo(m.x,m.y-7);ctx.lineTo(m.x-6,m.y+5);ctx.lineTo(m.x+6,m.y+5);ctx.lineTo(m.x,m.y-7);}else{ctx.arc(m.x,m.y,7,0,Math.PI*2);ctx.moveTo(m.x-13,m.y);ctx.lineTo(m.x-7,m.y);ctx.moveTo(m.x+7,m.y);ctx.lineTo(m.x+13,m.y);ctx.moveTo(m.x,m.y-13);ctx.lineTo(m.x,m.y-7);}ctx.stroke();
  if(m.offscreen){const a=m.angle;ctx.beginPath();ctx.moveTo(m.x+Math.cos(a)*17,m.y+Math.sin(a)*17);ctx.lineTo(m.x+Math.cos(a+.7)*10,m.y+Math.sin(a+.7)*10);ctx.moveTo(m.x+Math.cos(a)*17,m.y+Math.sin(a)*17);ctx.lineTo(m.x+Math.cos(a-.7)*10,m.y+Math.sin(a-.7)*10);ctx.stroke();}
  ctx.font='11px system-ui';ctx.textAlign=m.x>box.width*.65?'right':m.x<box.width*.35?'left':'center';ctx.fillText(item.label+(m.behind?' · BEHIND':''),m.x,m.y+(item.nose?-15:24));if(!item.nose)ctx.fillText((s.environment?.body||'Body')+' reference frame',m.x,m.y+38);ctx.restore();
 }
}
