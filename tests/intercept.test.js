import {playerShot} from '../src/ballistics.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step} from '../src/sim.js';
import {predictedIntercept,controlFlight,initializeFlight,add,sub,scale,len,unit} from '../src/flight.js';
import {muzzlePosition} from '../src/ship-geometry.js';
import {RAILGUN_SPEED} from '../src/ballistics.js';

const distance=(a,b)=>len(sub(a,b));
function launchState(){
 const own=createGame().ships[0];
 own.position=[0,7000000,0];own.velocity=[-7000,200,0];own.gravity=[0,-8,0];
 return own;
}

test('intercept is consistent with the inherited velocity and free-falling round',()=>{
 const own=launchState();own.acceleration=[0,-8,100];
 const track={position:add(own.position,[4000,500,50000]),velocity:[-6000,500,1000],acceleration:[25,8,-20]};
 const lead=predictedIntercept(own,track),t=lead.time;
 assert.equal(lead.reachable,true);
 const round=add(muzzlePosition(own),add(scale(add(own.velocity,scale(lead.direction,RAILGUN_SPEED)),t),scale(own.gravity,.5*t*t)));
 const target=add(track.position,add(scale(track.velocity,t),scale(track.acceleration,.5*t*t)));
 assert.ok(distance(round,target)<1e-6);
 assert.ok(distance(lead.position,add(muzzlePosition(own),scale(lead.direction,RAILGUN_SPEED*t)))<1e-6);
 const withoutThrust=structuredClone(own);withoutThrust.acceleration=own.gravity;
 const coastLead=predictedIntercept(withoutThrust,track);assert.deepEqual(coastLead.direction,lead.direction,'continued shooter thrust must not bend an already fired round');assert.equal(coastLead.time,lead.time);assert.deepEqual(coastLead.targetPosition,lead.targetPosition);
});

test('fast receding targets converge to the earliest reachable intercept',()=>{
 const own=launchState(),origin=muzzlePosition(own);
 const track={position:add(origin,[0,0,30000]),velocity:add(own.velocity,[0,0,7000]),acceleration:own.gravity};
 const lead=predictedIntercept(own,track);
 assert.equal(lead.reachable,true);assert.ok(Math.abs(lead.time-30)<1e-9);
 assert.ok(distance(lead.direction,[0,0,1])<1e-10);
 track.velocity=add(own.velocity,[0,0,9000]);
 const unreachable=predictedIntercept(own,track);
 assert.equal(unreachable.reachable,false);assert.equal(unreachable.time,null);
 assert.ok(unreachable.direction.every(Number.isFinite));
});

test('accelerating targets choose the first crossing and include a tangential intercept',()=>{
 const own=launchState(),origin=muzzlePosition(own);
 for(const range of [1000,5000]){
  const track={position:add(origin,[0,0,range]),velocity:[...own.velocity],acceleration:add(own.gravity,[0,0,100])};
  const lead=predictedIntercept(own,track,1000);
  const expected=(1000-Math.sqrt(1000000-200*range))/100;
  assert.equal(lead.reachable,true);assert.ok(Math.abs(lead.time-expected)<1e-6);
 }
});

for(const gravity of [false,true])test(`aimed simulated round hits with both ships moving and thrusting (${gravity?'orbital gravity':'zero gravity'})`,()=>{
 const g=createGame(),own=g.ships[0],target=g.ships[1];
 if(!gravity){g.environment.mu=0;own.position=[0,1e12,0];}
 own.velocity=[-1000,100,300];target.velocity=[400,-250,-500];
 target.position=add(own.position,[3000,300,30000]);
 initializeFlight(target,unit([.5,.3,-1]));
 const inputs={player:{throttle:.18},enemy:{throttle:.24}};
 step(g,.01,inputs);
 assert.ok(len(own.properAcceleration)>10&&len(target.properAcceleration)>10);
 // Traverse without advancing the world, recomputing the changing muzzle offset.
 for(let i=0;i<400;i++)controlFlight(own,{aimDirection:predictedIntercept(own,target).direction},.05);
 const lead=predictedIntercept(own,target);
 assert.ok(distance(own.gunDirection,lead.direction)<1e-9);
 step(g,.001,{player:{...inputs.player,fire:true,shot:{delay:10,dispersion:0}},enemy:inputs.enemy});
 assert.equal(g.projectiles.length,1);
 const round=g.projectiles[0];
 assert.ok(Math.abs(len(sub(round.velocity,round.launchVelocity))-RAILGUN_SPEED)<.02);
 for(let i=0;i<Math.ceil((lead.time+.1)/.01);i++)step(g,.01,inputs);
 assert.ok(g.events.some(e=>e.type==='penetration'&&e.owner===own.id&&e.target===target.id),'round must intersect the moving accelerated hull');
});

test('intercepts beyond 90 seconds use full closing time rather than original range plane',()=>{
 const own=launchState(),origin=muzzlePosition(own);
 for(const expected of [120,1200,12000]){
  const track={position:add(origin,[0,0,expected*500]),velocity:add(own.velocity,[0,0,7500]),acceleration:own.gravity};
  const lead=predictedIntercept(own,track);assert.equal(lead.reachable,true);assert.ok(Math.abs(lead.time-expected)<1e-6);assert.ok(Math.abs(lead.distance-8000*expected)<.01);
  assert.ok(lead.time>len(sub(track.position,origin))/8000*10);
 }
});
test('long-flight shot survives expiry and hits a powered moving target beyond 90 seconds',()=>{
 const g=createGame(),own=g.ships[0],target=g.ships[1];g.environment.mu=0;own.position=[0,1e12,0];
 own.velocity=[0,0,0];target.velocity=[0,0,7500];target.position=add(own.position,[0,0,60000]);initializeFlight(target,[1,0,0]);
 const inputs={player:{throttle:.01},enemy:{throttle:.01}};step(g,.01,inputs);
 for(let i=0;i<400;i++)controlFlight(own,{aimDirection:predictedIntercept(own,target).direction},.05);
 const lead=predictedIntercept(own,target);assert.ok(lead.time>90);
 // Supply the same measured kinematics used to aim, to set flight retention.
 Object.assign(g.tracks.player,{position:[...target.position],velocity:[...target.velocity],acceleration:[...target.acceleration]});
 step(g,.001,{player:{...inputs.player,fire:true,aimRange:lead.distance,shot:playerShot(lead.distance,100,'medium')},enemy:inputs.enemy});
 assert.ok(g.projectiles[0].lifetime>lead.time);
 // Sample more frequently than the 0.32 s impact effect, regardless of hull radius.
 let hit=false;for(let i=0;i<Math.ceil(lead.time+2)*5;i++){step(g,.2,inputs);hit ||= g.effects.some(e=>e.type==='impact'&&e.owner==='player');}
 assert.ok(hit,'long-flight projectile must hit the accelerating hull');
});
