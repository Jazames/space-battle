import test from 'node:test';
import assert from 'node:assert/strict';
import {configureShipGeometry,muzzlePosition,WHITE_CAT_MODEL_SCALE,WHITE_CAT_CENTER_Y} from '../src/ship-geometry.js';
test('asset geometry validation cannot mutate deterministic muzzle coordinates',()=>{
 const ship={position:[3,4,5],forward:[1,0,0],up:[0,1,0],gunAzimuth:.6,gunDirection:[1,0,0]};
 const before=muzzlePosition(ship);
 configureShipGeometry(WHITE_CAT_MODEL_SCALE,WHITE_CAT_CENTER_Y);
 assert.throws(()=>configureShipGeometry(2,0),/shared physics constants/);
 assert.deepEqual(muzzlePosition(ship),before);
 assert.ok(before.every(Number.isFinite));
});
