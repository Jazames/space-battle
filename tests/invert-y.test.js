import test from 'node:test';
import assert from 'node:assert/strict';
import {attachOrbitControls} from '../src/camera-controls.js';
import {bindKey,canonicalKey,formatControls,loadSettings} from '../src/settings.js';

const load=data=>loadSettings({getItem:()=>JSON.stringify(data)});
test('legacy and malformed inversion settings preserve the original directions',()=>{
 for(const settings of [load({}),load({invertCameraY:'true',invertShipY:1}),loadSettings({getItem:()=>'{oops'})]){
  assert.equal(settings.invertCameraY,false);
  assert.equal(settings.invertShipY,false);
 }
});

test('camera and ship pitch inversion are independent, including rebound controls',()=>{
 const settings=load({});
 bindKey(settings,'pitchUp','ArrowUp');
 bindKey(settings,'pitchDown','ArrowDown');
 const handlers={},camera={alpha:0,beta:1};
 attachOrbitControls({addEventListener:(key,fn)=>handlers[key]=fn,setPointerCapture(){}},camera,settings);
 for(const invertCameraY of [true,false])for(const invertShipY of [true,false]){
  Object.assign(settings,load({...settings,invertCameraY,invertShipY}));
  camera.alpha=0;camera.beta=1;
  handlers.pointerdown({button:2,pointerId:1,clientX:0,clientY:0,preventDefault(){}});
  handlers.pointermove({pointerId:1,clientX:100,clientY:100});
  assert.equal(camera.alpha,.6);
  assert.equal(camera.beta,invertCameraY?1.6:.4);
  assert.equal(canonicalKey(settings,'ArrowUp'),invertShipY?'KeyS':'KeyW');
  assert.equal(canonicalKey(settings,'ArrowDown'),invertShipY?'KeyW':'KeyS');
  assert.equal(canonicalKey(settings,'KeyD'),'KeyD');
  assert.equal(formatControls('W/S',settings),invertShipY?'Down/Up':'Up/Down');
 }
});
