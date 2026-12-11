// Extract the animated mount hierarchy from the previous White Cat without
// shipping its hull, baked effects or demonstration timeline alongside Foundry.
import {readFileSync,writeFileSync} from 'node:fs';
const input=readFileSync('assets/white-cat/White Cat.glb');
const end=20+input.readUInt32LE(12);
const source=JSON.parse(input.subarray(20,end));
const binary=input.subarray(end+8);
const out={asset:source.asset,extensionsUsed:source.extensionsUsed,scene:0,scenes:[{nodes:[]}],
 nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[]};
const chunks=[];
let length=0;
function copyTable(key,convert){
 const seen=new Map();
 return index=>{
  if(seen.has(index))return seen.get(index);
  const id=out[key].length,item=structuredClone(source[key][index]);
  seen.set(index,id);
  out[key].push(item);
  convert?.(item);
  return id;
 };
}
const view=copyTable('bufferViews',v=>{
 const offset=v.byteOffset||0;
 chunks.push(binary.subarray(offset,offset+v.byteLength));
 v.byteOffset=length;
 length+=v.byteLength;
 const pad=(4-length%4)%4;
 chunks.push(Buffer.alloc(pad));length+=pad;
});
const accessor=copyTable('accessors',a=>a.bufferView=view(a.bufferView));
const material=copyTable('materials');
const mesh=copyTable('meshes',m=>{
 for(const p of m.primitives){
  for(const key in p.attributes)p.attributes[key]=accessor(p.attributes[key]);
  if(p.indices!==undefined)p.indices=accessor(p.indices);
  if(p.material!==undefined)p.material=material(p.material);
 }
});
const node=copyTable('nodes',n=>{
 if(n.children)n.children=n.children.map(node);
 if(n.mesh!==undefined)n.mesh=mesh(n.mesh);
});
for(const i of source.scenes[source.scene].nodes){
 if(/ANIM railgun track position|guide rail|Rail support saddle|Rail travel hard stop|Rail recoil/i.test(source.nodes[i].name))
  out.scenes[0].nodes.push(node(i));
}
out.buffers.push({byteLength:length});
const json=Buffer.from(JSON.stringify(out));
const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
function words(...values){
 const b=Buffer.alloc(values.length*4);
 values.forEach((v,i)=>b.writeUInt32LE(v,i*4));
 return b;
}
writeFileSync('assets/white-cat-foundry/flight-rig.glb',Buffer.concat([
 words(0x46546c67,2,28+padded.length+length,padded.length,0x4e4f534a),padded,
 words(length,0x004e4942),...chunks
]));
