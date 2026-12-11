import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {aiObservation} from '../src/ai-observation.js';import {aiCommand} from '../src/flight.js';import {recordProjectiles,observedProjectiles,signalArrived} from '../src/sensors.js';
test('AI observation copies only own state and measured track',()=>{const g=createGame(),s=g.ships[1];s.secretTarget={position:[9,9,9]};const o=aiObservation(s,g.tracks.enemy,0);assert.equal(o.own.secretTarget,undefined);o.track.position[0]=99;assert.notEqual(g.tracks.enemy.position[0],99);});
test('hidden attitude damage and acceleration cannot alter AI commands',()=>{const a=createGame('duel');step(a,.1);for(const s of a.ships)s.sensorBlackout=10;const b=structuredClone(a);Object.assign(b.ships[0],{position:[1e8,2e8,3e8],hull:3,forward:[1,0,0],throttle:1,sensors:0});step(a,.2);step(b,.2);const command=g=>{const o=aiObservation(g.ships[1],g.tracks.enemy,g.time);return aiCommand(o.own,o.track,o.time);};assert.deepEqual(command(a),command(b));});
test('projectile signals wait for arrival and hide when sensors fail',()=>{const g=createGame(),own=g.ships[0];g.projectiles=[{id:999,owner:'enemy',position:[own.position[0]+299792458,own.position[1],0],velocity:[0,0,0],kind:'round'}];recordProjectiles(g);assert.equal(observedProjectiles(g,own).length,0);g.time=1.1;assert.equal(observedProjectiles(g,own).length,1);own.sensorBlackout=1;assert.equal(observedProjectiles(g,own).length,0);});
test('hidden destruction does not reveal victory before its observation',()=>{const g=createGame();g.ships[1].destroyed=true;g.ships[1].hull=0;g.status='victory';assert.equal(snapshot(g).status,'active');g.tracks.player.hull=0;assert.equal(snapshot(g).status,'victory');});
test('event propagation obeys distance divided by light speed',()=>{assert.equal(signalArrived(.9,[0,0,0],{time:0,position:[299792458,0,0]}),false);assert.equal(signalArrived(1,[0,0,0],{time:0,position:[299792458,0,0]}),true);});

test('firing a round does not grant instantaneous distant hit confirmation',()=>{const g=createGame();g.events.push({type:'hit',owner:'player',target:'enemy',time:0,position:[299792458,0,0]});assert.equal(snapshot(g).events.length,0);g.time=2;assert.equal(snapshot(g).events.length,1);});

test('AI throttle protects its least tolerant living crew member',()=>{
 const g=createGame(),s=g.ships[1];s.crew[3].toleranceG=2.5;
 for(let t=0;t<120;t+=.5){const o=aiObservation(s,g.tracks.enemy,t),c=aiCommand(o.own,o.track,t);assert.ok(c.throttle*12<2.5);}
 s.crew[2].blackout=5;const o=aiObservation(s,g.tracks.enemy,0);assert.equal(aiCommand(o.own,o.track,0).throttle,0);
});

test('destruction is confirmed through sensors and survives subsequent blackout',()=>{const g=createGame(),target=g.ships[1];target.hull=0;target.destroyed=true;assert.equal(snapshot(g).contact.destroyed,false);for(let i=0;i<30;i++)step(g,.05);assert.equal(snapshot(g).contact.destroyed,true);assert.equal(g.tracks.player.destroyed,true);g.ships[0].sensorBlackout=50;for(let i=0;i<10;i++)step(g,.05);assert.equal(snapshot(g).contact.destroyed,true);assert.equal(snapshot(g).status,'victory');});

test('surviving optical sensors confirm destruction even after all ranging instruments fail',()=>{const g=createGame(),own=g.ships[0];for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.ranging)i.health=0;g.ships[1].hull=0;g.ships[1].destroyed=true;assert.equal(snapshot(g).status,'active');for(let i=0;i<40;i++)step(g,.05);assert.equal(snapshot(g).status,'victory');assert.equal(g.tracks.player.destroyed,true);});

test('destruction flashes confirm kills only after light arrival and functioning sensors',async()=>{const {destroy}=await import('../src/combat.js'),{updateSensors}=await import('../src/sensors.js');const g=createGame(),own=g.ships[0],target=g.ships[1];destroy(g,target,'player');own.sensorBlackout=0;updateSensors(g,0);assert.equal(g.tracks.player.destroyed,undefined);own.sensorBlackout=6;step(g,.1);assert.equal(snapshot(g).status,'active');for(let i=0;i<125;i++)step(g,.05);assert.equal(snapshot(g).status,'victory');});
