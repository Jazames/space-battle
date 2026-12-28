import {playerShot} from '../src/ballistics.js';
import test from 'node:test';
import {muzzlePosition} from '../src/ship-geometry.js';
import {unit,sub} from '../src/flight.js';
import assert from 'node:assert/strict';
import {createGame,step,snapshot,length,segmentDistance} from '../src/sim.js';
test('coasting maintains a circular orbit',()=>{const g=createGame('training',{body:'Earth',altitudeKm:628.9916});for(let i=0;i<600;i++)step(g,1);assert.ok(Math.abs(length(g.ships[0].position)-7e6)<10);});
test('swept segment catches crossing between frames',()=>{assert.equal(segmentDistance([-100,0,0],[100,0,0],[0,0,0]),0);});
test('railgun crosses range and damages hull after ballistic delay',()=>{const g=createGame();g.ships[1].position[2]=g.ships[0].position[2]+10000;const own=g.ships[0];own.gunDirection=unit(sub(g.ships[1].position,muzzlePosition(own)));own.gunElevation=-.0063;own.gunAzimuth=0;for(let i=0;i<60;i++)step(g,1/60,{player:{fire:true,aimRange:10000,shot:playerShot(10000,100,'large')}});assert.equal(g.ships[1].hull,100);for(let i=0;i<60;i++)step(g,1/60);assert.ok(g.ships[1].hull<100);});
test('EMP produces estimates, uncertainty and reacquisition',()=>{const g=createGame();step(g,.1,{player:{emp:true}});assert.equal(snapshot(g).contact.firm,false);assert.ok(snapshot(g).contact.uncertainty>0);for(let i=0;i<7;i++)step(g,1);assert.equal(snapshot(g).contact.firm,false);for(let i=0;i<6;i++)step(g,1);assert.equal(snapshot(g).contact.firm,true);});
test('sustained acceleration builds strain and blackout',()=>{const g=createGame();let blackedOut=false;for(let i=0;i<25;i++){step(g,.8,{player:{throttle:1}});blackedOut ||= g.ships[0].blackout>0;}assert.ok(g.ships[0].crew.every(c=>c.toleranceG>=4&&c.toleranceG<=6));assert.ok(blackedOut);});
test('estimated enemy snapshot conceals hull',()=>{const g=createGame();step(g,.1,{player:{emp:true}});assert.equal(snapshot(g).contact.hull,undefined);});
test('blackout hides hostile projectiles and incoming predictions',()=>{const g=createGame();step(g,.1,{enemy:{fire:true}});assert.ok(snapshot(g).incoming.length>0);step(g,.1,{player:{emp:true,fire:true}});assert.equal(snapshot(g).incoming.length,0);assert.ok(snapshot(g).projectiles.every(p=>p.owner==='player'));});
test('blackout targeting follows estimated track rather than true target',()=>{const g=createGame();step(g,.1,{player:{emp:true}});g.ships[1].position[0]+=100000;step(g,.01,{player:{fire:true}});const p=g.projectiles[0];assert.ok(Math.abs(p.velocity[0]-g.ships[0].velocity[0])<10);assert.ok(p.velocity[2]-g.ships[0].velocity[2]>3900);});


