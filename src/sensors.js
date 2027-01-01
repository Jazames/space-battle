import {projectileIndex} from './projectile-index.js';
import {captureProjectiles} from './projectile-history.js';
import {add,sub,scale,len} from './flight.js';
import {belowHorizon} from './dogfight.js';
import {fusionBurn,sensorCoverage,sensorSummary,sensorOperatingQuality} from './sensor-suite.js';
const C=299792458;
const copy=x=>JSON.parse(JSON.stringify(x));
// Store only the two observable combat conditions in the delayed history.
// A damaged sensor cluster matters when it leaves the opponent in a blind sector.
function combatCondition(ship,contact){
 const disabled=ship.weapons<=0||ship.engines<=0||ship.damage?.systems?.attitude<=0
  ||ship.damage?.powerAvailable<=10||ship.damage?.fusion?.state==='offline'&&!(ship.damage.chemical?.health>0&&ship.damage.chemical?.fuel>0);
 const blind=ship.sensorBlackout>0||ship.sensors<=0||
  (!!contact?.position&&!contact.plumeVisible&&sensorCoverage(ship,contact.position,contact).capacity===0);
 return {disabled,blind};
}
export function recordHistory(g){
 if(g.history?.length&&g.time-g.history.at(-1).time<.05)return;
 g.history??=[];
 g.history.push({time:g.time,ships:g.ships.map(s=>({id:s.id,...combatCondition(s,g.tracks?.[s.id]),position:[...s.position],velocity:[...s.velocity],acceleration:[...(s.acceleration||[0,0,0])],properAcceleration:[...(s.properAcceleration||[0,0,0])],forward:[...s.forward],up:[...s.up],centerOfMass:s.centerOfMass?[...s.centerOfMass]:[0,0,0],hull:s.hull,thrust:s.engineThrust??s.thrust,driveMode:s.driveMode,lastShot:s.lastShot&&{...s.lastShot},guns:(s.guns??[s]).map(({gunAzimuth,gunElevation})=>({gunAzimuth,gunElevation})),railgunEmittingUntil:s.railgunEmittingUntil,heat:s.damage?.heat||0,emittingUntil:s.emittingUntil}))});
 while(g.history.length>(g.heist?400:3601))g.history.shift();
}
function observation(g,id,time){
 if(time<g.history[0].time)return null;
 let lo=0,hi=g.history.length-1;
 while(lo<hi){const m=Math.ceil((lo+hi)/2);if(g.history[m].time<=time)lo=m;else hi=m-1;}
 const a=g.history[lo],b=g.history[Math.min(lo+1,g.history.length-1)],s=a.ships.find(s=>s.id===id),t=b.ships.find(s=>s.id===id),f=b.time>a.time?(time-a.time)/(b.time-a.time):0;
 const result=copy(s);for(const key of ['position','velocity'])result[key]=s[key].map((v,i)=>v+(t[key][i]-v)*f);return result;
}
// Both pilots know the planned approach, but get no target updates through
// the body. Keep the contact off the HUD until the first clear sensor sample.
export function maskTrack(g,own,target,tr){
 if(!belowHorizon(g,own.position,target.position))return false;
 tr.acquisitionEvidence??=tr.firm?1:0;
 tr.hidden=true;
 tr.firm=tr.rangeKnown=tr.plumeVisible=false;
 return true;
}
export function updateSensors(g,dt){
 for(const own of g.ships){
  const formation=g.heist||g.school;
  const targets=g.rivals?g.ships.filter(s=>s!==own):formation&&own.id==='player'?g.ships.slice(1):[g.ships.find(s=>s.id!==own.id)];
  for(const target of targets){
  const tr=g.rivals?g.rivals[own.id][target.id]:formation&&own.id==='player'?formation.contacts[target.id]:g.tracks[own.id];
  if(tr.destroyed||own.behindSedna||target.behindSedna)continue;
  // After the explosion ends, the match can confirm the result even if
  // onboard instruments never recover. Do not send a fresh sensor reading.
  const notice=g.matchNotices?.[target.id];
  if(notice&&signalArrived(g.time,own.position,notice)){
   tr.destroyed=true;tr.destroyedObservedAt=g.time;tr.firm=false;tr.thrust=0;
   continue;
  }
  if(maskTrack(g,own,target,tr))continue;
  // A bright, received destruction flash identifies the already-known target
  // without waiting to reacquire a quiet wreck after the EMP reboot.
  const destruction=(g.effects||[]).find(e=>e.destroyedShip===target.id&&g.time-e.time<e.duration&&signalArrived(g.time,own.position,e)&&sensorCoverage(own,e.position,{explosion:true}).instruments.some(i=>i.band.startsWith('visible')||i.band.endsWith('-ir')||i.band==='x-ray'||i.band==='gamma'));
  if(destruction){tr.destroyed=true;tr.destroyedObservedAt=g.time;tr.hull=0;tr.thrust=0;continue;}
  if(own.destroyed||own.hull<=0){tr.firm=false;tr.rangeKnown=false;tr.plumeVisible=false;continue;}
  const lightDelay=len(sub(tr.position,own.position))/C,seenTime=Math.min(g.time-lightDelay,g.history.at(-1).time),delay=g.time-seenTime,seen=observation(g,target.id,seenTime);
  const suiteSummary=sensorSummary(own);own.sensorSuite.capacity=suiteSummary.capacity;
  own.sensorSuite.spectralEvents=(g.effects||[]).filter(e=>signalArrived(g.time,own.position,e)).map(e=>({type:e.type,time:e.time,bands:sensorCoverage(own,e.position,{explosion:e.type==='nuclear',thrust:e.type==='core-ejection'?30:0,emitting:true}).instruments.map(i=>i.band)})).filter(e=>e.bands.length);
  const signature=seen?{thrust:seen.thrust,driveMode:seen.driveMode,heat:seen.heat,emitting:seen.emittingUntil>=seenTime,railgunEmitting:seen.railgunEmittingUntil>=seenTime}:{};
  const coverage=seen?sensorCoverage(own,seen.position,signature):null;
  const available=coverage?.quality>0&&coverage.capacity>0;
  const plume=available&&fusionBurn(signature);
  tr.plumeVisible=plume;
  const telescopeOperational=own.sensorSuite.clusters.some(c=>c.instruments.some(i=>!['radio','microwave','triangulation','radar','lidar'].includes(i.band)&&sensorOperatingQuality(own,i)>0));
  const continuing=tr.firm&&telescopeOperational;
  const distance=seen?len(sub(seen.position,own.position)):Infinity;
  const strength=signature.thrust>0?8:(signature.emitting||signature.railgunEmitting)?4:1+(signature.heat||0)/25;
  // A prior confirmed track supplies continuity, while reacquisition integrates actual received evidence.
  tr.acquisitionEvidence??=tr.firm?1:0;
  tr.acquisitionEvidence=plume?1:Math.max(0,Math.min(1,tr.acquisitionEvidence+(continuing?0:available?dt*coverage.quality*strength/(1+(distance/40000)**2):-dt*.8)));
  const acquire=seen&&tr.acquisitionEvidence>=.6;
  const ready=plume||available&&coverage.instruments.some(i=>(g.rivals&&i.lastSample===g.time)||g.time-i.lastSample>=i.cadence/Math.max(.1,sensorOperatingQuality(own,i)));
  if(ready&&acquire){
   if(tr.hidden&&g.scenario==='dogfight')delete tr.hidden;
   for(const i of coverage.instruments)if(g.time-i.lastSample>=i.cadence/Math.max(.1,sensorOperatingQuality(own,i)))i.lastSample=g.time;
   tr.bearing=sub(seen.position,own.position).map(v=>v/(len(sub(seen.position,own.position))||1));tr.rangeKnown=coverage.ranging;
   tr.evidence=coverage.instruments.map(i=>i.band);tr.quality=coverage.quality;
   // Seeing a destroyed hull does not require a surviving ranging instrument.
   if(seen.hull<=0&&(coverage.ranging||coverage.instruments.some(i=>i.band.startsWith('visible')||i.band.endsWith('-ir')))){tr.destroyed=true;tr.destroyedObservedAt=g.time;tr.hull=0;tr.thrust=0;tr.firm=true;}

   if(!coverage.ranging){
    const previousRange=len(sub(tr.position,own.position));tr.position=add(own.position,scale(tr.bearing,previousRange));
    tr.firm=true;tr.rangeEstimated=true;tr.estimateAge=Math.max(0,g.time-tr.time);tr.uncertainty=Math.max(tr.uncertainty||1,previousRange*.1)+dt*100;continue;
   }
   tr.observed=seen;tr.disabled=seen.disabled;tr.blind=seen.blind;tr.time=seenTime;tr.firm=true;tr.rangeEstimated=false;
   tr.position=add(seen.position,add(scale(seen.velocity,delay),scale(seen.acceleration,.5*delay*delay)));
   tr.velocity=add(seen.velocity,scale(seen.acceleration,delay));tr.acceleration=[...seen.acceleration];tr.forward=[...seen.forward];tr.up=[...seen.up];tr.centerOfMass=[...(seen.centerOfMass||[0,0,0])];tr.hull=seen.hull;tr.thrust=seen.thrust;if(seen.hull<=0){tr.destroyed=true;tr.destroyedObservedAt=g.time;tr.thrust=0;}
   tr.uncertainty=Math.max(1,distance*coverage.angularError)+(15*delay*delay)/Math.max(.01,coverage.quality);tr.estimateAge=delay;
  }else{
   if(continuing||(available&&acquire)){tr.rangeKnown=available?tr.rangeKnown:false;tr.uncertainty=(tr.uncertainty||1)+dt*(3+30*Math.max(0,g.time-tr.time));tr.estimateAge=Math.max(0,g.time-tr.time);tr.position=add(tr.position,add(scale(tr.velocity,dt),scale(tr.acceleration,.5*dt*dt)));tr.velocity=add(tr.velocity,scale(tr.acceleration,dt));continue;}
   tr.firm=false;tr.rangeKnown=false;const age=Math.max(0,g.time-tr.time);tr.estimateAge=age;
   const r=len(tr.position),gravity=scale(tr.position,-g.environment.mu/r**3);
   const proper=tr.observed?.properAcceleration||[0,0,0];tr.acceleration=add(gravity,proper);
   tr.position=add(tr.position,add(scale(tr.velocity,dt),scale(tr.acceleration,.5*dt*dt)));tr.velocity=add(tr.velocity,scale(tr.acceleration,dt));
   tr.uncertainty=1+3*age+15*age*age;
  }
  }
 }
}


