import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,step} from '../src/sim.js';import {createMissile,missileAcceleration,interceptSolution,missileHitTime} from '../src/missiles.js';import {len,dot,sub,scale,add} from '../src/flight.js';
import {STANDARD_GRAVITY as G} from '../src/crew.js';
import {missileThrust,missileReach,missileSpeedGain} from '../src/missile-motor.js';
import {retirementTargets} from '../src/projectile-clouds.js';
function fixture(payload='conventional'){const g=createGame(),s=g.ships[0],p=createMissile(g,s,payload,[0,0,1]);return {g,s,p};}
test('accelerating intercept leads a moving target',()=>{const m={position:[0,0,0],velocity:[0,0,0],burnRemaining:45},t={position:[10000,0,0],velocity:[0,100,0],acceleration:[0,0,0]},solution=interceptSolution(m,t);assert.ok(solution.time>0);assert.ok(solution.direction[1]>0);const hit=scale(solution.direction,missileReach(solution.time,m.burnRemaining)),target=add(t.position,scale(t.velocity,solution.time));assert.ok(len(sub(hit,target))<.001);});
test('five minutes of constant thrust gives 20, 24 and 30 g as fuel burns',()=>{
 assert.ok(Math.abs(missileThrust(300)/G-20)<1e-10);
 assert.ok(Math.abs(missileThrust(150)/G-24)<1e-10);
 assert.ok(Math.abs(missileThrust(0)/G-30)<1e-10);
 const {g,p}=fixture();g.history=[];
 let speed=0,travel=0,last=0;
 for(let i=0;i<3000;i++){
  const a=len(missileAcceleration(g,p,.1,[0,0,0]));
  assert.ok(a>last&&a<=30*G);last=a;
  travel+=speed*.1+.005*a;speed+=a*.1;
  if(i===249)assert.ok(Math.abs(travel-missileReach(25))<.1);
 }
 assert.ok(Math.abs(speed-30*G*600*Math.log(1.5))<1e-5);
 assert.ok(Math.abs(travel-missileReach(300))<.1);
 assert.equal(p.burnRemaining,0);assert.equal(p.burning,false);
 assert.equal(len(missileAcceleration(g,p,.1,[0,0,0])),0);
});
test('the final fraction of a burn conserves impulse and flight ends at five minutes',()=>{
 const {g,p}=fixture();
 p.burnRemaining=.002;
 const a=missileAcceleration(g,p,.01,[0,0,0]);
 assert.ok(Math.abs(len(a)*.01-missileSpeedGain(.002,.002))<1e-9);
 assert.equal(p.burnRemaining,0);
 p.age=299.975;p.burnRemaining=5;
 g.projectiles=[p];
 assert.equal(retirementTargets(g).at(-1).reachAcceleration,30*G);
 step(g,1/60);assert.ok(g.projectiles.includes(p));
 step(g,1/60);assert.ok(!g.projectiles.includes(p));
});
test('guidance considers intercepts close to the flight deadline',()=>{
 const m={position:[0,0,0],velocity:[0,0,0],burnRemaining:300,age:0};
 const t={position:[missileReach(299),0,0],velocity:[0,0,0]};
 assert.ok(Math.abs(interceptSolution(m,t).time-299)<1e-6);
 m.age=2;
 assert.equal(interceptSolution(m,t).time,null);
});
test('intercept search catches short passes between guidance samples',()=>{
 const m={position:[0,0,0],velocity:[5000,0,0],age:0,burnRemaining:300};
 const t={position:[100,0,0],velocity:[0,0,0]};
 const solution=interceptSolution(m,t);
 assert.ok(solution.time>0&&solution.time<.02);
 assert.ok(Math.abs(100-5000*solution.time-missileReach(solution.time))<1e-6);
});
test('reversing thrust requires turning the airframe without changing velocity directly',()=>{
 const {g,p}=fixture();g.history=[];
 p.track={position:add(p.position,[0,0,-50000]),velocity:[...p.velocity],acceleration:[0,0,0]};
 const dt=1/60,velocity=[...p.velocity];
 for(let i=0;i<180;i++){
  const before=[...p.forward],a=missileAcceleration(g,p,dt,[0,0,0]);
  if(!i){
   assert.ok(len(p.angularMomentum)>0);
   assert.ok(p.forward[2]>.99999);
  }
  assert.ok(dot(before,p.forward)>=Math.cos(Math.PI/2*dt)-1e-10);
  assert.ok(Math.abs(dot(p.forward,p.up))<1e-9);
  assert.ok(Math.abs(dot(a,p.forward)-len(a))<1e-8);
  assert.deepEqual(p.velocity,velocity);
 }
 assert.ok(p.forward[2]<-.999);
});
test('missiles recover from turns and a dodge to hit targets in an 18 km/s reference frame',ctx=>{
 ctx.mock.method(Math,'random',()=>.25);
 for(const direction of [[1,0,0],[0,0,-1],[0,0,1]]){
  const g=createGame(),[s,target]=g.ships;
  for(const ship of [s,target])ship.velocity=[18000,0,0];
  g.history=[];
  const p=createMissile(g,s,'conventional',direction);
  assert.deepEqual(p.velocity,add(s.velocity,scale(direction,100)));
  g.projectiles=[p];
  step(g,1);
  const dodge=direction[2]===1;
  if(dodge)g.weaponSignals=[{id:5000,owner:target.id,time:g.time,position:[...target.position]}];
  for(let i=0;i<25&&g.projectiles.includes(p);i++)step(g,1);
  if(dodge)assert.deepEqual(p.seenFire,[5000]);
  assert.ok(g.effects.some(e=>e.type==='conventional'),'launch direction '+direction);
 }
});
test('all seekers dodge any shot from their target by 1 km relative to normal powered guidance',()=>{
 const {g,s,p}=fixture();
 g.history=[];g.time=1;
 const second=createMissile(g,s,'emp',[0,0,1]);
 second.position[0]+=300;
 const signal={id:99,owner:p.targetId,time:1,position:[...p.position],targetId:'unrelated',targeted:false};
 g.time=1.1;
 const dt=1/60,gravity=[0,0,0];
 function advance(m,signals){
  g.weaponSignals=signals;
  const before=[...m.forward],a=missileAcceleration(g,m,dt,gravity);
  assert.ok(dot(before,m.forward)>=Math.cos(Math.PI/2*dt)-1e-10);
  m.position=add(m.position,add(scale(m.velocity,dt),scale(a,.5*dt*dt)));
  m.velocity=add(m.velocity,scale(a,dt));
 }
 for(const m of [p,second]){
  const normal=structuredClone(m);
  for(let i=0;i<480;i++){
   assert.ok(len(sub(m.position,normal.position))<1000,'dodge should end on the first tick past 1 km');
   advance(m,[signal]);advance(normal,[]);
   assert.equal(m.guidance,'evading');
   if(!m.evasion)break;
  }
  const gap=len(sub(m.position,normal.position));
  const relativeStep=len(sub(m.velocity,normal.velocity))*dt+30*G*dt*dt;
  assert.ok(gap>=1000&&gap<=1000+relativeStep,'separation '+gap);
  assert.equal(m.burnRemaining,normal.burnRemaining);
  advance(m,[signal]);assert.equal(m.guidance,'intercept');
  assert.deepEqual(m.seenFire,[99]);
 }
});
test('a saved missile without angular state can resume mid-dodge and coast on loss of lock',()=>{
 const {g,p}=fixture();
 g.history=[];delete p.rcs;delete p.up;delete p.angularMomentum;
 p.evasion={direction:[0,1,0],offset:[0,0,500],drift:[0,0,50]};
 const dt=1/60;
 missileAcceleration(g,p,dt,[0,0,0]);
 assert.equal(p.guidance,'evading');
 assert.ok(p.forward[2]>.99999);
 const fuel=p.burnRemaining;
 p.lock=false;
 assert.equal(len(missileAcceleration(g,p,dt,[0,0,0])),0);
 assert.equal(p.burnRemaining,fuel);
 assert.equal(p.burning,false);
 assert.equal(p.evasion,undefined);
});
test('future fire pulses and other ships do not trigger evasions',()=>{const {g,p}=fixture();g.history=[];g.weaponSignals=[{id:1,owner:p.targetId,time:g.time,position:add(p.position,[299792458,0,0])},{id:2,owner:p.owner,time:0,position:p.position}];missileAcceleration(g,p,.1,[0,0,0]);assert.equal(p.evasion,undefined);});
test('fine projectile nicks detonate conventional missiles but disarm nuclear and EMP',()=>{for(const payload of ['conventional','nuclear','emp']){const {g,s,p}=fixture(payload);p.position=add(s.position,[0,1000,1000]);p.velocity=[0,0,0];p.burnRemaining=0;g.projectiles=[p,{id:777,owner:s.id,kind:'fragment',size:'fine',damage:3,age:0,position:add(p.position,[-20,0,0]),velocity:[4000,0,0],radius:0}];step(g,.01);assert.ok(g.events.some(e=>e.type==='missile-intercepted'));if(payload==='conventional'){assert.ok(!g.projectiles.some(q=>q.id===p.id));assert.ok(g.effects.some(e=>e.type==='conventional'));}else{assert.equal(p.kind,'missile-debris');assert.equal(p.burning,false);assert.equal(g.effects.length,0);assert.equal(s.sensorBlackout,0);}}});
test('relative swept collision catches fast crossing and rejects near miss',()=>{assert.notEqual(missileHitTime([-10,0,0],[10,0,0],[0,0,0],[0,0,0],.8),null);assert.equal(missileHitTime([-10,1,0],[10,1,0],[0,0,0],[0,0,0],.8),null);});
test('demo AI fires railguns but never launches missiles',()=>{const g=createGame('duel',{models:{enemy:'Fast-Burn-Liner'}});let shots=false;for(let i=0;i<1200;i++){step(g,1/60);shots ||= g.projectiles.some(p=>p.owner==='enemy'&&p.kind==='round');assert.ok(!g.projectiles.some(p=>p.owner==='enemy'&&p.kind==='missile'));}assert.ok(shots);assert.deepEqual(g.ships[1].ammo,{conventional:12,nuclear:4,emp:8});});

test('a nick near the nose intersects the full missile body rather than only its center',()=>{assert.notEqual(missileHitTime([2.8,-5,0],[2.8,5,0],[0,0,0],[0,0,0],.8,[1,0,0]),null);});
