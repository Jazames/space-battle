import {axisOrientation,lockedOrientation} from './celestial-geometry.js';
import {states as sednaStates} from './sedna-states.js';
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
 // Herschel diameter 995 ± 80 km (https://arxiv.org/abs/1204.0899).
 // Horizons gives no GM. Assume a bulk density of 2,000 kg/m³ for local flight.
 Sedna:{radius:497500,mu:6.67430e-11*4*Math.PI/3*497500**3*2000,color:'#ad5844'},
 Io:{radius:1821600,mu:5.959916e12,color:'#d8c576'},
 Europa:{radius:1560800,mu:3.202739e12,color:'#c5b9a7'},
 Ganymede:{radius:2634100,mu:9.887834e12,color:'#9a9288'},
 Callisto:{radius:2410300,mu:7.179289e12,color:'#6f6963'}
};
const moonAxis={Io:421700000,Europa:671034000,Ganymede:1070412000,Callisto:1882709000};
// Low dogfight starts allow a 500 km sight line to pass behind the body.
export const LOW_DOGFIGHT_ORBITS_KM=Object.freeze({Io:8,Ganymede:6,Sedna:50});
export function minimumAltitudeKm(body,dogfight){
 return dogfight&&Object.hasOwn(LOW_DOGFIGHT_ORBITS_KM,body)?LOW_DOGFIGHT_ORBITS_KM[body]:100;
}
export function galileanAltitudeLimitKm(body){
 if(!moonAxis[body])return Infinity;
 const b=BODIES[body],hill=moonAxis[body]*Math.cbrt(b.mu/(3*BODIES.Jupiter.mu));
 return (.4*hill-b.radius)/1000;
}
const vec=v=>[v.x*AU,v.y*AU,v.z*AU];
function sednaPosition(tt){
 // TT approximates Horizons TDB to within 2 ms. Interpolate the heliocentric
 // state with cubic Hermite polynomials, scaling m/s tangents to one interval.
 const sample=(tt-(2460310.5-2451545))/10;
 const i=Math.floor(sample),t=sample-i,u=1-t;
 const a=sednaStates[i],b=sednaStates[i+1];
 if(!a||!b)throw new RangeError('Date outside Sedna ephemeris');
 return [0,1,2].map(k=>a[k]+t*t*(1+2*u)*(b[k]-a[k])
  +10*86400*t*u*(u*a[k+3]-t*b[k+3]));
}
export function createEnvironment(options={},elapsedSeconds=0) {
 const settings={date:'2100-03-14',body:'Europa',altitudeKm:500,phaseDeg:0,inclinationDeg:0,...options};
 if(!BODIES[settings.body]) throw new RangeError('Unknown orbit body');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(settings.date)) throw new RangeError('Date must be YYYY-MM-DD');
 const epoch=new Date(`${settings.date}T00:00:00.000Z`);
 if(!Number.isFinite(epoch.getTime())||epoch.toISOString().slice(0,10)!==settings.date) throw new RangeError('Invalid UTC date');
 if(epoch.getUTCFullYear()<2026||epoch.getUTCFullYear()>2326) throw new RangeError('Supported years: 2026 through 2326');
 for(const field of ['altitudeKm','phaseDeg','inclinationDeg']) if(!Number.isFinite(settings[field])) throw new RangeError(`${field} must be finite`);
 const minimum=minimumAltitudeKm(settings.body,settings.dogfight);
 if(settings.altitudeKm<minimum||settings.altitudeKm>100000)throw new RangeError(`Altitude must be between ${minimum} and 100000 km`);
 if(settings.inclinationDeg<0||settings.inclinationDeg>180) throw new RangeError('Inclination must be between 0 and 180 degrees');
 if(settings.phaseDeg<0||settings.phaseDeg>360) throw new RangeError('Phase must be between 0 and 360 degrees');
 if(settings.altitudeKm>galileanAltitudeLimitKm(settings.body))throw new RangeError('Moon orbit must stay below 40% of its Hill radius');
 if(!Number.isFinite(elapsedSeconds)) throw new RangeError('Elapsed seconds must be finite');
 const currentEpoch=new Date(epoch.getTime()+elapsedSeconds*1000);
 const astroTime=utcToAstroTime(currentEpoch);
 const positions={};
 positions.Sedna=sednaPosition(astroTime.tt);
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
 // Horizons rotation period, illustrative pole and zero phase at J2000.
 orientations.Sedna={...axisOrientation({north:{x:0,y:0,z:1},ra:0,spin:360*astroTime.tt*24/10.273}),model:'Sedna / assumed polar axis and phase'};
 for(const name of ['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Moon','Sun']) orientations[name]=axisOrientation(RotationAxis(name,astroTime));
 for(const name of ['Io','Europa','Ganymede','Callisto']) orientations[name]=lockedOrientation(positions[name],positions.Jupiter,orientations.Jupiter.y);
 const origin=positions[settings.body],sun=origin.map(v=>-v),distance=Math.hypot(...sun);
 const celestialBodies=Object.entries(BODIES).map(([name,data])=>({id:name,name,...data,orientation:orientations[name],position:positions[name].map((v,i)=>v-origin[i])}));
 celestialBodies.push({id:'Sun',name:'Sun',radius:695700000,color:'#fff5cc',orientation:orientations.Sun,position:sun});
 const parent= settings.body==='Moon'?'Earth':['Io','Europa','Ganymede','Callisto'].includes(settings.body)?'Jupiter':null;
 const gravityContext=parent?{body:settings.body,parentMu:BODIES[parent].mu,tt:astroTime.tt}:null;
 return {...settings,gravityContext,epoch:epoch.toISOString(),currentEpoch:currentEpoch.toISOString(),frame:'body-centered EQJ',...BODIES[settings.body],celestialBodies,sunDirection:sun.map(v=>v/distance),ephemeris:'Astronomy Engine and JPL Horizons (Sedna), updated once per simulation second'};
}