export function signalArrived(now,observer,signal){return now-signal.time>=len(sub(signal.emissionPosition||signal.position,observer))/C;}
function separation(a,b){
 return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
}
function projectileHorizon(ships,projectiles){
 let horizon=.1;
 if(!ships.length||!projectiles.length)return horizon;
 // A near pass can expose thousands of individual shards. Bound all
 // observers by a sphere so most shards need just one distance check.
 const origin=ships[0].position;
 let observerRadius=0;
 for(const s of ships)observerRadius=Math.max(observerRadius,separation(origin,s.position));
 for(const p of projectiles){
  const radius=p.cloudRadius||0;
  const bound=observerRadius+separation(origin,p.position)+radius;
  // Keep a metre of slack at the cutoff. Only exact distances can
  // extend the history, since retaining extra frames affects tracking.
  if(bound+1<(horizon-.05)*C)continue;
  for(const s of ships){
   horizon=Math.max(horizon,(separation(s.position,p.position)+radius)/C+.05);
   if(horizon>=2)return 2;
  }
 }
 return horizon;
}
export function recordProjectiles(g){
 const history=g.projectileHistory??=[],projectiles=captureProjectiles(g);
 history.push({time:g.time,projectiles});
 const horizon=projectileHorizon(g.ships,projectiles);
 while(history.length>2&&history[1].time<g.time-horizon)history.shift();
}

