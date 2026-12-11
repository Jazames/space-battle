import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const input=process.argv[2]||'.work/hygdata_v41.csv';
const raw=await readFile(input,'utf8');
function csv(line){const fields=[];let field='',quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){fields.push(field);field='';}else field+=c;}fields.push(field);return fields;}
const lines=raw.trim().split(/\r?\n/),header=csv(lines.shift());
const rows=[];
for(const line of lines){const record=Object.fromEntries(csv(line).map((value,i)=>[header[i],value]));if(Number(record.id)===0||Number(record.dist)<=0||!record.mag||Number(record.mag)>6.5)continue;const numbers=['x','y','z','vx','vy','vz','mag'].map(key=>Number(record[key]));if(!numbers.every(Number.isFinite))continue;rows.push([Number(record.id),record.proper||'',...numbers,record.ci===''?null:Number(record.ci)]);}
rows.sort((a,b)=>a[8]-b[8]);
await mkdir('assets/stars',{recursive:true});
await writeFile('assets/stars/hyg-bright.json',JSON.stringify({catalog:'HYG v4.1',epoch:'J2000.0',frame:'EQJ',license:'CC BY-SA 4.0',credit:'David Nash / Astronomy Nexus',columns:['id','name','x_pc','y_pc','z_pc','vx_pc_year','vy_pc_year','vz_pc_year','magnitude','bv'],stars:rows}));
await writeFile('assets/stars/ATTRIBUTION.md',`# HYG bright-star subset\n\nData: HYG Database v4.1 by David Nash / Astronomy Nexus. Source: https://github.com/astronexus/HYG-Database/blob/main/hyg/CURRENT/hygdata_v41.csv\n\nLicensed CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/ . This derived data remains CC BY-SA 4.0.\n\nTransformation: Sun excluded, catalog apparent visual magnitude <= 6.5; retain IDs, names, J2000 equatorial Cartesian positions (parsecs), velocities (parsecs/year), magnitude and B-V color. ${rows.length} stars. No fabricated star positions. HYG may contain uncertain distances and unresolved multiple systems.\n\nOriginal CSV SHA-256: ${createHash('sha256').update(raw).digest('hex')}\nReproduce: node scripts/build-stars.js path/to/hygdata_v41.csv\n`);
console.log(`Built ${rows.length} HYG stars`);
