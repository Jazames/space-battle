import {mkdir,copyFile,cp} from 'node:fs/promises';
import './catalog-manifest.js';
await mkdir('dist',{recursive:true});
for(const f of ['index.html','style.css','flight-ui.css','contact-cards.css','tutorial.css','menu.css','catalog.html','catalog.css'])await copyFile(f,'dist/'+f);
for(const f of ['src','vendor'])await cp(f,'dist/'+f,{recursive:true});
await cp('assets','dist/assets',{recursive:true,filter:source=>!source.replaceAll('\\','/').includes('assets/white-cat/')||source.endsWith('White Cat.glb')});
console.log('Static distribution built in dist/');

