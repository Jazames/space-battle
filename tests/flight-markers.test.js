import test from 'node:test';import assert from 'node:assert/strict';import {directionMarker,drawFlightMarkers} from '../src/flight-markers.js';
const own={position:[0,0,0],forward:[0,0,1],velocity:[1000,0,0]},box={width:1000,height:700},renderer={project:p=>({x:500+p[0]/1000,y:350-p[1]/1000,visible:p[2]>0}),cameraAxes:()=>({forward:[0,0,1],right:[1,0,0],up:[0,1,0]})};
test('direction markers distinguish heading, offscreen velocity and directly behind motion',()=>{assert.equal(directionMarker(own.forward,own,renderer,box).offscreen,false);const side=directionMarker(own.velocity,own,renderer,box);assert.ok(side.x<=925&&side.x>500);assert.equal(side.offscreen,true);const back=directionMarker([0,0,-1],own,renderer,box);assert.equal(back.behind,true);assert.ok(Number.isFinite(back.x)&&Number.isFinite(back.y));assert.equal(directionMarker([0,0,0],own,renderer,box),null);});
test('HUD labels velocity in the current orbital reference frame independently of nose heading',()=>{const labels=[],ctx=new Proxy({fillText:s=>labels.push(s)},{get:(o,k)=>o[k]||(()=>{})});drawFlightMarkers(ctx,{own,environment:{body:'Europa'}},renderer,box);assert.ok(labels.includes('NOSE'));assert.ok(labels.some(s=>s.startsWith('VELOCITY · 1.00 km/s')));assert.ok(labels.includes('Europa reference frame'));});

test('target arrow points to the observed position, then tracks the edge and rear hemisphere',()=>{
 const labels=[],tips=[],angles=[];
 const ctx=new Proxy({fillText:t=>labels.push(t),translate:(x,y)=>tips.push([x,y]),rotate:a=>angles.push(a)},
  {get:(o,k)=>o[k]||(()=>{})});
 const draw=target=>drawFlightMarkers(ctx,{own},renderer,box,target);
 draw({position:[100000,0,100000]});
 assert.deepEqual(tips.at(-1),[583,350]); // Tip is 17 pixels left of the projected track at x=600.
 assert.equal(labels.at(-1),'TARGET');
 draw({position:[-1000000,0,100000],kind:'missile'});
 assert.ok(tips.at(-1)[0]>0&&tips.at(-1)[0]<75);
 assert.equal(Math.cos(angles.at(-1)),-1);
 draw({position:[100,0,-1000]});
 assert.equal(labels.at(-1),'TARGET · BEHIND');
 assert.equal(Math.cos(angles.at(-1)),1);
 draw({position:[0,0,-1000]});
 assert.equal(Math.sin(angles.at(-1)),1);
 draw({destroyed:true});draw({hidden:true});draw(null);
 assert.equal(tips.length,4);
});
