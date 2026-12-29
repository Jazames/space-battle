// Render movement only from received, sensor-filtered positions. Discrete gameplay
// state always comes from the newest packet, including blackout and lost tracks.
const clone=value=>JSON.parse(JSON.stringify(value));
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const trackState=s=>JSON.stringify([s.own?.blackout>0,s.own?.sensorBlackout>0,s.own?.sensors<=0,s.contact?.id,s.contact?.destroyed,s.contact?.firm,s.contact?.estimated,s.contact?.rangeKnown]);
export class SnapshotBuffer{
 constructor({delayMs=75,maxExtrapolationMs=100}={}){this.delay=Math.max(0,Math.min(150,delayMs));this.maxExtrapolation=Math.max(0,Math.min(150,maxExtrapolationMs));this.reset();}
 reset(){this.frames=[];}
 push(snapshot,now=performance.now()){
  if(!snapshot||!Number.isFinite(snapshot.time)||!Number.isFinite(now))return false;
  const last=this.frames.at(-1);if(last&&snapshot.time<last.snapshot.time)return false;
  if(last&&now<last.now)return false;
  // A track lost and then reacquired must never interpolate through its earlier
  // firm history. New observations within the same track can blend normally.
  if(last&&trackState(last.snapshot)!==trackState(snapshot))this.frames=[];
  if(last&&this.frames.at(-1)===last&&snapshot.time===last.snapshot.time){last.snapshot=clone(snapshot);return true;}
  this.frames.push({snapshot:clone(snapshot),now});if(this.frames.length>8)this.frames.shift();return true;
 }
 sample(now=performance.now()){
  const last=this.frames.at(-1);if(!last)return null;
  const s=clone(last.snapshot),target=now-this.delay;
  let a=this.frames[0],b=null;
  for(const frame of this.frames){if(frame.now<=target)a=frame;else{b=frame;break;}}
  const alpha=b?Math.max(0,Math.min(1,(target-a.now)/Math.max(1,b.now-a.now))):1;
  const extrapolation=Math.max(0,Math.min(this.maxExtrapolation,target-last.now))/1000;
  const move=(current,older,newer)=>{
   if(!current||!vector(current.position))return;
   if(b&&older&&newer&&vector(older.position)&&vector(newer.position)){
    current.position=older.position.map((x,i)=>x+(newer.position[i]-x)*alpha);
    if(vector(older.velocity)&&vector(newer.velocity))current.velocity=older.velocity.map((x,i)=>x+(newer.velocity[i]-x)*alpha);
   }else if(!b&&vector(current.velocity)){
    current.position=current.position.map((x,i)=>x+current.velocity[i]*extrapolation);
   }
  };
  // Never blend across a blackout or sensor track quality transition.
  const blackout=s.own?.blackout>0||s.own?.sensorBlackout>0||s.own?.sensors<=0;
  if(!blackout){
   move(s.own,a.snapshot.own,b?.snapshot.own);
   const sameTrack=(x,y)=>x&&y&&x.id===y.id&&x.destroyed===y.destroyed&&x.firm===y.firm&&x.estimated===y.estimated&&x.rangeKnown===y.rangeKnown;
   if(!b||sameTrack(s.contact,a.snapshot.contact)&&sameTrack(s.contact,b.snapshot.contact))move(s.contact,a.snapshot.contact,b?.snapshot.contact);
   for(const contact of s.contacts||[]){
    if(contact.id===s.contact.id)continue;
    const old=a.snapshot.contacts?.find(t=>t.id===contact.id),next=b?.snapshot.contacts?.find(t=>t.id===contact.id);
    if(!b||sameTrack(contact,old)&&sameTrack(contact,next))move(contact,old,next);
   }
   for(const p of s.projectiles||[]){const old=a.snapshot.projectiles?.find(x=>x.id===p.id),next=b?.snapshot.projectiles?.find(x=>x.id===p.id);if(!b||old&&next)move(p,old,next);}
  }
  // Keep authoritative time for events/cooldowns; expose the movement timestamp
  // separately and derive targeting geometry from the rendered positions.
  s.renderTime=blackout?s.time:b?a.snapshot.time+(b.snapshot.time-a.snapshot.time)*alpha:s.time+extrapolation;
  if(vector(s.own?.position)&&vector(s.contact?.position))s.range=Math.hypot(...s.contact.position.map((x,i)=>x-s.own.position[i]));
  if(vector(s.own?.velocity)&&vector(s.contact?.velocity))s.relativeSpeed=Math.hypot(...s.contact.velocity.map((x,i)=>x-s.own.velocity[i]));
  s.contacts=(s.contacts||[s.contact]).map(t=>t.id===s.contact.id?s.contact:t);
  s.ships=[s.own,...s.contacts];return s;
 }
}
