import {MODEL_CATALOG} from '../src/catalog.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const models=[];
for(const model of MODEL_CATALOG){
 const assets=[];
 for(const [field,source] of [['texture','sourceUrl'],['cloudTexture','cloudSourceUrl'],['ringTexture','ringSourceUrl']]){
  if(!model[field])continue;
  const bytes=await readFile(model[field]);
  assets.push({purpose:field,path:model[field],sourceUrl:model[source],bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 models.push({...model,assets});
}
await writeFile('assets/MODEL-ASSET-MANIFEST.json',JSON.stringify({retrieved:'2026-11-27',notes:'Local image assets and visual models. Maps retain source coverage gaps. Read each model rights and coverage fields; this is not a unified public-domain asset set.',models},null,2)+'\n');
console.log(`Recorded ${models.length} models and ${models.reduce((n,m)=>n+m.assets.length,0)} local image assets.`);
