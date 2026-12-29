import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {predictedIntercept,sub,len,dot,unit} from '../src/flight.js';
import {velocityGoal,angleToGoal} from '../src/tutorial.js';
import {missileTracks} from '../src/attack-alerts.js';
import {missileReach} from '../src/missile-motor.js';
import {playerShot} from '../src/ballistics.js';

test('flight school approaches Saturn outside the rings with a reachable velocity goal',()=>{
 const g=createGame('flight-school',{body:'Earth'}),p=g.ships[0];
 const saturn=g.environment.celestialBodies.find(b=>b.id==='Saturn');
 assert.equal(g.environment.body,'Saturn');
 assert.ok(len(p.position)>saturn.rings.outer);
 assert.ok(dot(unit(p.position),p.forward)<-.9);
 const goal=velocityGoal(p);
 assert.ok(Math.abs(angleToGoal(p,goal)-30)<1e-6);
 // Pitch beyond the green marker and burn at the tutorial throttle.
 let reached=false;
 for(let i=0;i<200;i++){
  step(g,.1,{player:{pitch:p.forward[2]<.8?1:0,throttle:.2}});
  if(angleToGoal(p,goal)<=5){reached=true;break;}
 }
 assert.ok(reached);
});

test('practice ships follow a burn, stay in range and keep their identities',()=>{
 const g=createGame('flight-school'),[p,first,second]=g.ships;
 for(let i=0;i<24;i++)step(g,1,{player:{throttle:.2,yaw:i<3?.2:0}});
 assert.ok(len(sub(first.position,p.position))<40000);
 assert.ok(predictedIntercept(p,first).time<5);
 assert.ok(Math.abs(len(sub(second.position,p.position))-(120+100*25+missileReach(25)))<10);
 assert.deepEqual(snapshot(g).contacts.map(c=>c.id),['enemy','launcher']);
 step(g,.1,{player:{exercise:'launch',targetId:'launcher',launch:true}});
 assert.equal(snapshot(g).school.launches,1);
 assert.equal(g.projectiles[0].targetId,'launcher');
});

test('the second craft launches a 25 second practice missile and retries a miss without a reset',()=>{
 const g=createGame('flight-school'),input={player:{exercise:'intercept'}};
 step(g,.1,input);
 assert.ok(Math.abs(g.projectiles[0].interceptTime-25)<.3);
 const id=g.school.drillId;
 for(let i=0;i<30;i++)step(g,1,input);
 assert.equal(g.ships[0].hull,100);
 assert.ok(g.school.drillId>id);
 assert.equal(g.school.interceptions,0);
 step(g,.1,{player:{exercise:'launch'}});
 assert.equal(g.projectiles.length,0);
});

test('real railgun hits and missile interceptions count without damaging practice craft',()=>{
 const g=createGame('flight-school');
 for(const exercise of ['fire','intercept']){
  let fired=false;
  for(let i=0;i<170;i++){
   const s=snapshot(g),target=exercise==='fire'?s.contact:missileTracks(s)[0];
   const c={exercise};
   if(target&&!fired){
    const aim=predictedIntercept(s.own,target);
    c.aimDirection=aim.direction;c.aimRange=aim.distance;
    c.shot=playerShot(aim.distance,100,'fine');
    if(i>5&&s.own.gunError<.002){c.fire=true;fired=true;}
   }
   step(g,.05,{player:c});
   if(exercise==='fire'?g.school.hits:g.school.interceptions)break;
  }
  assert.ok(fired);
  assert.ok(exercise==='fire'?g.school.hits:g.school.interceptions,exercise);
 }
 assert.ok(g.ships.every(s=>s.hull===100));
});
