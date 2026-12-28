export const RAILGUN_SPEED=8000;

// The HUD reports diameter. Only the post-breakup flight spreads fragments.
export function playerDispersion(requested,range,delay){
 const travel=Math.max(0,range-RAILGUN_SPEED*delay);
 return Math.min(.12,Math.max(requested,Math.atan2(50,travel)));
}
export function footprintDiameter(range,shot){
 return Math.round(2*Math.max(0,range-RAILGUN_SPEED*shot.delay)*Math.tan(shot.dispersion));
}
export function formatDispersion(angle){
 const mrad=angle*1000;
 return (mrad<1?Number(mrad.toPrecision(3)):mrad.toFixed(1))+' mrad';
}

export const FRAGMENT_COUNTS=Object.freeze({fine:1536,medium:512,large:30});
export const MAX_ACTIVE_PROJECTILES=32768;

// Reserve delayed rounds at their eventual shard count, so a long fuse cannot
// queue unbounded fragmentation behind the live-projectile budget.
export function projectileLoad(projectiles){let count=0;for(const p of projectiles)count+=p.kind==='round'?Math.max(1,p.fragmentCount||1):1;return count;}
