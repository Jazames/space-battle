// Only the pilot's own hardware and received warnings feed the cockpit mixer.
// Never play world effects, even if sensors can see a distant explosion.
const clampVolume=value=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
const levels={railgun:.46,impact:.38,launch:.36,explosion:.75};
function project(s){
 const own=s.own;
 return {
  id:own.id,time:s.time,shots:own.shotsFired||0,destroyed:!!own.destroyed,
  hit:own.lastRailgunHitAt??-1,launch:own.lastMissileLaunchAt??-1,
  alert:s.railgunAlerts?.findLast(a=>a.owner!==own.id)?.observedAt??-1,
  crew:(own.crew||[]).map((m,i)=>({id:m.id??m.name??i,out:m.blackout>0,alive:m.health>0})),
  missiles:(s.missileWarnings||[]).map(w=>w.id).filter(id=>id!=null)
 };
}

// Copy values so interpolated or reused snapshots cannot change the baseline.
export function diffAudioEvents(previous,snapshot){
 const current=project(snapshot),events=[];
 if(previous&&(previous.id!==current.id||current.time<previous.time))previous=null;
 const seen=new Set(previous?.seenMissiles);
 if(previous&&!previous.destroyed){
  if(current.shots>previous.shots)events.push({type:'railgun'});
  if(current.launch>previous.launch)events.push({type:'launch'});
  if(current.hit>previous.hit)events.push({type:'impact'});
  if(current.destroyed)events.push({type:'explosion'});
  else{
   if(current.alert>previous.alert)events.push({type:'railWarning'});
   for(const member of current.crew){
    const before=previous.crew.find(c=>c.id===member.id);
    if(before&&!before.out&&member.out&&member.alive)events.push({type:'blackout',crewId:member.id});
   }
   for(const id of current.missiles)if(!seen.has(id)){
    events.push({type:'missile',missileId:id});seen.add(id);
   }
  }
 }else for(const id of current.missiles)seen.add(id);
 current.alert=Math.max(current.alert,previous?.alert??-1);
 return {events,state:{...current,seenMissiles:[...seen]}};
}

export function createGameAudio({AudioContext:Context=globalThis.AudioContext||globalThis.webkitAudioContext,fetchSound=globalThis.fetch}={}){
 let context=null,master=null,state=null,volume=.35,loading;
 const voices=new Set(),samples=new Map();
 let engine=null,nextSiren=0,nextClang=0,nextBeep=0;
 async function loadSample(name){
  try{
   const response=await fetchSound(new URL('../assets/audio/'+name+'.wav',import.meta.url));
   if(response.ok)samples.set(name,await context.decodeAudioData(await response.arrayBuffer()));
  }catch{ /* Missing assets must not interrupt flight or synthesized alerts. */ }
 }
 async function unlock(){
  try{
   if(!context&&Context){
    context=new Context();master=context.createGain();master.gain.value=volume;master.connect(context.destination);
    if(context.decodeAudioData)loading=Promise.all(Object.keys(levels).map(loadSample));
   }
   if(context?.state==='suspended')await context.resume();
   await loading;
  }catch{ /* A later user gesture may be able to resume playback. */ }
 }
 function playVoice(source,gain,start,end){
  voices.add(source);
  source.connect(gain);gain.connect(master);
  source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect();};
  source.start(start);
  if(end!=null)source.stop(end);
 }
 function tone(frequency,start,duration,level,endFrequency=frequency,type='sine'){
  const oscillator=context.createOscillator(),gain=context.createGain();
  oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,start);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency,start+duration);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(level,start+.006);
  gain.gain.setValueAtTime(level*.85,start+duration*.7);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  playVoice(oscillator,gain,start,start+duration+.01);
 }
 function play(type,now){
  const sample=samples.get(type);
  if(sample){
   const source=context.createBufferSource(),gain=context.createGain();
   source.buffer=sample;gain.gain.value=levels[type];
   playVoice(source,gain,now);
  }else if(type==='railgun'){
   // A shot can precede the first asset decode on a slow connection.
   tone(110,now,.19,.15,38);tone(1500,now,.045,.025,180,'sawtooth');
  }else if(type==='railWarning'){
   for(const delay of [0,.14])tone(1120,now+delay,.085,.055);
  }else if(type==='blackout'){
   tone(420,now,.23,.06,210);tone(210,now+.25,.3,.05,130);
  }else if(type==='missile'){
   for(const delay of [0,.39])tone(390,now+delay,.33,.095,1110,'triangle');
  }
 }
 function hum(thrust,now){
  // Detuned harmonics follow delivered main-drive acceleration, never RCS or throttle alone.
  if(!engine&&thrust<=0)return;
  const power=Math.min(1,thrust/118),pitch=52+22*power;
  if(!engine){
   const gain=context.createGain();gain.gain.value=0;gain.connect(master);
   const sources=[1,2.015,3].map(ratio=>{
    const osc=context.createOscillator();osc.frequency.value=pitch*ratio;osc.connect(gain);osc.start();
    return {osc,ratio};
   });
   engine={gain,sources};
  }
  if(engine.thrust===thrust)return;
  engine.thrust=thrust;
  for(const {osc,ratio} of engine.sources)osc.frequency.setTargetAtTime(pitch*ratio,now,.1);
  engine.gain.gain.setTargetAtTime(thrust>0?.013+.014*power:0,now,.045);
 }
 function silence(){
  if(engine){
   for(const {osc} of engine.sources){osc.stop();osc.disconnect();}
   engine.gain.disconnect();engine=null;
  }
  for(const voice of voices)voice.stop();
  voices.clear();
 }
 function update(snapshot,paused=false){
  const result=diffAudioEvents(state,snapshot);
  state=result.state;
  if(!context||context.state!=='running'||!volume||paused){silence();return;}
  const now=context.currentTime;
  const active=!state.destroyed&&(!snapshot.status||snapshot.status==='active');
  const types=new Set(result.events.map(e=>e.type));
  if(types.has('explosion'))silence();
  hum(active?(snapshot.own.engineThrust??snapshot.own.thrust??0):0,now);

  // One warning per burst and one clang per cluster of simultaneous fragments.
  if(types.has('impact')){
   if(now<nextClang)types.delete('impact');else nextClang=now+.12;
  }
  if(types.has('railWarning')){
   if(now<nextBeep||!active)types.delete('railWarning');else nextBeep=now+.45;
  }
  // One pair for the whole salvo. Repeat while a detected threat persists.
  const newMissile=types.delete('missile');
  if(!active||!state.missiles.length)nextSiren=0;
  else if(now>=nextSiren){
   if(newMissile||nextSiren)play('missile',now);
   nextSiren=now+4;
  }
  for(const type of types)play(type,now);
 }
 return {
  unlock,update,
  setVolume(value){volume=clampVolume(value);if(master)master.gain.setValueAtTime(volume,context.currentTime);if(!volume)silence();},
  reset(){state=null;nextClang=nextBeep=nextSiren=0;silence();}
 };
}
