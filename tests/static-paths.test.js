import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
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
 assets.push('./assets/white-cat/White Cat.glb','./assets/stars/hyg-bright.json');
 for(const asset of assets){
  const resolved=new URL(asset,base);assert.ok(resolved.pathname.startsWith(base.pathname),asset);
  const info=await stat(path.resolve(decodeURIComponent(resolved.pathname.slice(base.pathname.length))));assert.ok(info.isFile(),asset);
 }
});
