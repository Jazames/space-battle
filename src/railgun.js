import {mountLayouts} from './ship-geometry.js';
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

// Keep the existing single-gun HUD and command interface pointed at the
// next available mount. The cursor advances only when a shot is emitted.
export function initializeBattery(ship){
 const layout=mountLayouts[ship.model];
 ship.batteryModel=ship.model;
 ship.nextGun=0;
 ship.gunSpacing=0;
 if(!layout||layout.length===1){ship.guns=undefined;ship.activeGun=undefined;return;}
 ship.activeGun=0;
 ship.guns=layout.map(()=>({gunAzimuth:0,gunElevation:0,gunDirection:[...ship.forward],
  gunError:0,railgunHeat:0,railgunOverheated:false,railgunRecoveryRemaining:0,cooldown:0}));
 selectGun(ship);
}
const aligned=g=>g.canReach!==false&&g.gunError<=.002;
export function selectGun(ship){
 const guns=ship.guns;
 let best=Infinity;
 for(let i=0;i<guns.length;i++){
  const index=(ship.nextGun+i)%guns.length,g=guns[index];
  const wait=g.railgunOverheated?g.railgunRecoveryRemaining:g.cooldown;
  const score=aligned(g)?wait:100+g.gunError;
  if(score<best){best=score;ship.activeGun=index;}
 }
 const gun=guns[ship.activeGun];
 Object.assign(ship,gun);
 ship.cooldown=Math.max(ship.gunSpacing,gun.cooldown);
}
export function advanceBattery(ship,dt){
 if(ship.batteryModel!==ship.model)initializeBattery(ship);
 if(!ship.guns){coolRailgun(ship,dt);return;}
 ship.gunSpacing=Math.max(0,ship.gunSpacing-dt);
 for(const gun of ship.guns){
  coolRailgun(gun,dt);
  gun.cooldown=Math.max(0,gun.cooldown-dt);
  if(gun.cooldown<1e-9)gun.cooldown=0;
 }
 if(ship.gunSpacing<1e-9)ship.gunSpacing=0;
}
export function cycleGun(ship){
 const period=.25+Math.max(0,100-ship.weapons)/100;
 const gun=ship.guns?.[ship.activeGun]??ship;
 heatRailgun(gun);
 gun.cooldown=period;
 if(!ship.guns)return;
 ship.nextGun=(ship.activeGun+1)%ship.guns.length;
 ship.gunSpacing=period/ship.guns.length;
 selectGun(ship);
}
export function railgunStatus(ship,{active=true,locked=false,projectileCount=0}={}){
 const heat=ship.railgunHeat||0,coolingSeconds=ship.railgunOverheated?(ship.railgunRecoveryRemaining??RAILGUN_OVERHEAT_SECONDS):heat/railgunCoolingRate(ship);
 let reason='ready',label=(heat>=80?'HOT · HEAT ':'READY · HEAT ')+Math.round(heat)+'%';
 if(!active||ship.hull<=0){reason='inactive';label='MATCH ENDED';}
 else if(locked){reason='countdown';label='WEAPONS LOCKED';}
 else if(ship.weapons<=0){reason='damaged';label='RAILGUN DISABLED';}
 else if(ship.blackout>0||(ship.crew?.[0]?.health??100)<=0){reason='pilot';label='PILOT UNAVAILABLE';}
 else if((ship.crew?.find(m=>m.name==='Gunner')?.health??100)<=0){reason='gunner';label='GUNNER DEAD';}
 else if((ship.damage?.powerAvailable??100)<=10){reason='power';label='INSUFFICIENT POWER';}
 else if(ship.guns&&!aligned(ship)){reason='alignment';label='NO MOUNT ALIGNED';}
 else if(ship.railgunOverheated){reason='heat';label='COOLING · '+coolingSeconds.toFixed(1)+'s · '+Math.round(heat)+'% → '+RAILGUN_RECOVERY_HEAT+'%';}
 else if(ship.cooldown>0){reason='cycling';label='CYCLING '+ship.cooldown.toFixed(1)+'s';}
 else if(projectileCount>=MAX_ACTIVE_PROJECTILES){reason='capacity';label='PROJECTILE LIMIT · WAIT';}
 if(ship.guns)label='G'+(ship.activeGun+1)+'/'+ship.guns.length+' · '+label;
 return {ready:reason==='ready',reason,label,heat,coolingSeconds};
}
