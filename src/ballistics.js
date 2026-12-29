export const RAILGUN_SPEED=8000;

// Dispersion is the diameter at the intercept. All patterns use the same
// cone half-angle, so each extra metre of width requires an earlier breakup.
export const FRAGMENT_ANGLE=.12;
export const MIN_DISPERSION=100;
export const DEFAULT_DISPERSION=300;
const widthPerMetre=2*Math.tan(FRAGMENT_ANGLE);
export function maximumDiameter(range){
 return Math.max(0,range)*widthPerMetre;
}
export function shotPattern(range,diameter){
 const travel=Math.max(0,diameter)/widthPerMetre;
 return {dispersion:FRAGMENT_ANGLE,delay:Math.max(0,range-travel)/RAILGUN_SPEED};
}
export function playerShot(range,diameter,size){
 return {size,...shotPattern(range,Math.max(MIN_DISPERSION,diameter))};
}
export function footprintDiameter(range,shot){
 return 2*Math.max(0,range-RAILGUN_SPEED*shot.delay)*Math.tan(shot.dispersion);
}

export const FRAGMENT_COUNTS=Object.freeze({fine:1536,medium:512,large:30});
export const MAX_ACTIVE_PROJECTILES=327_680;

// Reserve delayed rounds at their eventual shard count, so a long fuse cannot
// queue unbounded fragmentation behind the live-projectile budget.
export function projectileLoad(projectiles){let count=0;for(const p of projectiles)count+=p.kind==='round'?Math.max(1,p.fragmentCount||1):1;return count;}
