import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,snapshot} from '../src/sim.js';import {recordProjectiles} from '../src/sensors.js';
test('missile warning starts at detection, works with IR-only bearings, and excludes friendly missiles',()=>{
 const g=createGame(),own=g.ships[0];g.projectiles=[{id:999,owner:'enemy',kind:'missile',burning:true,position:own.position.map((v,i)=>v+(i===2?1000:0)),velocity:[0,0,-100],forward:[0,0,-1]}];recordProjectiles(g);
 assert.equal(snapshot(g).missileWarnings.length,0,'no instantaneous warning before light arrival');
 g.time=.1;assert.deepEqual(snapshot(g).missileWarnings,[{id:999,bearingOnly:false}]);assert.equal(snapshot(g,'enemy').missileWarnings.length,0);
 for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band!=='mid-ir')i.health=0;
 assert.deepEqual(snapshot(g).missileWarnings,[{id:999,bearingOnly:true}]);assert.equal(snapshot(g).projectiles.length,0,'bearing warning does not expose a hidden position');
 own.sensorBlackout=1;assert.equal(snapshot(g).missileWarnings.length,0);
 own.sensorBlackout=0;for(const c of own.sensorSuite.clusters)for(const i of c.instruments)i.health=0;assert.equal(snapshot(g).missileWarnings.length,0);
});
