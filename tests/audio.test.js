import test from 'node:test';
import assert from 'node:assert/strict';
import {diffAudioEvents,createGameAudio} from '../src/audio.js';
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
