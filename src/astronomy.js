import {axisOrientation,lockedOrientation} from './celestial-geometry.js';
// Astronomy Engine: https://github.com/cosinekitty/astronomy (MIT, vendored).
// Body constants: https://ssd.jpl.nasa.gov/sats/phys_par/ and planets/phys_par.html.
// Visual ephemerides advance once per simulation second. Combat uses central-body
// gravity with moving Earth/Jupiter differential perturbations at moon locations; oblateness is omitted.
import { AstroTime, HelioVector, GeoMoon, JupiterMoons, RotationAxis } from '../vendor/astronomy.js';
const AU=149597870700;
// UTC -> TT with post-2017 TAI-UTC = 37 seconds held fixed. Future leap
// seconds are unknown; do not treat JavaScript UTC as modeled future UT1.
export function utcToAstroTime(date) {
 const ms=date instanceof Date?date.getTime():new Date(date).getTime();
 if(!Number.isFinite(ms)) throw new RangeError('Invalid UTC epoch');
 return AstroTime.FromTerrestrialTime((ms-Date.UTC(2000,0,1,12))/86400000+69.184/86400);
}
// Mean spherical radii (m) and standard gravitational parameters (m³/s²).
export const BODIES={
 Mercury:{radius:2439400,mu:2.203186855e13,color:'#a49b91'},
 Venus:{radius:6051800,mu:3.24858592e14,color:'#d8bc83'},
 Earth:{radius:6371008.4,mu:3.986004418e14,color:'#3c75c0'},
 Moon:{radius:1737400,mu:4.902800e12,color:'#b7b5b0'},
 Mars:{radius:3389500,mu:4.2828375816e13,color:'#bb7152'},
 Jupiter:{radius:69911000,mu:1.26686534e17,color:'#c5a786'},
 Saturn:{radius:58232000,mu:3.7931187e16,color:'#d8c898',rings:{inner:74500000,outer:140220000}},
 Uranus:{radius:25362000,mu:5.793939e15,color:'#9edbdd'},
 Neptune:{radius:24622000,mu:6.836529e15,color:'#416bcb'},
 Io:{radius:1821600,mu:5.959916e12,color:'#d8c576'},
 Europa:{radius:1560800,mu:3.202739e12,color:'#c5b9a7'},
 Ganymede:{radius:2634100,mu:9.887834e12,color:'#9a9288'},
 Callisto:{radius:2410300,mu:7.179289e12,color:'#6f6963'}
};
const vec=v=>[v.x*AU,v.y*AU,v.z*AU];
export function createEnvironment(options={},elapsedSeconds=0) {
 const settings={date:'2100-03-14',body:'Europa',altitudeKm:500,phaseDeg:0,inclinationDeg:0,...options};
 if(!BODIES[settings.body]) throw new RangeError('Unknown orbit body');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(settings.date)) throw new RangeError('Date must be YYYY-MM-DD');
 const epoch=new Date(`${settings.date}T00:00:00.000Z`);
 if(!Number.isFinite(epoch.getTime())||epoch.toISOString().slice(0,10)!==settings.date) throw new RangeError('Invalid UTC date');
 if(epoch.getUTCFullYear()<2026||epoch.getUTCFullYear()>2326) throw new RangeError('Supported years: 2026 through 2326');
 for(const field of ['altitudeKm','phaseDeg','inclinationDeg']) if(!Number.isFinite(settings[field])) throw new RangeError(`${field} must be finite`);
 if(settings.altitudeKm<100||settings.altitudeKm>100000) throw new RangeError('Altitude must be between 100 and 100000 km');
 if(settings.inclinationDeg<0||settings.inclinationDeg>180) throw new RangeError('Inclination must be between 0 and 180 degrees');
 if(settings.phaseDeg<0||settings.phaseDeg>360) throw new RangeError('Phase must be between 0 and 360 degrees');
 const moonAxis={Io:421700000,Europa:671034000,Ganymede:1070412000,Callisto:1882709000};
 if(moonAxis[settings.body]) {
   const b=BODIES[settings.body],hill=moonAxis[settings.body]*Math.cbrt(b.mu/(3*BODIES.Jupiter.mu));
   if(b.radius+settings.altitudeKm*1000>.4*hill) throw new RangeError('Moon orbit must stay below 40% of its Hill radius');
 }
 if(!Number.isFinite(elapsedSeconds)) throw new RangeError('Elapsed seconds must be finite');
 const currentEpoch=new Date(epoch.getTime()+elapsedSeconds*1000);
 const astroTime=utcToAstroTime(currentEpoch);
 const positions={};
 for(const name of ['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']) positions[name]=vec(HelioVector(name,astroTime));
 // GeoMoon returns geocentric EQJ metres after AU conversion, so adding
 // Earth's heliocentric EQJ position preserves the shared inertial frame.
 const lunarVector=vec(GeoMoon(astroTime));
 positions.Moon=lunarVector.map((v,i)=>v+positions.Earth[i]);
 if(settings.body==='Moon'){
  const separation=Math.hypot(...lunarVector);
  const hill=separation*Math.cbrt(BODIES.Moon.mu/(3*BODIES.Earth.mu));
  if(BODIES.Moon.radius+settings.altitudeKm*1000>.4*hill)throw new RangeError('Moon orbit must stay below 40% of its Hill radius');
 }
 const moons=JupiterMoons(astroTime);
 for(const name of ['Io','Europa','Ganymede','Callisto']) positions[name]=vec(moons[name.toLowerCase()]).map((v,i)=>v+positions.Jupiter[i]);
 const orientations={};
 for(const name of ['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Moon','Sun']) orientations[name]=axisOrientation(RotationAxis(name,astroTime));
 for(const name of ['Io','Europa','Ganymede','Callisto']) orientations[name]=lockedOrientation(positions[name],positions.Jupiter,orientations.Jupiter.y);
 const origin=positions[settings.body],sun=origin.map(v=>-v),distance=Math.hypot(...sun);
 const celestialBodies=Object.entries(BODIES).map(([name,data])=>({id:name,name,...data,orientation:orientations[name],position:positions[name].map((v,i)=>v-origin[i])}));
 celestialBodies.push({id:'Sun',name:'Sun',radius:695700000,color:'#fff5cc',orientation:orientations.Sun,position:sun});
 const parent= settings.body==='Moon'?'Earth':['Io','Europa','Ganymede','Callisto'].includes(settings.body)?'Jupiter':null;
 const gravityContext=parent?{body:settings.body,parentMu:BODIES[parent].mu,tt:astroTime.tt}:null;
 return {...settings,gravityContext,epoch:epoch.toISOString(),currentEpoch:currentEpoch.toISOString(),frame:'body-centered EQJ',...BODIES[settings.body],celestialBodies,sunDirection:sun.map(v=>v/distance),ephemeris:'Astronomy Engine; positions updated once per simulation second'};
}






