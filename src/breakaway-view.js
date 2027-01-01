import {sampleFlight,burnSeconds,cutSeconds} from './breakaway.js';
import {surface} from './orbit-map.js';

const smooth=t=>t*t*(3-2*t);
const km=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const two=n=>String(Math.floor(n)).padStart(2,'0');

// Build the sky once. No per-frame randomness or gameplay RNG use.
function sky(w,h){
 const layer=document.createElement('canvas');
 layer.width=w+160;layer.height=h;
 const ctx=layer.getContext('2d');
 const glow=ctx.createRadialGradient(w*.55,h*.45,0,w*.55,h*.45,w*.64);
 glow.addColorStop(0,'#0b2132');glow.addColorStop(.6,'#050f1d');glow.addColorStop(1,'#02060e');
 ctx.fillStyle=glow;ctx.fillRect(0,0,layer.width,h);
 for(let i=0;i<layer.width*h/750;i++){
  const x=layer.width*(.5+.5*Math.sin(i*241.7)),y=h*(.5+.5*Math.sin(i*73.1));
  const size=i%23===0?1.5:1;
  ctx.fillStyle=i%9===0?'#ffe4ca':'#badeff';
  ctx.globalAlpha=.12+.68*(i%17)/17;
  ctx.fillRect(x,y,size,size);
 }
 return layer;
}

function light(ctx,x,y,r,color){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}

function sedna(ctx,x,y,r){
 if(x<-r||y<-r||x>ctx.canvas.width+r||y>ctx.canvas.height+r)return;
 const g=ctx.createRadialGradient(x-r*.7,y-r*.8,0,x-r*.7,y-r*.8,r*1.75);
 g.addColorStop(0,'#ffdbac');g.addColorStop(.3,'#bb664b');g.addColorStop(.57,'#512b2e');g.addColorStop(.66,'#100f19');g.addColorStop(1,'#040912');
 ctx.fillStyle=g;ctx.strokeStyle='#b6745a80';ctx.lineWidth=1;
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
 ctx.fillStyle='#d7aa95';ctx.textAlign='center';ctx.fillText('SEDNA',x,y+r+19);
}

function torch(ctx,x,y,angle,own,cut){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 const size=own?1:.45,glow=own?'#5deeff':'#ff5c34';
 ctx.scale(size,size);
 if(!cut){
  light(ctx,0,0,46,glow+'38');
  light(ctx,0,0,16,glow+'df');
  const jet=ctx.createLinearGradient(-61,0,0,0);
  jet.addColorStop(0,glow+'00');jet.addColorStop(.75,glow);jet.addColorStop(1,'white');
  ctx.fillStyle=jet;ctx.beginPath();ctx.moveTo(-61,0);ctx.lineTo(0,-4);ctx.lineTo(0,4);ctx.fill();
  ctx.scale(.22,1);light(ctx,0,0,19,glow+'d0');ctx.scale(1/.22,1);
 }
 ctx.fillStyle=own?'#fff':'#ffe2ba';
 ctx.beginPath();ctx.arc(0,0,cut?2.5:4,0,Math.PI*2);ctx.fill();
 ctx.restore();
}

// The shot starts close to White Cat and pulls back into a side view of
// the whole pursuit. Trails are earlier positions on those same curves.
export function createBreakaway(root,flight,radius){
 const canvas=root.querySelector('canvas'),clock=root.querySelector('time');
 const status=root.querySelector('[data-lead]'),bar=root.querySelector('[data-progress]');
 let background,elapsed=0;
 function draw(dt,skip){
  if(skip)elapsed=Math.max(elapsed,burnSeconds);
  elapsed=Math.min(burnSeconds+cutSeconds,elapsed+dt);
  const progress=Math.min(1,elapsed/burnSeconds),seconds=flight.duration*progress;
  const cut=elapsed>=burnSeconds;
  const {ctx,w,h}=surface(canvas);
  if(!background||background.width!==w+160||background.height!==h)background=sky(w,h);
  ctx.drawImage(background,-150*progress,0);
  const points=sampleFlight(flight,seconds),[cat,...hunters]=points;
  const lead=cat[0]-Math.max(...hunters.map(p=>p[0]));
  const tilt=([x,y])=>[x,y-.12*x];
  const focus=tilt(cat),bounds=points.map(tilt);
  // Keep Sedna in frame for the opening, then let it slip aft.
  const follow=smooth(Math.min(1,progress*2));
  bounds.push(focus.map(v=>v*follow));
  const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const zoom=smooth(Math.min(1,elapsed/1.55));
  const magnification=1+3*(1-zoom);
  const scale=Math.min(.76*w/Math.max(2e6,right-left),.56*h/Math.max(2e6,bottom-top))*magnification;
  // Pan in screen space so White Cat stays in frame throughout the pullback.
  const cx=focus[0]+((left+right)/2-focus[0])*zoom/magnification;
  const cy=focus[1]+((top+bottom)/2-focus[1])*zoom/magnification;
  function project(point){
   const [x,y]=tilt(point);
   return [w*.5+(x-cx)*scale,h*.49+(y-cy)*scale];
  }
  sedna(ctx,...project([0,0]),radius*scale);
  const trails=Array.from({length:15},(_,i)=>sampleFlight(flight,Math.max(0,seconds-flight.duration*.155*i/14)));
  ctx.globalCompositeOperation='lighter';
  for(let i=points.length-1;i>=0;i--){
   const [x,y]=project(points[i]),[tx,ty]=project(trails.at(-1)[i]);
   const own=i===0,ink=own?'#59eaff':'#ff5635';
   const path=new Path2D();
   for(const step of trails)path.lineTo(...project(step[i]));
   const fade=ctx.createLinearGradient(x,y,tx,ty);
   fade.addColorStop(0,ink+(own?'ff':'b0'));fade.addColorStop(1,ink+'00');
   ctx.strokeStyle=fade;ctx.lineWidth=own?2:1;
   ctx.globalAlpha=own&&cut?1-(elapsed-burnSeconds)/cutSeconds:1;
   ctx.stroke(path);ctx.globalAlpha=1;
   torch(ctx,x,y,Math.atan2(y-ty,x-tx),own,own&&cut);
  }
  ctx.globalCompositeOperation='source-over';
  const [x,y]=project(cat);
  ctx.strokeStyle='#a0f4ff9c';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(x-5,y-10);ctx.lineTo(x-24,y-33);ctx.lineTo(x-102,y-33);ctx.stroke();
  ctx.textAlign='right';ctx.fillStyle='#e6ffff';ctx.font='bold 13px ui-monospace, monospace';
  ctx.fillText('WHITE CAT',x-28,y-41);
  clock.textContent='T+'+two(seconds/60)+':'+two(seconds%60)+'  ·  '+flight.duration/burnSeconds+'×';
  status.textContent=cut?'DRIVE OFFLINE':!hunters.length?'CLEAR':lead<0?'PASSING THE FLEET':km.format(lead/1000)+' km AHEAD';
  root.classList.toggle('drive-cut',cut);
  bar.style.transform='scaleX('+progress+')';
  return elapsed<burnSeconds+cutSeconds;
 }
 return {draw};
}
