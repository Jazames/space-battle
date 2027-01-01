import {propagateOrbit} from './orbital.js';
import {BODIES,galileanAltitudeLimitKm,LOW_DOGFIGHT_ORBITS_KM} from './astronomy.js';
import {DOGFIGHT_PASS_SECONDS} from './dogfight.js';

const approach=250000;

// Find the closest allowed circular orbit to a 300 s half-chord approach.
// The velocity correction below handles bodies where that orbit is impossible.
export function dogfightAltitudeKm(body='Europa'){
 if(!Object.hasOwn(BODIES,body))throw new RangeError('Unknown orbit body');
 if(Object.hasOwn(LOW_DOGFIGHT_ORBITS_KM,body))return LOW_DOGFIGHT_ORBITS_KM[body];
 const {radius,mu}=BODIES[body];
 let low=100,high=Math.min(100000,galileanAltitudeLimitKm(body));
 for(let i=0;i<42;i++){
  const mid=(low+high)/2,r=radius+mid*1000;
  const seconds=r*Math.asin(approach/r)/Math.sqrt(mu/r);
  if(seconds<DOGFIGHT_PASS_SECONDS)low=mid;
  else high=mid;
 }
 return Math.round((low+high)*500)/1000;
}

// The local +Y axis passes through the meeting point. Rotating the same
// inbound path around this axis gives all pilots equal flight time.
export function encounterOrbits(environment,count,rotate,passSeconds){
 const {mu,radius,altitudeKm,gravityContext}=environment;
 const r=radius+altitudeKm*1000;
 // Two ships span a 500 km chord. Larger groups start 250 km from the crossing.
 const arc=count===2?Math.asin(approach/r):2*Math.asin(approach/(2*r));
 const along=Math.cos(arc),across=Math.sin(arc);
 const time=passSeconds??r*arc/Math.sqrt(mu/r),speed=r*arc/time;
 const meeting=rotate([0,r,0]);
 const starts=Array.from({length:count},(_,i)=>{
  const angle=i*2*Math.PI/count;
  const x=Math.cos(angle),z=Math.sin(angle);
  const position=rotate([r*across*x,r*along,r*across*z]);
  let velocity=rotate([-speed*along*x,speed*across,-speed*along*z]);
  // Correct for noncircular motion and lunar tides using the flight integrator.
  if(passSeconds||gravityContext)for(let pass=0;pass<8;pass++){
   const end=propagateOrbit(position,velocity,time,mu,undefined,gravityContext).position;
   const miss=meeting.map((v,j)=>v-end[j]);
   if(Math.hypot(...miss)<.001)break;
   velocity=velocity.map((v,j)=>v+miss[j]/time);
  }
  return {position,velocity};
 });
 return {starts,meeting};
}
