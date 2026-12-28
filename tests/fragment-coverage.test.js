import {diskPoint} from '../src/shot-seed.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {FRAGMENT_COUNTS,RAILGUN_SPEED,playerShot} from '../src/ballistics.js';
import {splitRound} from '../src/combat.js';
import {firstHullHit,toLocal} from '../src/damage-geometry.js';
import {WHITE_CAT_CENTER_OF_MASS} from '../src/ship-mass.js';

// Trace actual dispersed shards through the authored hull at center, interior,
// and circumference. The advertised footprint is a diameter, not a radius.
for(const [size,diameter] of [['large',100],['medium',300],['fine',500]])test(size+' spread covers the White Cat through '+diameter+'m diameter',()=>{
 const original=Math.random;let seed=123456789;
 Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const distance=10000,pattern=playerShot(distance,diameter,size),breakup=RAILGUN_SPEED*pattern.delay;
  const orientations=[[[1,0,0],[0,1,0]],[[0,1,0],[0,0,1]],[[0,0,1],[1,0,0]]];
  let trials=0,hits=0;
  for(let shot=0;shot<12;shot++){
   const fragments=splitRound({nextId:1},{fragmentCount:FRAGMENT_COUNTS[size],size,velocity:[RAILGUN_SPEED,0,0],launchVelocity:[0,0,0],position:[breakup,0,0],...pattern});
   for(const [forward,up] of orientations)for(const radius of [0,diameter/4,diameter/2])for(let angle=0;angle<16;angle++){
    const theta=angle*Math.PI/8,position=[distance,radius*Math.cos(theta),radius*Math.sin(theta)];
    const ship={position,forward,up,centerOfMass:WHITE_CAT_CENTER_OF_MASS};
    const hit=fragments.some(p=>{
     const localAt=x=>toLocal(ship,p.velocity.map((v,i)=>p.position[i]+v*(x-breakup)/RAILGUN_SPEED-position[i]));
     return firstHullHit(localAt(distance-200),localAt(distance+200));
    });
    trials++;if(hit)hits++;
   }
  }
  assert.equal(hits,trials,'all sampled positions/orientations should intersect at least one real shard');
 }finally{Math.random=original;}
});

test('fragment patterns cover equal-area bands without tight clumps',()=>{
 for(const count of Object.values(FRAGMENT_COUNTS)){
  const bands=[0,0,0,0],points=[];
  for(let i=0;i<count;i++){
   const [x,y]=diskPoint(count,i,123);
   assert.ok(Math.hypot(x,y)<=1+1e-10);
   for(const [a,b] of points)assert.ok((x-a)**2+(y-b)**2>0.5/count);
   points.push([x,y]);
   bands[Math.min(3,Math.floor(4*(x*x+y*y)))]++;
  }
  for(const n of bands)assert.ok(Math.abs(n-count/4)<Math.max(2,count*.015));
 }
});
