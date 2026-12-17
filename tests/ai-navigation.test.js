import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step} from '../src/sim.js';
import {add,scale,sub,len,dot,aiCommand} from '../src/flight.js';
import {navigate} from '../src/ai-navigation.js';

function pilot(difficulty){
 const game=createGame('dogfight');
 game.aiDifficulty=difficulty;
 // Isolate motion from damage, heat and fragmentation.
 game.ships[1].weapons=0;
 return game;
}
test('novice reacts on the third and sixth distinct observed shots',()=>{
 const g=pilot('novice'),own=g.ships[1],state={};
 own.railgunAlerts=[];
 for(let id=1;id<=6;id++){
  own.railgunAlerts.push({id,arrivalAt:id+20});
  aiCommand(own,g.tracks.enemy,id,{state,difficulty:'novice'});
  assert.equal(state.dodge?.until,id<3?undefined:id<6?23:26);
 }
});

for(const [level,meters] of [['easy',2000],['medium',4000]]){
 test(level+' moves off its undisturbed path by the requested distance at arrival',()=>{
  const g=pilot(level),control=structuredClone(g),s=g.ships[1];
  s.railgunAlerts=[{id:1,arrivalAt:20,observedAt:0}];
  const offset=()=>len(sub(s.position,control.ships[1].position));
  for(let i=0;i<20;i++)for(const game of [g,control])step(game,1,{player:{throttle:0}});
  assert.ok(Math.abs(offset()-meters)<200,'offset '+offset());
  if(level==='easy'){
   for(let i=0;i<45;i++)for(const game of [g,control])step(game,1,{player:{throttle:0}});
   assert.ok(offset()<800);
  }
 });
}

test('easy alternates sides and hard changes direction during an incoming volley',()=>{
 const game=pilot('easy'),s=game.ships[1],track=game.tracks.enemy;
 for(const level of ['easy','hard']){
  const state={};
  navigate(s,track,state,level,0,{newVolley:true,arrival:20},null,.3,()=>0);
  const a=state.dodge.direction;
  navigate(s,track,state,level,6,{newVolley:level==='easy',arrival:26},null,.3,()=>.5);
  assert.ok(dot(a,state.dodge.direction)<-.99);
 }
});

test('hard closes from outside 50 km, brakes when closing fast, and opens the gap inside',()=>{
 const g=pilot('hard'),s=g.ships[1];
 function course(distance,closing){
  const target={position:add(s.position,scale(s.forward,distance)),velocity:sub(s.velocity,scale(s.forward,closing))};
  return navigate(s,target,{},'hard',20,{},null,.3,Math.random);
 }
 assert.ok(course(90000,0).throttle>0);
 assert.equal(course(50000,0).throttle,0);
 assert.ok(course(51000,500).yaw!==0);
 assert.ok(course(30000,0).yaw!==0);
});
