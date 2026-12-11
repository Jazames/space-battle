import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {starDirection,starColor,PARSEC_METERS} from '../src/stars.js';
const data=JSON.parse(await readFile('assets/stars/hyg-bright.json','utf8'));
test('real catalog contains bright stars, excludes Sun, and has finite physical data',()=>{
 assert.equal(data.stars.length,8920);assert.equal(new Set(data.stars.map(s=>s[0])).size,8920);
 for(const row of data.stars){assert.notEqual(row[0],0);assert.ok(row.slice(2,9).every(Number.isFinite));assert.ok(row[8]<=6.5);}
 const sirius=data.stars.find(s=>s[1]==='Sirius');assert.ok(sirius);assert.ok(sirius[8]<-1);
 const dir=starDirection(sirius,'2000-01-01T12:00:00Z');
 const ra=(Math.atan2(dir[1],dir[0])*180/Math.PI+360)%360,dec=Math.asin(dir[2])*180/Math.PI;
 assert.ok(Math.abs(ra-101.287)<.01);assert.ok(Math.abs(dec+16.716)<.01);
});
test('stellar propagation and observer offset use compatible units',()=>{
 const row=[1,'test',1,0,0,0,.001,0,1,0];
 const d=starDirection(row,'2100-01-01T12:00:00Z',[0,.1*PARSEC_METERS,0]);
 assert.ok(Math.abs(d[1])<.00001);assert.ok(Math.abs(Math.hypot(...d)-1)<1e-12);
 for(const bv of [null,-.4,0,1,2])assert.ok(starColor(bv).every(v=>v>=0&&v<=1));
});
