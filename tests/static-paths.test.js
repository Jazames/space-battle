import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {WHITE_CAT_URL} from '../src/white-cat.js';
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
 assets.push(WHITE_CAT_URL,'./assets/stars/hyg-bright.json');
 for(const asset of assets){
  const resolved=new URL(asset,base);assert.ok(resolved.pathname.startsWith(base.pathname),asset);
  const info=await stat(path.resolve(decodeURIComponent(resolved.pathname.slice(base.pathname.length))));assert.ok(info.isFile(),asset);
 }
});

test('Foundry hull and integrated swivel provide the expected model anchors',async()=>{
 async function model(url){
  const bytes=await readFile(url);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 }
 const hull=await model(WHITE_CAT_URL);
 assert.ok(hull.nodes.some(n=>n.name.includes('Recessed drive cluster / Carbon')));
 assert.ok(hull.nodes.some(n=>n.name.includes('Cargo drum')));
 const ids=['08 | Railgun • track carriage','Foundry | Swivel','Railgun • exterior'].map(name=>hull.nodes.findIndex(n=>n.name===name));
 for(const [i,id] of ids.entries()){
  assert.ok(id>=0);
  if(i)assert.ok(hull.nodes[ids[i-1]].children.includes(id));
  assert.ok(hull.animations.some(a=>a.channels.some(c=>c.target.node===id)));
 }

});
