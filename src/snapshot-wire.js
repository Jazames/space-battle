import {ShotReplay} from './shot-replay.js';
// Delta only already-filtered viewer snapshots. Never pass authoritative game state.
const LIMIT=2*1024*1024, MAX_NODES=120000;
const forbidden=new Set(['__proto__','constructor','prototype']);
function copy(value){return JSON.parse(JSON.stringify(value));}
function validate(value,depth=0,budget={n:0}){
 if(++budget.n>MAX_NODES||depth>32)throw new Error('Snapshot too complex');
 if(typeof value==='number'&&!Number.isFinite(value))throw new Error('Invalid number');
 if(value&&typeof value==='object')for(const key of Object.keys(value)){if(forbidden.has(key))throw new Error('Invalid key');validate(value[key],depth+1,budget);}
}
function cloneState(value,depth=0,budget={n:0}){
 if(++budget.n>MAX_NODES||depth>32)throw new Error('Snapshot too complex');
 if(value===null||typeof value==='boolean'||typeof value==='string')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw new Error('Invalid number');return value===0?0:value;}
 if(Array.isArray(value))return value.map(v=>v===undefined?null:cloneState(v,depth+1,budget));
 if(value&&typeof value==='object'){
  const result={};for(const key of Object.keys(value)){
   if(forbidden.has(key))throw new Error('Invalid key');
   if(depth===0&&(key==='ships'||key==='contacts'))continue;
   if(value[key]!==undefined)result[key]=cloneState(value[key],depth+1,budget);
  }return result;
 }
 throw new Error('Invalid snapshot value');
}
function pack(snapshot){
 // Descriptors and active indices delta independently; positions come from replay.
 const flights=snapshot.shotFlights||{};
 const others=snapshot.contacts?.filter(t=>t.id!==snapshot.contact.id);
 return cloneState({...snapshot,...(others?.length?{others,selectedIndex:snapshot.contacts.findIndex(t=>t.id===snapshot.contact.id)}:{}),projectiles:(snapshot.projectiles||[]).filter(p=>!Object.hasOwn(flights,String(p.shotId)))});
}
function unpack(s){
 s.contacts=s.others||[];
 s.contacts.splice(s.selectedIndex??0,0,s.contact);
 delete s.others;delete s.selectedIndex;
 s.ships=[s.own,...s.contacts];return s;
}
function equal(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!equal(a[i],b[i]))return false;return true;}
 const keys=Object.keys(a);if(keys.length!==Object.keys(b).length)return false;
 for(const key of keys)if(!Object.hasOwn(b,key)||!equal(a[key],b[key]))return false;return true;
}
function changes(a,b,path=[],out=[]){
 if(a===b)return out;
 if(a&&b&&!Array.isArray(a)&&!Array.isArray(b)&&typeof a==='object'&&typeof b==='object'){
  for(const k of Object.keys(a))if(!Object.hasOwn(b,k))out.push([path.concat(k)]);
  for(const k of Object.keys(b))changes(a[k],b[k],path.concat(k),out);
 }else if(!equal(a,b))out.push([path,b]);
 return out;
}
export class SnapshotEncoder{
 constructor(){this.reset();}
 reset(){this.previous=null;this.sequence=0;this.baselineSize=0;}
 send(snapshot,send,matchId){
  if(matchId!==undefined&&(typeof matchId!=='string'||matchId.length>128))return false;
  // Clone and validate once, excluding duplicate viewer aliases before walking
  // potentially thousands of projectiles. No recursive JSON serialization.
  const state=pack(snapshot);
  const seq=this.sequence+1;
  const full={type:'snapshot-wire',version:1,seq,base:0,state};
  if(matchId!==undefined)full.matchId=matchId;
  let packet=full;
  // Periodic independent baselines also recover a decoder whose cache was reset
  // without requiring the reliable transport itself to reconnect.
  if(this.previous&&seq%40!==0){packet={type:'snapshot-wire',version:1,seq,base:this.sequence,patch:changes(this.previous,state)};if(matchId!==undefined)packet.matchId=matchId;}
  let encoded=JSON.stringify(packet),size=encoded.length;
  // The last independent baseline is a cheap size heuristic; an exact full-vs-
  // delta comparison would serialize every large state an additional time.
  if(packet!==full&&(size>LIMIT||size>this.baselineSize*1.1)){packet=full;encoded=JSON.stringify(full);size=encoded.length;}
  if(size>LIMIT)return false;
  if(!send(packet,encoded))return false;
  this.previous=state;this.sequence=seq;if(packet===full)this.baselineSize=size;return true;
 }
}
export class SnapshotDecoder{
 constructor(){this.reset();}
 reset(){this.previous=null;this.sequence=0;this.replay=new ShotReplay();}
 decode(packet){
  try{
   if(packet?.type!=='snapshot-wire'||packet.version!==1||!Number.isSafeInteger(packet.seq)||packet.seq<=this.sequence||JSON.stringify(packet).length>LIMIT)return null;
   validate(packet);
   let state;
   if(packet.base===0&&packet.state)state=copy(packet.state);
   else{
    if(!this.previous||packet.base!==this.sequence||!Array.isArray(packet.patch)||packet.patch.length>MAX_NODES)return null;
    state=copy(this.previous);
    for(const entry of packet.patch){
     if(!Array.isArray(entry)||entry.length<1||entry.length>2||!Array.isArray(entry[0])||!entry[0].length||entry[0].length>32)return null;
     let target=state;const path=entry[0];
     for(const key of path){if(typeof key!=='string'||forbidden.has(key))return null;}
     for(const key of path.slice(0,-1)){if(!target||typeof target!=='object'||!Object.hasOwn(target,key))return null;target=target[key];}
     if(!target||Array.isArray(target)||typeof target!=='object')return null;
     const key=path.at(-1);if(entry.length===1)delete target[key];else target[key]=copy(entry[1]);
    }
   }
   validate(state);
   if(!state.own||!state.contact||!Number.isFinite(state.time))return null;
   const decoded=this.replay.restore(unpack(copy(state)));this.previous=state;this.sequence=packet.seq;return decoded;
  }catch{return null;}
 }
}
