import {mkdir,copyFile,cp} from 'node:fs/promises';
import './catalog-manifest.js';
await mkdir('dist',{recursive:true});
for(const f of ['index.html','style.css','flight-ui.css','contact-cards.css','tutorial.css','menu.css','catalog.html','catalog.css'])await copyFile(f,'dist/'+f);
for(const f of ['src','vendor'])await cp(f,'dist/'+f,{recursive:true});
await cp('assets','dist/assets',{recursive:true,filter:source=>{
 const path=source.replaceAll('\\','/');
 if(path==='assets/white-cat')return false;
 const model='assets/white-cat-foundry/swivel-variant';
 return !path.startsWith('assets/white-cat-foundry/')||path===model||path===model+'/Foundry.glb';
}});
console.log('Static distribution built in dist/');

