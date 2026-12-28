import test from 'node:test';
import assert from 'node:assert/strict';
import {flashWave,orbitPath,mapProjection} from '../src/orbit-map.js';
import {createGame,step} from '../src/sim.js';
import {blast} from '../src/combat.js';
import {pilotQuality} from '../src/cockpit.js';
import {initializeSensors} from '../src/sensor-suite.js';

test('coasting paths follow the velocity and close after one revolution',()=>{
 const ship={position:[100,0,0],velocity:[0,0,-10]};
 const path=orbitPath(ship,10000,1e3);
 assert.ok(path.every(p=>Math.abs(Math.hypot(...p)-100)<1e-8));
 assert.ok(path[1][2]<0);
 assert.ok(Math.abs(path.at(-1)[2])<1e-8);
 assert.equal(path.filter(p=>p[0]>99.999999).length,2);
 ship.velocity=[0,0,-16];
 const escape=orbitPath(ship,10000,1e3);
 assert.ok(Math.hypot(...escape.at(-1))>1000);
 assert.ok(escape.flat().every(Number.isFinite));
});
test('orthographic projection preserves scale and the origin through orbit changes',()=>{
 for(const alpha of [0,1,2,3]){
  const project=mapProjection({alpha,beta:1});
  assert.equal(Math.hypot(...project([0,0,0])),0);
  const [x,y]=project([2,3,4]);
  assert.deepEqual(project([4,6,8]),[2*x,2*y]);
 }
});
test('only forward wide camera damage and lost sensor operation disable pilot video',()=>{
 const ship={sensors:100};
 const suite=initializeSensors(ship);
 suite.clusters[1].instruments[0].health=0;
 assert.equal(pilotQuality(ship),1);
 ship.sensorBlackout=1;
 assert.equal(pilotQuality(ship),0);
 ship.sensorBlackout=0;
 suite.clusters[0].instruments[0].health=35;
 assert.equal(pilotQuality(ship),.35);
 suite.clusters[0].instruments[0].health=0;
 assert.equal(pilotQuality(ship),0);
});

test('EMP restores video after six seconds while tracking waits twelve',()=>{
 const g=createGame('training'),p=g.ships[0];
 blast(g,p.position,'emp','enemy');
 for(let i=0;i<5;i++)step(g,1);
 assert.equal(pilotQuality(p),0);
 step(g,1);
 assert.ok(pilotQuality(p)>0);
 assert.ok(Math.abs(p.sensorBlackout-6)<1e-8);
 for(let i=0;i<6;i++)step(g,1);
 assert.equal(p.sensorBlackout,0);
 assert.ok(pilotQuality(p)>0);
});

test('map flash expands, follows launch velocity and fades after two seconds',()=>{
 const alert={owner:'enemy',position:[1,0,0],observedAt:1,firedAt:1};
 const s={time:1,contacts:[{id:'enemy',firm:true,velocity:[10,0,0]}]};
 const start=flashWave(alert,s,.005);s.time=2;
 const mid=flashWave(alert,s,.005);
 assert.deepEqual(mid.position,[11,0,0]);assert.ok(mid.alpha<start.alpha&&mid.radius>start.radius);
 s.time=3;assert.equal(flashWave(alert,s,.005),null);
});
