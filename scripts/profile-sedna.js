// Local CPU benchmark. Run with Node 22+ from the repository root.
import {Session} from 'node:inspector/promises';
import {mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {restoreProjectiles,transferBuffers} from '../src/projectile-snapshot.js';
import {createGame,step,snapshot} from '../src/sim.js';
import {MAX_ACTIVE_PROJECTILES,projectileLoad,playerShot} from '../src/ballistics.js';
import {predictedIntercept,len,sub,cross,dot} from '../src/flight.js';

const run=process.argv[2]||'chase';
if(!['chase','wide','capacity'].includes(run))throw Error('Choose chase, wide or capacity.');
const dir=process.argv[3]||'.work/sedna-load';
mkdirSync(dir,{recursive:true});
console.log('window  seconds  phase  playerShots  enemyShots  budgetUsed  active  meanMs  p95Ms  over16.67ms  atLimit');
let seed=111;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const game=createGame('sedna-heist'),player=game.ships[0];
const cpu=new Session();
cpu.connect();
await cpu.post('Profiler.enable');
await cpu.post('Profiler.setSamplingInterval',{interval:500});
const ms=n=>+n.toFixed(3);
const stats=values=>{
 const sorted=values.slice().sort((a,b)=>a-b);
 return {mean:ms(sorted.reduce((a,b)=>a+b,0)/sorted.length),p95:ms(sorted[Math.floor(sorted.length*.95)]),
  max:ms(sorted.at(-1)),slow:values.filter(x=>x>1000/60).length};
};
const shots=[],windows=[];
const stress=run==='capacity';
let target,chosenAt,burst=0;
function orders(){
 if(!target||target.destroyed||target.hidden||game.time-chosenAt>9||burst>=(stress?24:3)){
  const options=Object.values(game.heist.contacts).filter(t=>!t.hidden&&!t.destroyed&&t.firm&&t.id!==target?.id);
  // In the forced-capacity pass, skip long waits at the gun's end stops.
  do{
   target=options.splice(Math.floor(Math.random()*options.length),1)[0];
   if(!stress||!target)break;
   const aim=predictedIntercept(player,target).direction;
   if(dot(aim,cross(player.up,player.forward))>.05&&len(sub(target.position,player.position))>800000)break;
   target=null;
  }while(options.length);
  chosenAt=game.time;burst=0;
 }
 const command={proceed:'intro',throttle:5.5/12};
 if(!target)return command;
 const a=predictedIntercept(player,target),range=a.distance??len(sub(player.position,target.position));
 // Fine fragments maximize load. Wait for the mount and avoid an overheat.
 return {...command,targetId:target.id,aimDirection:a.direction,aimRange:range,shot:playerShot(range,run==='wide'?range*.2:300,'fine'),
  fire:game.time>chosenAt&&player.gunError<.002&&player.railgunHeat<=75&&player.cooldown<=1/60+1e-9};
}
async function record(name,frames,command,stopAtLimit=true){
 const samples=[];
 await cpu.post('Profiler.start');
 for(let i=0;i<frames;i++){
  const input=command(),previous=player.shotsFired||0;
  const t=performance.now();
  step(game,1/60,{player:input});
  const t1=performance.now(),view=snapshot(game,'player',{pack:true,replay:false}),t2=performance.now();
  // Include packing, buffer transfer and main-thread reconstruction in
  // the measured update. Recount capacity separately outside the timer.
  const s=restoreProjectiles(structuredClone(view,{transfer:transferBuffers({own:view})}));
  const end=performance.now();
  if((player.shotsFired||0)>previous){
   burst++;
   shots.push({t:ms(game.time),target:input.targetId,delay:ms(input.shot.delay)});
  }
  samples.push({time:ms(game.time),step:t1-t,snap:t2-t1,copy:end-t2,total:end-t,
   active:game.projectiles.length,load:projectileLoad(game.projectiles),visible:s.projectiles.length,
   incoming:s.incoming.length,limit:s.railgunStatus.reason==='capacity',heap:Math.round(process.memoryUsage().heapUsed/1048576)});
  if(game.heist.phase!=='chase'||(stopAtLimit&&samples.at(-1).limit))break;
 }
 const {profile}=await cpu.post('Profiler.stop');
 const peak=k=>Math.max(...samples.map(s=>s[k]));
 const measures=Object.fromEntries(['step','snap','copy','total'].map(k=>[k,stats(samples.map(s=>s[k]))]));
 const row={name,frames:samples.length,phase:game.heist.phase,t:ms(game.time),shots:player.shotsFired||0,
  hostiles:game.ships.slice(1).reduce((n,s)=>n+(s.shotsFired||0),0),
  targets:new Set(shots.map(s=>s.target)).size,active:peak('active'),load:peak('load'),visible:peak('visible'),
  limit:samples.at(-1).limit,heap:peak('heap'),...measures};
 windows.push(row);
 writeFileSync(dir+'/'+name+'.cpuprofile',JSON.stringify(profile));
 writeFileSync(dir+'/'+name+'.json',JSON.stringify(samples));
 writeFileSync(dir+'/'+run+'.json',JSON.stringify({cap:MAX_ACTIVE_PROJECTILES,shots,windows},null,2));
 console.log(name,row.t,row.phase,row.shots,row.hostiles,row.load,row.active,row.total.mean,row.total.p95,row.total.slow,row.limit);
 return row;
}

if(run==='chase'||run==='wide'){
 for(let i=0;i<(run==='wide'?90:36);i++){
  const row=await record(run+'-'+i,run==='wide'?120:600,orders);
  if(row.phase!=='chase'||row.limit||row.total.mean>100||(run==='wide'&&row.total.mean>25))break;
 }
}
if(stress){
 // Force admission pressure independently of the pilot's survivability.
 // The live build never bypasses heat or cycling. Aim, travel, AI, sensors
 // and damage still use the game simulation, including the real limit gate.
 const rapid=()=>{player.railgunHeat=player.cooldown=0;return orders();};
 for(let i=0;i<20;i++){
  const row=await record('fill-'+i,600,rapid);
  if(row.limit||row.phase!=='chase')break;
 }
 if(!windows.at(-1).limit)throw Error('Did not reach the projectile budget.');
 const hold=()=>({throttle:5.5/12});
 await record('reserved',120,hold,false);
 const rounds=game.projectiles.filter(p=>p.kind==='round');
 // Synchronize batches of fuses at a tick boundary to measure actual
 // fragments separately from reservations, keeping the same shot set.
 let opened=0;
 for(const count of [1,2,4,8,16,32,64,128,rounds.length]){
  if(count<=opened||count>rounds.length)continue;
  for(const p of rounds.slice(opened,count))p.delay=p.age+1/60;
  opened=count;
  await record('burst-'+count,1,hold,false);
  const row=await record('live-'+count,Math.min(120,Math.max(12,Math.ceil(1000/count))),hold,false);
  if(row.phase!=='chase')break;
 }
}
cpu.disconnect();
console.log('Wrote per-tick timings, summaries and V8 CPU profiles in '+dir);
