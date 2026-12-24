import {FLEET,shipModel} from '../src/fleet.js';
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
 assets.push(...FLEET.flatMap(s=>[s.url,s.image]),'./assets/stars/hyg-bright.json');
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

test('fleet IDs resolve only to known ships, including both Ice-Tow drives',async()=>{
 assert.equal(new Set(FLEET.map(s=>s.id)).size,FLEET.length);
 for(const id of ['white-cat','Fast-Burn-Liner','Heian-Maru','Ice-Tow','Tuf-Voyaging','Lonestar','Black-Cat','Sweaty'])assert.equal(shipModel(id).id,id);
 for(const bad of ['../bogus.glb',{},null,undefined,'constructor'])assert.equal(shipModel(bad).id,'white-cat');
 for(const ship of FLEET){
  assert.equal(shipModel(ship.id),ship);
  const b=await readFile(ship.url);
  const gltf=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  assert.equal(gltf.nodes.filter(n=>/Recessed (drive|chemical) cluster(\.\d+)? \/ Carbon/i.test(n.name)).length,ship.id==='Ice-Tow'?2:1);
  assert.ok(gltf.animations.length>0);
 }
});

test('Black Cat exports dark enamel and the cargo rig',async()=>{
 const file=await readFile(shipModel('Black-Cat').url);
 const {materials,nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
 const paint=materials.find(m=>m.name==='Midnight enamel').pbrMetallicRoughness;
 assert.ok(paint.baseColorFactor.slice(0,3).every(c=>c<.1));
 assert.ok(nodes.some(n=>n.name==='Travelling bridge'));
});

test('Sweaty has ore bunkers and four animated grapple jaws',async()=>{
 const file=await readFile(shipModel('Sweaty').url);
 const {nodes,animations}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
 assert.ok(nodes.some(n=>n.name==='Ore bunkers'));
 assert.ok(!nodes.some(n=>n.name?.startsWith('Rotary cutter')));
 const rotating=new Set(animations.flatMap(a=>a.channels)
  .filter(c=>c.target.path==='rotation').map(c=>nodes[c.target.node].name));
 for(let i=1;i<=4;i++)assert.ok(rotating.has('Grapple jaw '+i));
});

test('Lonestar supplies its display rig and a single six-second preview',async()=>{
 const file=await readFile(shipModel('Lonestar').url);
 const {nodes,animations,accessors}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
 assert.equal(animations.length,1);
 const clip=animations[0];
 const targets=new Set(clip.channels.map(c=>nodes[c.target.node].name));
 assert.ok(targets.has('Docking sleeve'));
 assert.equal([...targets].filter(name=>name.startsWith('Dock shoe ')).length,8);
 assert.equal([...targets].filter(name=>name.startsWith('Rotating bezel ')).length,2);
 assert.equal([...targets].filter(name=>name.startsWith('Watch light ')).length,6);
 for(const {input} of clip.samplers){
  const {min,max}=accessors[input];
  assert.ok(Math.abs(min[0]-1/24)<.0001);
  assert.ok(Math.abs(max[0]-6)<.0001);
 }
 assert.equal(nodes.filter(n=>n.name.startsWith('White cap ')&&n.mesh==null).length,4);
 assert.equal(nodes.filter(n=>n.name.startsWith('Fairing ')&&n.mesh==null).length,4);
});
