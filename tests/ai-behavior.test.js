import test from 'node:test';
import assert from 'node:assert/strict';
import {observeVolley,firingPlan,missilePlan} from '../src/ai-behavior.js';
import {createGame,step} from '../src/sim.js';

test('one shot counts once across alerts, rounds, and fragments',()=>{
 const state={},view={alerts:[{id:10,arrivalAt:20}],projectiles:[{id:11,kind:'round',shotId:10}]};
 assert.deepEqual(observeVolley(state,view,0),{newVolley:true,third:false,arrival:20});
 view.projectiles=Array.from({length:100},(_,id)=>({id,kind:'fragment',shotId:10}));
 assert.equal(observeVolley(state,view,1).third,false);
 view.alerts.push({id:200},{id:201});
 assert.equal(observeVolley(state,view,1.1).third,true);
 assert.equal(observeVolley(state,view,1.5).third,false);
 assert.equal(state.received,3);
});

test('novice answers each volley with one or two shots, easy fires three every ten seconds',()=>{
 for(const [random,count] of [[0,1],[.99,2]]){
  const state={},own={shotsFired:0};
  const reply=newVolley=>firingPlan(state,'novice',own,1,{newVolley},()=>random);
  assert.equal(reply(false),false);
  assert.equal(reply(true),true);
  own.shotsFired=count-1;assert.equal(reply(false),true);
  own.shotsFired=count;assert.equal(reply(false),false);
 }
 const state={},canFire=(time,shotsFired)=>firingPlan(state,'easy',{shotsFired},time,{});
 assert.ok(canFire(0,0));assert.ok(canFire(.5,2));assert.ok(!canFire(9.99,3));assert.ok(canFire(10,3));
});

test('only hard Lonestar uses one to four conventional launches per three-minute salvo',()=>{
 for(const count of [1,2,3,4]){
  const state={},own={model:'Lonestar',ammo:{conventional:12},missileCooldown:0};
  const launch=t=>missilePlan(state,'hard','dogfight',own,t,()=>(count-.5)/4);
  for(let i=0;i<count;i++){assert.ok(launch(i*5));own.ammo.conventional--;}
  assert.ok(!launch(179.9));assert.ok(launch(180));
  own.missileCooldown=2;assert.ok(!launch(181));
  own.missileCooldown=0;own.model='white-cat';assert.ok(!launch(190));
 }
});

test('novice Lonestar waits for observed fire and neither lower level launches missiles',()=>{
 for(const level of ['novice','easy']){
  const g=createGame('dogfight',{models:{enemy:'Lonestar'}});
  g.aiDifficulty=level;
  for(let i=0;i<3;i++)step(g,1);
  const enemy=g.ships[1];
  assert.equal(enemy.ammo.conventional,12);
  assert.equal(enemy.shotsFired??0,level==='easy'?3:0);
  if(level==='novice'){
   step(g,.02,{player:{fire:true}});
   for(let i=0;i<3;i++)step(g,1);
   assert.ok([1,2].includes(enemy.shotsFired));
  }
 }
});
