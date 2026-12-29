import {STANDARD_GRAVITY} from './crew.js';

export const MISSILE_BURN_SECONDS=300;
export const MISSILE_MAX_ACCELERATION=30*STANDARD_GRAVITY;
const launchAcceleration=20*STANDARD_GRAVITY;

// Constant thrust and mass flow. A 3:2 wet-to-dry mass ratio gives 20 g
// at launch and 30 g at burnout. Express mass in seconds of propellant flow.
const dry=MISSILE_BURN_SECONDS*launchAcceleration/(MISSILE_MAX_ACCELERATION-launchAcceleration);
const exhaustSpeed=dry*MISSILE_MAX_ACCELERATION;
export const missileMassRatio=(remaining=MISSILE_BURN_SECONDS)=>1+remaining/dry;
export const missileThrust=remaining=>MISSILE_MAX_ACCELERATION/missileMassRatio(remaining);

// Integrals of thrust / mass for a straight burn. log1p keeps the impulse
// accurate even when a railgun fuse splits a physics tick into tiny steps.
export function missileSpeedGain(seconds,remaining=MISSILE_BURN_SECONDS){
 return -exhaustSpeed*Math.log1p(-Math.min(seconds,remaining)/(dry+remaining));
}
export function missileReach(seconds,remaining=MISSILE_BURN_SECONDS){
 const burn=Math.min(seconds,remaining);
 return exhaustSpeed*burn+(seconds-dry-remaining)*missileSpeedGain(burn,remaining);
}
