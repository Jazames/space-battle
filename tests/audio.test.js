import test from 'node:test';
import assert from 'node:assert/strict';
import {diffAudioEvents,createGameAudio} from '../src/audio.js';
import {createGame,snapshot as view,step} from '../src/sim.js';
import {destroy} from '../src/combat.js';
const snapshot=(shots=0,blackout=0,ids=[])=>({own:{shotsFired:shots,crew:[{name:'Pilot',health:100,blackout}]},missileWarnings:ids.map(id=>({id}))});
test('first snapshot establishes a silent baseline; only actual onboard fire counts',()=>{
 const s=snapshot(5,2,['m1']);let result=diffAudioEvents(null,s);assert.deepEqual(result.events,[]);
 s.own.shotsFired=6;result=diffAudioEvents(result.state,s);assert.deepEqual(result.events,[{type:'railgun'}]);
 assert.deepEqual(diffAudioEvents(result.state,{...s,events:[{type:'hit'},{type:'fire',owner:'enemy'}],effects:[{type:'explosion'}]}).events,[]);
});
test('crew blackout warns only on a living conscious-to-blackout transition',()=>{
 let state=diffAudioEvents(null,snapshot()).state;let result=diffAudioEvents(state,snapshot(0,5));assert.equal(result.events[0].type,'blackout');
 assert.deepEqual(diffAudioEvents(result.state,snapshot(0,4)).events,[]);
 state=diffAudioEvents(result.state,snapshot()).state;const dead=snapshot(0,5);dead.own.crew[0].health=0;assert.deepEqual(diffAudioEvents(state,dead).events,[]);
});
test('new detected missiles warn once even after disappearing and reappearing',()=>{
 let result=diffAudioEvents(null,snapshot());result=diffAudioEvents(result.state,snapshot(0,0,['m1','m1']));assert.equal(result.events.length,1);
 result=diffAudioEvents(result.state,snapshot());result=diffAudioEvents(result.state,snapshot(0,0,['m1','m2']));assert.deepEqual(result.events,[{type:'missile',missileId:'m2'}]);
});
test('audio is safe without WebAudio and catches rejected resume',async()=>{
 const unavailable=createGameAudio({AudioContext:null});await unavailable.unlock();unavailable.setVolume(0);unavailable.update(snapshot());unavailable.update(snapshot(1,5,['m']));unavailable.reset();
 class Suspended{state='suspended';destination={};currentTime=0;createGain(){return {gain:{value:0,setValueAtTime(){}},connect(){}};}resume(){return Promise.reject(new Error('denied'));}}
 await createGameAudio({AudioContext:Suspended}).unlock();
});
test('mute consumes events and reset suppresses old snapshot playback',async()=>{
 let starts=0;const gains=[];
 const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
 class Running{state='running';currentTime=0;destination={};createGain(){const gain={...param,value:0};gains.push(gain);return {gain,connect(){},disconnect(){}};}createOscillator(){return {frequency:param,connect(){},disconnect(){},start(){starts++;},stop(){}};}}
 const audio=createGameAudio({AudioContext:Running});await audio.unlock();audio.update(snapshot());audio.setVolume(0);audio.update(snapshot(1,5,['m']));assert.equal(starts,0);
 audio.setVolume(1);audio.update(snapshot(1,5,['m']));assert.equal(starts,0);audio.update(snapshot(2,5,['m']));assert.equal(starts,2);
 audio.reset();audio.update(snapshot(99,5,['old']));assert.equal(starts,2);
 audio.setVolume(5);assert.ok(gains[0]);
});

test('a launch, sensor warning, railgun burst and impact sound different on each ship',()=>{
 const g=createGame('training',{models:{player:'Lonestar',enemy:'Heian-Maru'}});
 const states={};
 function listen(id){
  const result=diffAudioEvents(states[id],view(g,id));
  states[id]=result.state;
  return result.events.map(e=>e.type);
 }
 listen('player');listen('enemy');
 step(g,.1,{player:{launch:true},enemy:{fire:true,shot:{size:'fine',delay:3.68,dispersion:.12}}});
 assert.deepEqual(listen('player'),['launch','railWarning']);
 assert.deepEqual(listen('enemy'),['railgun','missile']);
 step(g,.1,{player:{launch:true}});
 assert.deepEqual(listen('player'),[],'launcher is cycling');
 for(let i=0;i<4;i++)step(g,1);
 assert.deepEqual(listen('player'),['impact'],'many fragments, even after the sparks expire');
 assert.deepEqual(listen('player'),[]);
 assert.deepEqual(listen('enemy'),[]);
 destroy(g,g.ships[1],'player');
 assert.deepEqual(listen('enemy'),['explosion']);
 assert.deepEqual(listen('enemy'),[]);
 step(g,.1);
 assert.ok(view(g).effects.some(e=>e.type==='nuclear'));
 assert.deepEqual(listen('player'),[],'a visible distant explosion is silent');
});

