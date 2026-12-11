const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
export function aiObservation(ship,track,time,projectiles=[]){const own={};for(const key of ['id','centerOfMass','gravityContext','orbitMu','position','velocity','gravity','forward','up','gunDirection','gunAzimuth','gunElevation','strain','blackout','hull','weapons','cooldown','missileCooldown','ammo','damage','crew','railgunHeat','railgunOverheated','railgunRecoveryRemaining'])own[key]=copy(ship[key]);return {own,track:copy(track),time,projectiles:projectiles.filter(p=>p.owner!==ship.id).map(p=>Object.fromEntries(['id','kind','owner','position','velocity','observationTime','cloudRadius'].filter(k=>p[k]!==undefined).map(k=>[k,copy(p[k])])))};}
export function explainAI(observation,command){const {own,track,time}=observation;return {time,observationTime:track.time,age:Math.max(0,time-track.time),firm:track.firm,uncertainty:track.uncertainty,position:track.position,velocity:track.velocity,aim:command.aimDirection,reason:!track.firm?'Holding fire: uncertain track':own.blackout>0?'Pilot recovering':own.cooldown>0?'Reloading':command.fire?'Firing on sensor solution':'Traversing toward sensor solution'};}



