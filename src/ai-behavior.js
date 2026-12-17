export const levels=['novice','easy','medium','hard'];
export const difficultyFor=value=>levels.includes(value)?value:'medium';

// One sensor refresh interval for every pilot. Count an observed launch once,
// even if it is later seen as a round and then hundreds of fragments.
export function observeVolley(state,view,time){
 const seen=state.seen??=new Map();
 for(const [id,expiry] of seen)if(time>expiry)seen.delete(id);
 const signals=new Map();
 for(const a of view.alerts||[])signals.set(a.id,a.arrivalAt);
 for(const p of view.projectiles){
  if(!['round','fragment','fragment-cloud','missile'].includes(p.kind))continue;
  const id=p.shotId??p.id;
  if(id!=null&&!signals.has(id))signals.set(id,null);
 }
 let count=0,newVolley=false,arrival;
 for(const [id,eta] of signals){
  if(seen.has(id))continue;
  seen.set(id,time+300);
  count++;
  if(eta>time)arrival=Math.min(arrival??Infinity,eta);
 }
 if(count){
  newVolley=time-(state.lastIncoming??-Infinity)>1.25;
  state.lastIncoming=time;
 }
 const previous=state.received??0;
 state.received=previous+count;
 return {newVolley,third:Math.floor(state.received/3)>Math.floor(previous/3),arrival};
}

// Count accepted shots, so an unavailable gun does not consume a burst.
export function firingPlan(state,level,own,time,event,random){
 const fired=own.shotsFired??0;
 if(level==='novice'){
  if(event.newVolley)state.stopAt=fired+1+Math.floor(random()*2);
  return fired<(state.stopAt??0);
 }
 if(level==='easy'){
  if(time>=(state.nextBurst??0)){
   state.nextBurst=time+10;
   state.stopAt=fired+3;
  }
  return fired<state.stopAt;
 }
 return true;
}

// A single allowance covers all mounts. Keep it across lost tracks and
// rearm only after a fresh observation confirms the opponent recovered.
export function lowerLevelShot(state,level,own,target,time,scheduled){
 const fresh=target.firm&&!target.destroyed&&target.rangeKnown!==false&&time-target.time<=1;
 const fired=own.shotsFired??0;
 if(fresh){
  if(target.disabled||target.blind)state.finishAt??=fired+1;
  else if(target.disabled===false&&target.blind===false)delete state.finishAt;
 }
 if(state.finishAt===undefined)return {permission:scheduled,size:'fine'};
 const canReply=level==='easy'||state.received>0;
 return {permission:fresh&&canReply&&fired<state.finishAt,size:'large'};
}

export function missilePlan(state,level,scenario,own,time,random){
 if(scenario!=='dogfight'||own.model!=='Lonestar')return false;
 const stock=own.ammo?.conventional??0;
 if(level==='hard'){
  if(time>=(state.nextSalvo??0)){
   state.nextSalvo=time+180;
   state.reserve=Math.max(0,stock-1-Math.floor(random()*4));
  }
  if(stock<=state.reserve)return false;
 }else if(level!=='medium')return false;
 return stock>0&&own.missileCooldown<=0;
}
