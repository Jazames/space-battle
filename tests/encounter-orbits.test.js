import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../src/sim.js';
import {BODIES} from '../src/astronomy.js';
import {orbitalStep} from '../src/orbital.js';
import {add,sub,scale,len,dot,unit,cross} from '../src/flight.js';

const models={guest2:'Black-Cat',guest3:'Lonestar'};
function coast(ship,env,seconds){
 let {position,velocity}=ship,minimumRadius=Infinity;
 const steps=Math.ceil(seconds*60),dt=seconds/steps;
 for(let i=0;i<steps;i++){
  ({position,velocity}=orbitalStep(position,velocity,dt,env.mu,undefined,env.gravityContext,i*dt));
  minimumRadius=Math.min(minimumRadius,len(position));
 }
 assert.ok(minimumRadius>env.radius,env.body+' crossing clipped the surface');
 return position;
}

test('dogfights and two-player matches approach head-on from 500 km on opposite orbits',()=>{
 for(const body of Object.keys(BODIES))for(const mode of ['dogfight','multiplayer']){
  const g=createGame(mode,{body,phaseDeg:71,inclinationDeg:43});
  const [a,b]=g.ships,r=g.environment.radius+g.environment.altitudeKm*1000;
  const crossing=scale(unit(add(a.position,b.position)),r);
  assert.ok(Math.abs(len(sub(a.position,b.position))-500000)<1e-6);
  for(const s of g.ships){
   assert.ok(Math.abs(len(s.position)-r)<1e-6);
   if(mode==='dogfight'){
    const miss=len(sub(coast(s,g.environment,300),crossing));
    assert.ok(miss<1,body+' missed the 300 s crossing by '+miss+' m');
   }
   if(mode==='multiplayer'||['Europa','Moon','Mercury','Mars','Callisto'].includes(body))assert.ok(Math.abs(len(s.velocity)/Math.sqrt(g.environment.mu/r)-1)<.001);
   assert.ok(dot(s.forward,s.velocity)>0);
   assert.ok(Math.abs(dot(s.forward,s.up))<1e-12);
  }
  const normal=s=>unit(cross(s.position,s.velocity));
  assert.ok(dot(normal(a),normal(b))<-.999999,body);
  assert.ok(dot(sub(a.velocity,b.velocity),sub(b.position,a.position))>0);
  assert.deepEqual(snapshot(g,'enemy').contact.velocity,a.velocity);
 }
});

for(const count of [2,3,4])test(count+' coasting pilots cross at the same place and time, including lunar tides',()=>{
 for(const body of Object.keys(BODIES)){
  const g=createGame('multiplayer',{body,models:count===2?{}:count===3?{guest2:models.guest2}:models,
   altitudeKm:100,phaseDeg:143,inclinationDeg:69});
  const {ships,environment:env}=g,r=env.radius+100000;
  assert.equal(ships.length,count);
  const radial=unit(ships.map(s=>s.position).reduce(add));
  const meeting=scale(radial,r);
  const tangent=s=>unit(sub(s.position,scale(radial,dot(radial,s.position))));
  const angle=Math.acos(dot(unit(ships[0].position),radial));
  const eta=angle*r/Math.sqrt(env.mu/r);
  for(const [i,s] of ships.entries()){
   assert.ok(Math.abs(len(s.position)-r)<1e-5);
   assert.ok(Math.abs(dot(tangent(s),tangent(ships[(i+1)%count]))-Math.cos(2*Math.PI/count))<1e-9);
   if(count>2){
    assert.ok(Math.abs(len(sub(s.position,meeting))-250000)<1e-5);
    assert.ok(dot(s.forward,unit(sub(meeting,s.position)))>.999999);
   }
   const miss=len(sub(coast(s,env,eta),meeting));
   assert.ok(miss<1,body+' missed by '+miss+' m');
  }
 }
});
