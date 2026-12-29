import {projectileLoad} from './ballistics.js';
import {includeShard,resetBounds} from './projectile-clouds.js';

// The public array remains the source of truth for saves and the reference
// simulation. Derived state lives only in this worker, never in a checkpoint.
// Shots append in firing order. A fuse replaces one entry with its contiguous
// fragments, so even simultaneous impacts keep their original resolution order.
const caches=new WeakMap();

function batch(shards){
 const first=shards[0],fragment=first.kind==='fragment';
 const c={kind:first.kind,id:first.shotId??('p'+first.id),shards,
  visible:fragment?shards.filter(p=>p.visual!==false):shards,
  load:fragment?shards.length:projectileLoad(shards),before:[],swept:{min:[],max:[]},
  min:[],max:[],vmin:[],vmax:[],velocity:[]};
 resetBounds(c);
 for(const p of shards)includeShard(c,p);
 return c;
}

function add(index,c){
 const p=c.shards[0];
 index.batches.push(c);
 index.count+=c.shards.length;
 index.load+=c.load;
 if(p.kind==='round')index.rounds.push(p);
 if(p.kind==='fragment'||p.kind==='round'){
  // Also keep noncontiguous batches from imported game states in order.
  index.groups.set(index.groups.has(c.id)?'p'+p.id:c.id,c);
 }
 else if(p.kind!=='missile-debris'){
  index.defense.push(p);
  if(p.kind==='missile')index.missiles.push(p);
 }
}

function empty(){
 return {count:0,load:0,batches:[],groups:new Map(),rounds:[],missiles:[],defense:[]};
}

export function projectileIndex(list){
 let index=caches.get(list);
 if(!index||index.count>list.length||index.count&&list[index.count-1]!==index.last){
  index=empty();
  caches.set(list,index);
 }
 for(let i=index.count;i<list.length;){
  const first=list[i],start=i++;
  if(first.kind==='fragment'&&first.shotId!==undefined){
   while(i<list.length&&list[i].shotId===first.shotId&&list[i].owner===first.owner&&list[i].kind==='fragment')i++;
  }
  add(index,batch(list.slice(start,i)));
 }
 index.last=list.at(-1);
 return index;
}

// Most intervals have no changes. On a hit, breakup or expiry rebuild only
// the affected batches, retaining all other bounds and working buffers.
export function replaceBatches(list,index,changes){
 if(!changes.size)return;
 const next=empty();
 let offset=0;
 for(const c of index.batches){
  const replacement=changes.get(c);
  if(replacement?.length===0)continue;
  const kept=replacement?batch(replacement):c;
  add(next,kept);
  if(list[offset]!==kept.shards[0]||replacement){
   for(const p of kept.shards)list[offset++]=p;
  }else offset+=kept.shards.length;
 }
 list.length=offset;
 next.last=list.at(-1);
 caches.set(list,next);
}
