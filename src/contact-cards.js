const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const unit=(v,fallback)=>{const n=Math.hypot(...v);return n>1e-8?v.map(x=>x/n):[...fallback];};
const valid=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);

// Camera is at the observer, looking along the measured contact bearing. Ship up
// fixes screen roll; the map camera never participates in this projection.
export function contactOrientation(own,contact){
 if(!valid(contact.forward)||!valid(contact.up))return null;
 const sight=unit(valid(contact.bearing)?contact.bearing:sub(contact.position,own.position),own.forward||[0,0,1]);
 let right=cross(own.up||[0,1,0],sight);
 if(Math.hypot(...right)<1e-6)right=cross(own.forward||[0,0,1],sight);
 if(Math.hypot(...right)<1e-6)right=cross(Math.abs(sight[1])<.9?[0,1,0]:[1,0,0],sight);
 right=unit(right,[1,0,0]);const screenUp=unit(cross(sight,right),[0,1,0]);
 const forward=unit(contact.forward,[0,0,1]),side=unit(cross(contact.up,forward),[1,0,0]),up=unit(cross(forward,side),[0,1,0]);
 const project=v=>[dot(v,right),-dot(v,screenUp),dot(v,sight)];
 return {forward:project(forward),up:project(up),side:project(side)};
}

// Normalized White Cat silhouette: long spine, broad forward rings, aft drive.
const defaultRings=[[-1,.17],[-.83,.23],[-.65,.17],[.15,.17],[.38,.44],[.48,.44],[.57,.34],[.69,.34],[.78,.19],[1,.12]];
const segments=16;
const profiles=new Map([
 ['Fast-Burn-Liner',[[-1,.22],[-.8,.25],[-.7,.19],[-.2,.19],[-.15,.26],[.88,.26],[1,.2]]],
 ['Heian-Maru',[[-1,.24],[-.8,.24],[-.72,.16],[-.63,.27],[.7,.27],[.72,.18],[1,.17]]],
 ['Tuf-Voyaging',[[-1,.22],[-.84,.22],[-.74,.16],[.28,.16],[.36,.33],[.88,.33],[1,.21]]],
 ['Sweaty',[[-1,.16],[-.76,.16],[-.7,.27],[-.15,.27],[-.11,.17],[.36,.18],[.63,.2],[.73,.3],[.84,.33],[.94,.27],[1,.17]]],
 ['Lonestar',[[-1,.15],[-.8,.15],[-.79,.18],[-.45,.18],[-.42,.20],[-.4,.18],[-.02,.18],[0,.2],[.02,.18],[.38,.18],[.4,.2],[.42,.18],[.88,.18],[1,.09]]],
 ['Ice-Tow',[[-1,.42],[.34,.42],[.35,.06],[.65,.06],[.66,.56],[.73,.56],[.75,.18],[1,.18]]]
]);
function draw(canvas,pose,lost,model){
 const rings=profiles.get(model)||defaultRings;
 const width=canvas.clientWidth||180,height=canvas.clientHeight||92,dpr=Math.min(globalThis.devicePixelRatio||1,2);
 if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
 ctx.strokeStyle='#294450';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(width/2-6,height/2);ctx.lineTo(width/2+6,height/2);ctx.moveTo(width/2,height/2-6);ctx.lineTo(width/2,height/2+6);ctx.stroke();
 if(!pose)return;
 const scale=Math.min(width*.38,height*.4),point=(z,r,t)=>{const x=r*Math.cos(t),y=r*Math.sin(t);return [0,1,2].map(i=>pose.forward[i]*z+pose.side[i]*x+pose.up[i]*y);};
 const vertices=rings.map(([z,r])=>Array.from({length:segments},(_,i)=>point(z,r,i*2*Math.PI/segments)));
 const faces=[];for(let r=0;r<rings.length-1;r++)for(let i=0;i<segments;i++){const j=(i+1)%segments,points=[vertices[r][i],vertices[r][j],vertices[r+1][j],vertices[r+1][i]];faces.push({points,depth:points.reduce((n,p)=>n+p[2],0)/4});}
 faces.push({points:vertices[0],depth:vertices[0].reduce((n,p)=>n+p[2],0)/segments},{points:vertices.at(-1),depth:vertices.at(-1).reduce((n,p)=>n+p[2],0)/segments});
 ctx.globalAlpha=lost?.28:1;
 for(const {points,depth} of faces.sort((a,b)=>b.depth-a.depth)){
  ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](width/2+p[0]*scale,height/2+p[1]*scale));ctx.closePath();
  const light=Math.round(31+(1-depth)*13);ctx.fillStyle=`rgb(${light},${light+20},${light+29})`;ctx.fill();ctx.strokeStyle='#8dbcc9';ctx.lineWidth=.65;ctx.stroke();
 }
 // Forward rail and a small dorsal feature make axial roll legible.
 const rail=[point(.15,.47,Math.PI/2),point(.97,.47,Math.PI/2)];ctx.beginPath();rail.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](width/2+p[0]*scale,height/2+p[1]*scale));ctx.strokeStyle='#b4f3ec';ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;
}

export function createContactCards(container){
 container.classList.add('contact-cards');container.setAttribute('aria-label','Sensor contact orientations');
 const cards=new Map();
 function make(id){
  const element=document.createElement('article');element.className='contact-card';
  const title=document.createElement('div');title.className='contact-card-title';
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
  const status=document.createElement('div');status.className='contact-card-status';
  const stamp=document.createElement('div');stamp.className='contact-card-stamp';stamp.textContent='LAST SEEN';
  element.append(title,canvas,status,stamp);container.append(element);const card={element,title,canvas,status,pose:null};cards.set(id,card);return card;
 }
 return {
  update(snapshot){
   if(!snapshot?.own)return;
   const contacts=Array.isArray(snapshot.contacts)?snapshot.contacts:snapshot.contact?[snapshot.contact]:[],present=new Set();
   for(const contact of contacts){
    if(!contact||contact.id===snapshot.own.id)continue;
    const id=contact.id??'contact';present.add(id);const card=cards.get(id)||make(id);
    card.destroyed ||= contact.destroyed===true||(contact.firm===true&&contact.hull===0);const firm=contact.firm===true;
    if(firm)card.pose=contactOrientation(snapshot.own,contact)||card.pose;
    card.title.textContent=contact.name||String(id);card.status.textContent=card.destroyed?'DESTROYED':firm?'SENSOR TRACK':'searching for target';card.element.classList.toggle('is-destroyed',!!card.destroyed);
    card.element.classList.toggle('is-searching',!firm&&!card.destroyed);card.element.classList.toggle('has-last-seen',!!card.pose&&!firm&&!card.destroyed);
    card.element.setAttribute('aria-label',`${contact.name||id}: ${card.destroyed?'destroyed':firm?'sensor track':'searching for target'}${!firm&&card.pose?', last seen orientation':''}`);
    card.model=contact.model;draw(card.canvas,card.pose,!firm||card.destroyed,card.model);
   }
   // A sensor may omit a lost track altogether. Retain its last observation.
   for(const [id,card] of cards)if(!present.has(id)){if(card.destroyed)continue;card.status.textContent='searching for target';card.element.classList.add('is-searching');card.element.classList.toggle('has-last-seen',!!card.pose);draw(card.canvas,card.pose,true,card.model);}
   container.hidden=cards.size===0;
  },
  reset(){cards.clear();container.replaceChildren();container.hidden=true;}
 };
}
