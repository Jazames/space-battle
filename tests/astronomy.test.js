import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnvironment,BODIES,utcToAstroTime} from '../src/astronomy.js';
import {createGame,step,snapshot,length,gravity} from '../src/sim.js';
import {JupiterMoons,GeoMoon} from '../vendor/astronomy.js';
test('Sedna follows independent Horizons samples across the supported dates',()=>{
 // 90377, JPL#51, Sun center, ICRF geometric vectors in metres, TDB ≈ UTC + 69.184 s.
 for(const [date,expected] of [
  ['2026-01-01',[5893889087054,10769257003180,1888746375903]],
  ['2076-08-08',[-1307370026277,10962115206621,2833670857346]],
  ['2100-03-14',[-4658828552828,10221387006930,3071301028992]],
  ['2326-12-31',[-23631302791495,-7532711579309,1112514417705]]
 ]){
  const bodies=createEnvironment({date,body:'Sedna'}).celestialBodies;
  const sun=bodies.find(b=>b.id==='Sun');
  assert.ok(Math.hypot(...sun.position.map((x,i)=>x+expected[i]))<100,date);
 }
});
test('default Europa environment and initial orbit',()=>{const g=createGame();assert.equal(g.environment.body,'Europa');assert.equal(g.environment.date,'2100-03-14');assert.ok(Math.abs(length(g.ships[0].position)-2060800)<1e-6);assert.deepEqual(g.ships[0].position,[0,2060800,0]);assert.ok(g.ships[0].velocity[0]<0);assert.equal(snapshot(g).environment.frame,'body-centered EQJ');});
test('selected body controls gravity and stable coast',()=>{for(const body of Object.keys(BODIES)){const g=createGame('training',{body});const r=length(g.ships[0].position);assert.ok(Math.abs(length(gravity(g.ships[0].position,g.environment.mu))-g.environment.mu/r**2)<1e-9);for(let i=0;i<30;i++)step(g,1);assert.ok(Math.abs(length(g.ships[0].position)-r)<1);}});
test('date changes ephemerides and local origin is zero',()=>{const a=createEnvironment(),b=createEnvironment({date:'2100-03-15'});assert.deepEqual(a.celestialBodies.find(x=>x.id==='Europa').position,[0,0,0]);assert.notDeepEqual(a.sunDirection,b.sunDirection);assert.notDeepEqual(a.celestialBodies.find(x=>x.id==='Jupiter').position,b.celestialBodies.find(x=>x.id==='Jupiter').position);assert.ok(Math.abs(Math.hypot(...a.sunDirection)-1)<1e-12);});
test('phase and inclination rotate orbit without changing radius',()=>{const a=createGame('training',{phaseDeg:90,inclinationDeg:70});assert.ok(Math.abs(length(a.ships[0].position)-2060800)<1e-6);assert.ok(a.ships[0].position[0]<-2060799);});
test('options reject invalid calendar, years, ranges and unstable moon orbits',()=>{for(const opts of [{date:'2100-02-29'},{date:'2025-01-01'},{date:'2327-01-01'},{body:'Pluto'},{altitudeKm:99},{altitudeKm:NaN},{phaseDeg:361},{inclinationDeg:-1},{altitudeKm:50000}])assert.throws(()=>createEnvironment(opts),RangeError);});
test('Europa ephemeris agrees with independent JPL Horizons reference',()=>{const p=JupiterMoons(utcToAstroTime(new Date('2100-03-14T00:00:00Z'))).europa;const ref=[.004417995161841066,.0008612873922216931,.0004464089916843061];const error=Math.hypot(...[p.x,p.y,p.z].map((v,i)=>(v-ref[i])*149597870700));console.log(`Europa Horizons difference: ${(error/1000).toFixed(3)} km`);assert.ok(error<300000);});
test('ephemerides advance once per simulation second while initial options stay fixed',()=>{const g=createGame();const initial=g.environment;step(g,.5);assert.equal(g.environment,initial);step(g,.6);assert.equal(g.environment.date,initial.date);assert.equal(g.environment.epoch,initial.epoch);assert.equal(g.environment.currentEpoch,'2100-03-14T00:00:01.000Z');assert.notDeepEqual(g.environment.celestialBodies.find(b=>b.id==='Jupiter').position,initial.celestialBodies.find(b=>b.id==='Jupiter').position);assert.equal(g.environment.celestialBodies.length,15);});
test('enemy starts along orbit normal rather than orbital tangent',()=>{const g=createGame();assert.deepEqual(g.ships[1].position.map((v,i)=>v-g.ships[0].position[i]),[0,0,30000]);});

test('UTC conversion uses explicit fixed69.184second TT offset',()=>{const t=utcToAstroTime(new Date('2000-01-01T12:00:00Z'));assert.ok(Math.abs(t.tt-69.184/86400)<1e-12);const later=utcToAstroTime(new Date('2100-03-14T00:00:00Z'));const utcDays=(Date.parse('2100-03-14T00:00:00Z')-Date.UTC(2000,0,1,12))/86400000;assert.ok(Math.abs((later.tt-utcDays)*86400-69.184)<1e-6);});


test('Earth Moon battle location uses geocentric EQJ ephemeris and IAU lunar attitude',()=>{
 const date='2100-03-14',environment=createEnvironment({body:'Moon',date});
 const moon=environment.celestialBodies.find(b=>b.id==='Moon'),earth=environment.celestialBodies.find(b=>b.id==='Earth');
 assert.deepEqual(moon.position,[0,0,0]);
 const geo=GeoMoon(utcToAstroTime(new Date(date+'T00:00:00Z'))),expected=[geo.x,geo.y,geo.z].map(v=>-v*149597870700);
 assert.ok(Math.hypot(...earth.position.map((v,i)=>v-expected[i]))<.001);
 assert.ok(Math.hypot(...earth.position)>350e6&&Math.hypot(...earth.position)<410e6);
 assert.equal(environment.radius,1737400);assert.equal(environment.mu,4.902800e12);
 for(const axis of ['x','y','z'])assert.ok(Math.abs(Math.hypot(...moon.orientation[axis])-1)<1e-12);
 const later=createEnvironment({body:'Moon',date},3600);
 assert.notDeepEqual(later.celestialBodies.find(b=>b.id==='Earth').position,earth.position);
 assert.notDeepEqual(later.celestialBodies.find(b=>b.id==='Moon').orientation,moon.orientation);
 assert.throws(()=>createEnvironment({body:'Moon',altitudeKm:50000}),RangeError);
});
