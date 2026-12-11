// Only onboard actions and sensor-reported warnings may produce cockpit audio.
const clampVolume=value=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
const project=snapshot=>({shots:Number(snapshot?.own?.shotsFired)||0,crew:(snapshot?.own?.crew||[]).map((member,index)=>({id:member.id??member.name??index,out:member.blackout>0,alive:member.health>0})),missiles:(snapshot?.missileWarnings||[]).map(w=>w.id).filter(id=>id!==undefined&&id!==null)});

// State contains values, never mutable snapshot references. Null seeds a silent baseline.
export function diffAudioEvents(previous,snapshot){
 const current=project(snapshot),seen=new Set(previous?.seenMissiles||[]),events=[];
 if(previous){
  if(current.shots>previous.shots)events.push({type:'railgun'});
  for(const member of current.crew){const before=previous.crew.find(c=>c.id===member.id);if(before&&!before.out&&member.out&&member.alive)events.push({type:'blackout',crewId:member.id});}
  for(const id of current.missiles)if(!seen.has(id)){events.push({type:'missile',missileId:id});seen.add(id);}
 }else for(const id of current.missiles)seen.add(id);
 return {events,state:{...current,seenMissiles:[...seen]}};
}

export function createGameAudio({AudioContext:Context=globalThis.AudioContext||globalThis.webkitAudioContext}={}){
 let context=null,master=null,state=null,volume=.35;
 const voices=new Set();
 function unlock(){
  try{
   if(!context&&Context){context=new Context();master=context.createGain();master.gain.value=volume;master.connect(context.destination);}
   if(context?.state==='suspended')return Promise.resolve(context.resume()).catch(()=>{});
  }catch{context=null;master=null;}
  return Promise.resolve();
 }
 function tone(frequency,start,duration,level,type='sine',endFrequency=frequency){
  const oscillator=context.createOscillator(),gain=context.createGain();voices.add(oscillator);
  oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,start);oscillator.frequency.exponentialRampToValueAtTime(endFrequency,start+duration);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(level,start+.006);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  oscillator.connect(gain);gain.connect(master);oscillator.onended=()=>{voices.delete(oscillator);oscillator.disconnect();gain.disconnect();};oscillator.start(start);oscillator.stop(start+duration+.01);
 }
 function play(type){
  if(!context||context.state!=='running'||volume===0)return;
  const now=context.currentTime;
  if(type==='railgun'){tone(110,now,.19,.19,'sine',38);tone(1500,now,.045,.035,'sawtooth',180);}
  else if(type==='blackout'){tone(420,now,.23,.065,'sine',210);tone(210,now+.25,.3,.055,'sine',130);}
  else{tone(660,now,.11,.055);tone(880,now+.16,.14,.055);}
 }
 return {
  unlock,
  setVolume(value){volume=clampVolume(value);if(master)master.gain.setValueAtTime(volume,context.currentTime);},
  update(snapshot){const result=diffAudioEvents(state,snapshot);state=result.state;const played=new Set();for(const event of result.events)if(!played.has(event.type)){played.add(event.type);play(event.type);}},
  reset(){state=null;for(const voice of voices){try{voice.stop();}catch{}}voices.clear();}
 };
}
