import {carriesMissiles,missileLoadout} from './fleet.js';

// A small first-party cookie points at a local record. Never put SDP, pilot
// credentials, or the simulation itself in an HTTP request.
const name='white_cat_match',lifetime=86400;
function marker(){
 try{
  const cookie=document.cookie.split('; ').find(s=>s.startsWith(name+'='));
  // Two local pilots in different tabs must not overwrite one another.
  return JSON.parse(sessionStorage.getItem(name)||decodeURIComponent(cookie?.slice(name.length+1)||'null'));
 }catch{return null;}
}
function mark(value){
 const raw=JSON.stringify(value);
 try{if(value)sessionStorage.setItem(name,raw);else sessionStorage.removeItem(name);}catch{}
 const path=location.pathname.replace(/[^/]*$/,'');
 document.cookie=name+'='+encodeURIComponent(raw)+'; Max-Age='+(value?lifetime:0)+'; Path='+path+'; SameSite=Strict'+(location.protocol==='https:'?'; Secure':'');
}

let database;
function openDB(){
 if(!database)database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('white-cat-multiplayer',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('matches').createIndex('expires','expires');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return database;
}
async function store(action){
 const db=await openDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('matches','readwrite'),table=tx.objectStore('matches');
  const request=action(table);
  tx.oncomplete=()=>resolve(request.result);
  tx.onabort=()=>reject(tx.error);
 });
}
export async function loadRecovery(){
 const saved=marker();
 const result=await store(table=>{
  const expired=table.index('expires').openKeyCursor(IDBKeyRange.upperBound(Date.now()));
  expired.onsuccess=()=>{const c=expired.result;if(c){table.delete(c.primaryKey);c.continue();}};
  return table.get(saved?.key||'');
 });
 if(result?.expires>Date.now()&&result.room===saved?.room&&result.role===saved.role){
  // Older saves gave every model missiles. Preserve spent stock on armed ships.
  for(const ship of result.game?.ships??[])if(!carriesMissiles(ship.model,result.game.scenario)){
   ship.ammo=missileLoadout(ship.model,result.game.scenario);
   ship.missileCooldown=0;
  }
  return result;
 }
 return null;
}
export async function saveRecovery(record){
 const {room,role,model,key}=record;
 record.expires=Date.now()+lifetime*1000;
 await store(table=>table.put(record,key));
 const old=marker();
 if(old?.key!==key||old.expires<Date.now()+lifetime*500)mark({key,room,role,model,expires:record.expires});
}
export async function forgetRecovery(record){
 if(!record)return;
 await store(table=>table.delete(record.key));
 if(marker()?.key===record.key)mark(null);
}
