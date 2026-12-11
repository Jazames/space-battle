import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {WHITE_CAT_URL,FLIGHT_RIG_URL} from '../src/white-cat.js';
import path from 'node:path';
import {PLANET_CATALOG} from '../src/planet-catalog.js';
import {MOON_CATALOG} from '../src/moon-catalog.js';

test('HTML and bundled visual assets resolve below a static deployment subpath',async()=>{
 const base=new URL('https://example.test/games/space-battle/');
 const assets=[];
 for(const entry of ['index.html','catalog.html']){
  const html=await readFile(entry,'utf8');
  for(const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g))assets.push(match[1]);
 }
 for(const item of [...PLANET_CATALOG,...MOON_CATALOG])for(const key of ['texture','cloudTexture','ringTexture'])if(item[key])assets.push(item[key]);
 assets.push(WHITE_CAT_URL,FLIGHT_RIG_URL,'./assets/stars/hyg-bright.json');
 for(const asset of assets){
  const resolved=new URL(asset,base);assert.ok(resolved.pathname.startsWith(base.pathname),asset);
  const info=await stat(path.resolve(decodeURIComponent(resolved.pathname.slice(base.pathname.length))));assert.ok(info.isFile(),asset);
 }
});

test('Foundry hull and compact flight rig provide the expected model anchors',async()=>{
 async function model(url){
  const bytes=await readFile(url);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 }
 const hull=await model(WHITE_CAT_URL),rig=await model(FLIGHT_RIG_URL);
 assert.ok(hull.nodes.some(n=>n.name.includes('Recessed drive cluster / Carbon')));
 assert.ok(hull.nodes.some(n=>n.name.includes('Cargo drum')));
 for(const name of ['ANIM railgun track position','ANIM railgun yaw','ANIM railgun elevation'])
  assert.ok(rig.nodes.some(n=>n.name===name),name);
 assert.ok(rig.buffers[0].byteLength<2000000);
});
