import {add,scale,len,sub} from './flight.js';
import {missileThrust} from './missile-motor.js';

export function missileTracks(s){
 const gravity=s.own.gravity||[0,0,0];
 return (s.projectiles||[]).filter(p=>p.kind==='missile'&&p.owner!==s.own.id).map(p=>({
  ...p,firm:true,acceleration:p.burning&&p.forward?add(gravity,scale(p.forward,missileThrust(p.burnRemaining))):gravity
 }));
}

export function firstThreat(s){
 const range=p=>len(sub(p.position,s.own.position));
 const incoming=p=>s.missileWarnings?.some(w=>w.id===p.id);
 const nearest=missileTracks(s).filter(incoming).sort((a,b)=>range(a)-range(b))[0];
 if(nearest)return nearest;
 // An infrared bearing can orient the camera, but cannot supply a gun solution.
 return s.own.sensorSuite?.bearingContacts?.find(p=>p.kind==='missile'&&p.owner!==s.own.id&&incoming(p));
}

export function latestShooter(s){
 const flash=s.railgunAlerts?.findLast(a=>a.owner!==s.own.id&&s.time-a.observedAt<2);
 if(!flash)return null;
 const contact=(s.contacts||[s.contact]).find(c=>c?.id===flash.owner&&!c.destroyed&&c.firm);
 return contact||{position:flash.position};
}

export function updateAttackAlerts(s){
 const missile=s.status==='active'&&!!s.missileWarnings?.length;
 const rail=s.status==='active'&&s.railgunAlerts?.some(a=>s.time-a.observedAt<2);
 document.getElementById('missileWarning').hidden=!missile;
 document.getElementById('railgunWarning').hidden=!rail;
 const frame=document.getElementById('attackFrame');
 frame.className=missile?'missile':rail?'rail':'';
}