test('the cockpit follows received alerts and ignores hidden shots, old alerts and changes of pilot',()=>{
 const s=snapshot();s.own.id='guest2';
 let state=diffAudioEvents(null,s).state;
 const read=()=>{
  const result=diffAudioEvents(state,s);
  state=result.state;return result.events.map(e=>e.type);
 };
 s.contact={shotsFired:12,lastMissileLaunchAt:1,destroyed:true};
 s.railgunAlerts=[{owner:'guest2',observedAt:1}];
 assert.deepEqual(read(),[]);
 s.railgunAlerts.push({owner:'enemy',observedAt:2});
 assert.deepEqual(read(),['railWarning']);
 assert.deepEqual(read(),[]);
 s.railgunAlerts.pop();assert.deepEqual(read(),[]);
 s.own.id='guest3';s.own.lastMissileLaunchAt=3;s.own.shotsFired=8;
 assert.deepEqual(read(),[]);
});

async function mixer(){
 const sources=[],gains=[];
 const param=()=>({setValueAtTime(value){this.value=value;},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(value){this.value=value;}});
 const source=()=>({connect(){},disconnect(){},start(){sources.push(this);},stop(at){this.stopAt=at??0;}});
 class Running{
  state='running';currentTime=0;destination={};
  createGain(){const gain=param();gains.push(gain);return {gain,connect(){},disconnect(){}};}
  createOscillator(){return {...source(),frequency:param()};}
  createBufferSource(){return source();}
  decodeAudioData(file){return file;}
 }
 const ctx=new Running();
 const audio=createGameAudio({AudioContext:class{constructor(){return ctx;}},
  fetchSound:async url=>({ok:true,arrayBuffer:async()=>url.pathname.split('/').pop()})});
 await audio.unlock();
 return {audio,ctx,sources,gains};
}

test('the hum follows the main drive, fades at cutoff and stops on pause, mute and destruction',async()=>{
 const {audio,sources,gains}=await mixer(),s=snapshot();
 s.own.thrust=.4;s.own.engineThrust=0;s.contact={engineThrust:50};
 audio.update(s);assert.equal(sources.length,0);
 s.own.engineThrust=12;audio.update(s);
 const pitch=sources[0].frequency.value;
 s.own.engineThrust=40;audio.update(s);
 assert.ok(sources[0].frequency.value>pitch);
 assert.equal(sources.length,3);
 s.own.engineThrust=0;audio.update(s);assert.equal(gains[1].value,0);
 s.own.engineThrust=40;audio.update(s,true);
 assert.ok(sources.every(v=>v.stopAt===0));
 audio.update(s);audio.setVolume(0);assert.ok(sources.every(v=>v.stopAt===0));
 audio.setVolume(1);audio.update(s);
 s.own.destroyed=true;audio.update(s);
 assert.ok(sources.slice(0,-1).every(v=>v.stopAt===0));
 assert.equal(sources.at(-1).buffer,'explosion.wav');
});

test('volleys and impacts are grouped, with a repeating two-sweep siren until contact is lost',async()=>{
 const {audio,ctx,sources}=await mixer(),s=snapshot();
 audio.update(s);
 const salvo=at=>{
  ctx.currentTime=at;
  s.own.lastRailgunHitAt=at;
  s.railgunAlerts=[{owner:'enemy',observedAt:at}];
  audio.update(s);
 };
 salvo(1);salvo(1.04);
 assert.equal(sources.filter(v=>v.buffer==='impact.wav').length,1);
 assert.equal(sources.filter(v=>v.frequency).length,2);
 s.own.shotsFired++;s.own.lastMissileLaunchAt=1.1;
 s.missileWarnings=[{id:2},{id:3}];audio.update(s);
 assert.deepEqual(sources.filter(v=>v.buffer).map(v=>v.buffer),['impact.wav','railgun.wav','launch.wav']);
 const sweeps=()=>sources.filter(v=>v.type==='triangle').length;
 assert.equal(sweeps(),2);
 ctx.currentTime=4;audio.update(s);assert.equal(sweeps(),2);
 ctx.currentTime=5.1;audio.update(s);assert.equal(sweeps(),4);
 s.missileWarnings=[];ctx.currentTime=12;audio.update(s);assert.equal(sweeps(),4);
});
