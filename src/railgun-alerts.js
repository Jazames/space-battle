import {sensorCoverage} from './sensor-suite.js';
import {signalArrived} from './sensors.js';
import {belowHorizon} from './dogfight.js';
import {RAILGUN_SPEED} from './ballistics.js';
import {len,sub} from './flight.js';
export function observeRailgunAlerts(g,own){
 own.railgunAlerts??=[];own.railgunSeen??={};
 for(const [id,time] of Object.entries(own.railgunSeen))if(g.time-time>180)delete own.railgunSeen[id];
 for(const pulse of g.weaponSignals||[]){
  if(pulse.owner===own.id||g.time-pulse.time>35||own.railgunSeen[pulse.id]!==undefined||!signalArrived(g.time,own.position,pulse))continue;
  own.railgunSeen[pulse.id]=g.time;
  if(belowHorizon(g,own.position,pulse.position))continue;
  // Only the received pulse and the observer's measured track are used here.
  const coverage=sensorCoverage(own,pulse.position,{railgunEmitting:true});
  if(!coverage.instruments.some(i=>i.band==='triangulation'))continue;
  const age=g.time-pulse.time,range=len(sub(pulse.position,own.position));
  if(age>5)continue;
  own.railgunAlerts.push({id:pulse.id,owner:pulse.owner,position:[...pulse.position],observedAt:g.time,firedAt:pulse.time,arrivalAt:pulse.time+range/RAILGUN_SPEED,estimated:true});
 }
 own.railgunAlerts=own.railgunAlerts.filter(a=>g.time<Math.max(a.arrivalAt+2,a.observedAt+2));
}