// Delayed observations can revisit a frame. Index it only on demand,
// outside the game state so checkpoints never carry the lookup tables.
const historyIndices=new WeakMap();
function sampleById(frame,id){
 let index=historyIndices.get(frame);
 if(!index){
  index=new Map();
  for(const p of frame.projectiles)index.set(p.id,p);
  historyIndices.set(frame,index);
 }
 return index.get(id);
}
export function observedProjectiles(g,own,displayOnly=false,missileWarnings){
 const ownRounds=[];
 for(const c of projectileIndex(g.projectiles).batches){
  if(c.shards[0].owner!==own.id)continue;
  for(const p of displayOnly?c.visible:c.shards)ownRounds.push(p);
 }
 if(own.sensors<=0||own.sensorBlackout>0){if(own.sensorSuite){own.sensorSuite.bearingContacts=[];own.sensorSuite.activeTracks=0;}return ownRounds;}
 const history=g.projectileHistory||[],candidates=new Map();
 for(let i=history.length-1;i>=0;i--)for(const p of history[i].projectiles)if(p.owner!==own.id&&!candidates.has(p.id))candidates.set(p.id,p);
 const seen=[],used=new Map(),bearingContacts=[];
 const priority=own.sensorSuite?.priority;
 if(priority==='selected'||priority==='ships')for(const c of own.sensorSuite?.clusters||[])for(const i of c.instruments)used.set(i.id,1);
 const rank=p=>priority==='debris'?((p.kind==='fragment'||p.kind==='fragment-cloud')?0:1):priority==='missiles'?(p.kind==='missile'?0:1):0;
 const available=(own.sensorSuite?.clusters||[]).flatMap(c=>c.instruments).filter(i=>i.ranging||i.band.startsWith('visible')||i.band.endsWith('-ir'));
 const capacities=new Map(available.map(i=>[i.id,Math.floor(i.capacity*sensorOperatingQuality(own,i))]));
 let remaining=available.filter(i=>(used.get(i.id)||0)<capacities.get(i.id));
 const ordered=[...candidates.values()].map(p=>({p,rank:rank(p),distance:Math.hypot(p.position[0]-own.position[0],p.position[1]-own.position[1],p.position[2]-own.position[2])})).sort((a,b)=>a.rank-b.rank||a.distance-b.distance);
 for(const {p:candidate,distance} of ordered){
  if(!remaining.length)break;
  const time=g.time-distance/C;let lo=0,hi=history.length-1;
  if(!history.length||history[0].time>time)continue;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(history[mid].time<=time)lo=mid;else hi=mid-1;}
  const frame=history[lo],p=sampleById(frame,candidate.id);
  if(!p||!signalArrived(g.time,own.position,{time:frame.time,position:p.position}))continue;
  if(belowHorizon(g,own.position,p.position))continue;
  const coverage=sensorCoverage(own,p.position,{thrust:p.kind==='missile'&&p.burning?1:0,driveMode:'chemical'},remaining);
  const camera=coverage.instruments.find(i=>(i.band.startsWith('visible')||i.band.endsWith('-ir'))&&(used.get(i.id)||0)<Math.floor(i.capacity*sensorOperatingQuality(own,i)));
  if(camera){used.set(camera.id,(used.get(camera.id)||0)+1);const direction=sub(p.position,own.position),distance=len(direction)||1;bearingContacts.push({id:p.id,kind:p.kind,owner:p.owner,bearing:scale(direction,1/distance),observationTime:frame.time,instrument:camera.id,quality:sensorOperatingQuality(own,camera)});}
  if(camera)remaining=remaining.filter(i=>(used.get(i.id)||0)<capacities.get(i.id));
  const channel=coverage.ranging&&coverage.instruments.find(i=>i.ranging&&(used.get(i.id)||0)<Math.floor(i.capacity*sensorOperatingQuality(own,i)));
  // Only a received measurement can trip the alarm. Keep the missile's
  // intended target in simulation history, out of other pilots' tracks.
  if((channel||camera)&&p.kind==='missile'&&(p.targetId==null||p.targetId===own.id)){
   missileWarnings?.push({id:p.id,bearingOnly:!channel});
  }
  if(!channel)continue;
  used.set(channel.id,(used.get(channel.id)||0)+1);
  remaining=remaining.filter(i=>(used.get(i.id)||0)<capacities.get(i.id));
  for(const sample of p.samples||[p]){
   const reading={...sample,cloudRadius:p.cloudRadius||0,sensorBand:channel.band,rangeKnown:coverage.ranging,position:add(sample.position,scale(sample.velocity,g.time-frame.time)),observationTime:frame.time,estimated:true};
   if(sample.kind==='missile')delete reading.targetId;
   seen.push(reading);
  }
 }
 if(own.sensorSuite){own.sensorSuite.bearingContacts=bearingContacts;own.sensorSuite.activeTracks=new Set([...seen,...bearingContacts].map(p=>p.id)).size+(g.tracks?.[own.id]?.firm?1:0);}
 return [...ownRounds,...seen];
}
