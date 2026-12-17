import {FLEET} from '../src/fleet.js';
import {mkdir,copyFile,cp} from 'node:fs/promises';
import './catalog-manifest.js';
await mkdir('dist',{recursive:true});
for(const f of ['index.html','style.css','flight-ui.css','cockpit.css','contact-cards.css','tutorial.css','menu.css','catalog.html','catalog.css'])await copyFile(f,'dist/'+f);
for(const f of ['src','vendor'])await cp(f,'dist/'+f,{recursive:true});
await cp('assets','dist/assets',{recursive:true,filter:source=>{
 const path=source.replaceAll('\\','/');
 if(/^assets\/(white-cat|foundry-|tuf-forward-crane|lonestar-studies)/.test(path)){
  return FLEET.some(ship=>[ship.url,ship.image].some(file=>file.slice(2)===path||file.slice(2).startsWith(path+'/')));
 }
 return true;
}});
console.log('Static distribution built in dist/');

