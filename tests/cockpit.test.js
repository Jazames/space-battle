import test from 'node:test';
import assert from 'node:assert/strict';
import {flashWave,orbitPath,mapProjection,headingCone} from '../src/orbit-map.js';
import {createGame,step} from '../src/sim.js';
import {blast} from '../src/combat.js';
import {pilotDirections,pilotQuality,pilotRange} from '../src/cockpit.js';
import {initializeSensors} from '../src/sensor-suite.js';

test('pilot orbital markers use the body frame, independent of attitude and roll',()=>{
 const ship={position:[5000,0,0],velocity:[3,4,0],forward:[0,0,1],up:[1,0,0]};
 const marks=pilotDirections(ship);
 const at=name=>marks.find(m=>m.label===name).vector;
 assert.equal(marks.length,6);
 assert.ok(Math.abs(at('VEL')[0]-.6)<1e-12);
 assert.ok(Math.abs(at('VEL')[1]-.8)<1e-12);
 assert.deepEqual(at('NORMAL'),[0,0,1]);
 assert.deepEqual(at('RAD OUT'),[1,0,0]);
 for(const [a,b] of [['VEL','RETRO'],['NORMAL','ANTI-NORMAL'],['RAD OUT','RAD IN']]){
  assert.deepEqual(at(b),at(a).map(x=>-x));
 }
 assert.deepEqual(pilotDirections({...ship,forward:[1,0,0],up:[0,1,0]}),marks);
 assert.equal(pilotDirections({...ship,velocity:[3,-4,0]}).find(m=>m.label==='NORMAL').vector[2],-1);
});

test('pilot hides undefined axes while stopped or flying straight down',()=>{
 const directions=v=>pilotDirections({position:[0,0,5e6],velocity:v}).map(m=>m.label);
 assert.deepEqual(directions([0,0,0]),['RAD OUT','RAD IN']);
 assert.deepEqual(directions([0,0,-5000]),['VEL','RETRO','RAD OUT','RAD IN']);
 assert.deepEqual(directions([1e-8,0,-5000]),directions([0,0,-5000]));
});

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

test('pilot ranges use ship centres, metric distances and estimated markers',()=>{
 const own={position:[1000,0,0]},target={firm:true,position:[1400,300,0]};
 assert.equal(pilotRange(target,own),'500 m');
 target.position=[12000,0,0];assert.equal(pilotRange(target,own),'11.0 km');
 target.rangeKnown=false;assert.equal(pilotRange(target,own),'~11.0 km');
 target.firm=false;target.position=[601000,0,0];assert.equal(pilotRange(target,own),'~600 km');
});

test('map cone foreshortens, flips the visible base and follows camera rotation',()=>{
 const project=mapProjection({alpha:-Math.PI/2,beta:Math.PI/2});
 const side=headingCone([1,0,0],project),away=headingCone([0,0,1],project),toward=headingCone([0,0,-1],project);
 assert.equal(Math.hypot(...side.tip),33);
 assert.ok(new Set(side.faces.map(face=>face.color)).size>3);
 assert.ok(Math.hypot(...away.tip)<1e-6);
 assert.equal(away.base.length,24);assert.equal(away.faces.length,0);
 assert.equal(toward.base,null);assert.equal(toward.faces.length,24);
 const turn=headingCone([1,0,0],mapProjection({alpha:0,beta:Math.PI/2}));
 assert.ok(Math.hypot(...turn.tip)<1e-6);
});
