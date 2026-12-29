import {propagateOrbit} from './orbital.js';

const approach=250000;

// The local +Y axis passes through the meeting point. Rotating the same
// inbound circular arc around this axis gives all pilots equal flight time.
export function encounterOrbits(environment,count,rotate){
 const {mu,radius,altitudeKm,gravityContext}=environment;
 const r=radius+altitudeKm*1000,speed=Math.sqrt(mu/r);
 // Two pilots span a 500 km chord. For a larger group, each pilot's
 // 250 km chord ends at the meeting point on the orbital sphere.
 const arc=count===2?Math.asin(approach/r):2*Math.asin(approach/(2*r));
 const along=Math.cos(arc),across=Math.sin(arc),time=r*arc/speed;
 const meeting=rotate([0,r,0]);
 const starts=Array.from({length:count},(_,i)=>{
  const angle=i*2*Math.PI/count;
  const x=Math.cos(angle),z=Math.sin(angle);
  const position=rotate([r*across*x,r*along,r*across*z]);
  let velocity=rotate([-speed*along*x,speed*across,-speed*along*z]);
  // The Moon and Galilean moons also feel their parent's differential
  // gravity. Correct the launch velocity for that drift at the same ETA.
  if(gravityContext)for(let pass=0;pass<6;pass++){
   const end=propagateOrbit(position,velocity,time,mu,undefined,gravityContext).position;
   const miss=meeting.map((v,j)=>v-end[j]);
   if(Math.hypot(...miss)<.001)break;
   velocity=velocity.map((v,j)=>v+miss[j]/time);
  }
  return {position,velocity};
 });
 return {starts,meeting};
}
