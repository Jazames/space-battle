import {adjustThrottle} from '../src/settings.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {loadSettings,bindKey,canonicalKey,formatControls,DEFAULT_BINDINGS} from '../src/settings.js';
import {createGame,step} from '../src/sim.js';import {sub,len,dot} from '../src/flight.js';import {destroy} from '../src/combat.js';
test('settings restore safely, swap duplicate bindings and format instructions',()=>{
 const s=loadSettings({getItem:()=>'{bad'});assert.deepEqual(s.bindings,DEFAULT_BINDINGS);bindKey(s,'fire','KeyW');assert.equal(s.bindings.pitchUp,'Space');assert.equal(canonicalKey(s,'KeyW'),'Space');assert.equal(canonicalKey(s,'Space'),'KeyW');assert.equal(formatControls('Press SPACE and W',s),'Press W and Space');
 s.volume=.2;assert.deepEqual(loadSettings({getItem:()=>JSON.stringify(s)}),s);assert.equal(loadSettings({getItem:()=>'{"volume":2}'}).volume,1);
});
test('dogfight starts twenty seconds of railgun range apart with converging acceleration',()=>{
 const g=createGame('dogfight'),[a,b]=g.ships;assert.ok(Math.abs(len(sub(a.position,b.position))-160000)<1e-6);
 assert.ok(dot(a.properAcceleration,sub(b.position,a.position))>0);assert.ok(dot(b.properAcceleration,sub(a.position,b.position))>0);assert.equal(a.throttle,.15);step(g,.5,{player:{throttle:.15}});assert.ok(len(sub(a.position,b.position))<160000);
});
test('nuclear destruction lingers for eight seconds',()=>{const g=createGame();destroy(g,g.ships[1],'player');assert.equal(g.effects.find(e=>e.type==='nuclear').duration,8);for(let i=0;i<5;i++)step(g,1);assert.ok(g.effects.some(e=>e.type==='nuclear'));});

test('difficulty persists with Medium fallback for legacy, absent or invalid values',()=>{
 for(const difficulty of ['novice','easy','medium','hard'])assert.equal(loadSettings({getItem:()=>JSON.stringify({difficulty})}).difficulty,difficulty);
 for(const raw of ['{}','{"difficulty":"standard"}','{"difficulty":"omniscient"}','null','{bad'])assert.equal(loadSettings({getItem:()=>raw}).difficulty,'medium');
});

test('Z decreases throttle and X cuts it, preserving custom bindings on migration',()=>{
 const read=(bindings,bindingVersion)=>loadSettings({getItem:()=>JSON.stringify({bindings,bindingVersion})});
 const old={...DEFAULT_BINDINGS,throttleDown:'ControlLeft'};
 const settings=read(old);
 assert.equal(canonicalKey(settings,'KeyZ'),'KeyZ');
 assert.equal(canonicalKey(settings,'ControlLeft'),null);
 assert.equal(canonicalKey(settings,'KeyX'),'KeyX');
 assert.equal(read({...old,fire:'KeyZ'}).bindings.fire,'KeyZ');
 assert.equal(read(old,2).bindings.throttleDown,'ControlLeft');
 bindKey(settings,'throttleDown','KeyB');
 assert.equal(formatControls('Z down / X cut',settings),'B down / X cut');
});

test('new controls survive older bindings and a full throttle sweep takes seven seconds',()=>{
 const s=loadSettings({getItem:()=>JSON.stringify({bindings:{fire:'KeyG'}})});
 assert.equal(canonicalKey(s,'KeyG'),'Space');
 assert.equal(canonicalKey(s,'Space'),'KeyG');
 bindKey(s,'launch','KeyJ');bindKey(s,'combat','F6');
 assert.equal(formatControls('G to launch, F2 combat',s),'J to launch, F6 combat');
 assert.ok(adjustThrottle(0,1,6)<1);
 assert.equal(adjustThrottle(0,1,7),1);
 assert.equal(adjustThrottle(1,-1,7),0);
});
