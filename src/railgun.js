import {MAX_ACTIVE_PROJECTILES} from './ballistics.js';
export const RAILGUN_HEAT_PER_SHOT=25,RAILGUN_COOLING=18.75,RAILGUN_RECOVERY_HEAT=0,RAILGUN_OVERHEAT_SECONDS=10;
export const railgunCoolingRate=()=>RAILGUN_COOLING;
export function coolRailgun(ship,dt){
 if(ship.railgunOverheated){
  ship.railgunRecoveryRemaining=Math.max(0,(ship.railgunRecoveryRemaining??RAILGUN_OVERHEAT_SECONDS)-dt);
  ship.railgunHeat=100*ship.railgunRecoveryRemaining/RAILGUN_OVERHEAT_SECONDS;
  if(ship.railgunRecoveryRemaining<=1e-9){ship.railgunOverheated=false;ship.railgunRecoveryRemaining=0;ship.railgunHeat=0;}
 }else ship.railgunHeat=Math.max(0,(ship.railgunHeat||0)-dt*railgunCoolingRate(ship));
}
export function heatRailgun(ship){
 ship.railgunHeat=(ship.railgunHeat||0)+RAILGUN_HEAT_PER_SHOT;
 if(ship.railgunHeat>100){ship.railgunHeat=100;ship.railgunOverheated=true;ship.railgunRecoveryRemaining=RAILGUN_OVERHEAT_SECONDS;}
}

export function railgunStatus(ship,{active=true,projectileCount=0}={}){
 const heat=ship.railgunHeat||0,coolingSeconds=ship.railgunOverheated?(ship.railgunRecoveryRemaining??RAILGUN_OVERHEAT_SECONDS):heat/railgunCoolingRate(ship);
 let reason='ready',label=(heat>=80?'HOT · HEAT ':'READY · HEAT ')+Math.round(heat)+'%';
 if(!active||ship.hull<=0){reason='inactive';label='MATCH ENDED';}
 else if(ship.weapons<=0){reason='damaged';label='RAILGUN DISABLED';}
 else if(ship.blackout>0||(ship.crew?.[0]?.health??100)<=0){reason='pilot';label='PILOT UNAVAILABLE';}
 else if((ship.crew?.find(m=>m.name==='Gunner')?.health??100)<=0){reason='gunner';label='GUNNER DEAD';}
 else if((ship.damage?.powerAvailable??100)<=10){reason='power';label='INSUFFICIENT POWER';}
 else if(ship.railgunOverheated){reason='heat';label='COOLING · '+coolingSeconds.toFixed(1)+'s · '+Math.round(heat)+'% → '+RAILGUN_RECOVERY_HEAT+'%';}
 else if(ship.cooldown>0){reason='cycling';label='CYCLING '+ship.cooldown.toFixed(1)+'s';}
 else if(projectileCount>=MAX_ACTIVE_PROJECTILES){reason='capacity';label='PROJECTILE LIMIT · WAIT';}
 return {ready:reason==='ready',reason,label,heat,coolingSeconds};
}
