import {restoreViews} from './projectile-snapshot.js';
// At most one batch in flight: no worker queue growth during expensive combat.
export class SimulationClient{
 constructor(onResult,onError,WorkerClass=globalThis.Worker){this.worker=WorkerClass?new WorkerClass(new URL('./simulation-worker.js',import.meta.url),{type:'module'}):null;this.generation=0;this.elapsed=0;this.busy=false;this.pendingGame=null;this.onResult=onResult;this.onError=onError;
  if(this.worker){this.worker.onmessage=({data})=>{if(data.generation!==this.generation)return;this.busy=false;if(data.error){onError(data.error);return;}onResult(restoreViews(data));};this.worker.onerror=e=>{this.busy=false;onError(e.message||'Simulation worker failed');};}
 }
 reset(game){this.generation++;this.busy=false;this.elapsed=0;this.pendingGame=game;}
 // Only a display frame contributes wall time. A worker reply can immediately
 // claim ticks that came due while it was busy, without adding more time.
 takeElapsed(dt=0){
  this.elapsed=Math.min(.1,this.elapsed+dt);
  if(this.busy)return 0;
  const h=Math.floor((this.elapsed+1e-9)*60)/60;
  this.elapsed-=h;
  return h;
 }
 advance(dt,inputs,difficulty,includeGuest,checkpoint=false){if(!this.worker||this.busy)return false;this.busy=true;const message={generation:this.generation,dt,inputs,difficulty,includeGuest,checkpoint};if(this.pendingGame){message.game=this.pendingGame;this.pendingGame=null;}this.worker.postMessage(message);return true;}
 dispose(){this.worker?.terminate();this.worker=null;}
}
