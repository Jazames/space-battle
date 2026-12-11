import test from 'node:test';
import assert from 'node:assert/strict';
import {axisOrientation,lockedOrientation,diskVisibility,solarVisibility} from '../src/celestial-geometry.js';
import {shadowUniforms} from '../src/sphere-shadows.js';
import {createEnvironment,BODIES} from '../src/astronomy.js';
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function basis(o){for(const v of [o.x,o.y,o.z])assert.ok(Math.abs(Math.hypot(...v)-1)<1e-12);for(const [a,b] of [[o.x,o.y],[o.y,o.z],[o.z,o.x]])assert.ok(Math.abs(dot(a,b))<1e-12);assert.ok(dot(cross(o.x,o.y),o.z)>1-1e-12);}
test('rotation basis preserves pole, positive spin, and handedness',()=>{
 const axis={north:{x:0,y:0,z:1},ra:0,spin:0};
 const zero=axisOrientation(axis),quarter=axisOrientation({...axis,spin:90});basis(zero);basis(quarter);
 assert.deepEqual(zero.y,[0,0,1]);assert.ok(dot(zero.x,[0,1,0])>1-1e-12);assert.ok(dot(quarter.x,[-1,0,0])>1-1e-12);
 const locked=lockedOrientation([10,0,0],[0,0,0],[0,0,1]);basis(locked);assert.deepEqual(locked.x,[-1,0,0]);assert.match(locked.model,/no libration/);
});
test('every supported orbit and date boundary has finite positions and orthonormal orientations',()=>{
 for(const date of ['2026-01-01','2100-03-14','2326-12-31'])for(const body of Object.keys(BODIES)){
  const env=createEnvironment({date,body});assert.equal(env.celestialBodies.length,14);
  for(const b of env.celestialBodies){assert.ok(b.position.every(Number.isFinite));basis(b.orientation);}
  assert.deepEqual(env.celestialBodies.find(b=>b.id===body).position,[0,0,0]);
 }
 for(const elapsed of [NaN,Infinity,-Infinity])assert.throws(()=>createEnvironment({},elapsed),RangeError);
});
test('disk overlap covers total, annular, partial and tangent eclipses',()=>{
 assert.equal(diskVisibility(1,2,0),0);assert.equal(diskVisibility(2,1,0),.75);assert.equal(diskVisibility(1,1,2),1);
 assert.ok(Math.abs(diskVisibility(1,1,1)-(1/3+Math.sqrt(3)/(2*Math.PI)))<1e-12);
 const sun={id:'Sun',radius:10,position:[100,0,0]},occ={id:'occ',radius:2,position:[10,0,0]};
 assert.equal(solarVisibility([0,0,0],[sun,occ]),0);assert.equal(solarVisibility([0,0,0],[sun,occ],'occ'),1);
 for(const position of [[-10,0,0],[110,0,0],[10,10,0]])assert.equal(solarVisibility([0,0,0],[sun,{...occ,position}]),1);
});
test('shadow slot selection retains an eclipsing body despite larger off-axis neighbors',()=>{
 const target={id:'target',radius:1,position:[0,0,0]},sun={id:'Sun',radius:10,position:[1000,0,0]};
 const eclipsing={id:'eclipsing',radius:1,position:[100,0,0]};
 const distractions=Array.from({length:5},(_,i)=>({id:'off'+i,radius:10,position:[0,30+i,0]}));
 const state=shadowUniforms(target,[target,sun,...distractions,eclipsing],{x:2,y:3,z:4},.5);
 assert.deepEqual(state.center,[2,3,4,.5]);assert.deepEqual(state.occluders,[[100,0,0,1]]);
 // A limb-only eclipse must survive the conservative parallax filter.
 const limb={id:'limb',radius:.1,position:[10,1,0]};
 assert.equal(shadowUniforms(target,[target,sun,limb],{x:0,y:0,z:0},1).occluders.length,1);
});

