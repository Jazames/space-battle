import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step} from '../src/sim.js';
import {tacticalCommand} from '../src/ai-tactics.js';
import {aiObservation} from '../src/ai-observation.js';

for(const difficulty of ['novice','easy']){
 test(difficulty+' uses Fine, reserves one confirmed Coarse shot and holds until recovery',()=>{
  const game=createGame('dogfight',{models:{player:'Lonestar',enemy:'Lonestar'}});
  const {own,track}=aiObservation(game.ships[1],game.tracks.enemy,0);
  const state={},options={state,difficulty,random:()=>.99};
  const decide=(time,changes={})=>tacticalCommand(own,{...track,time,disabled:false,blind:false,...changes},
   time,options,()=>({direction:own.gunDirection,time:3,distance:24000,reachable:true}));
  own.railgunAlerts=[{id:1,arrivalAt:3}];
  const first=decide(0);
  assert.ok(first.fire);assert.equal(first.shot.size,'fine');
  own.shotsFired=1;
  for(const time of [.4,.8,1.2])assert.equal(decide(time).shot.size,'fine');
  own.cooldown=.1;
  assert.equal(decide(1.6,{blind:true}).fire,false);
  own.cooldown=0;
  const finish=decide(2,{blind:true});
  assert.ok(finish.fire);assert.equal(finish.shot.size,'large');
  assert.equal(finish.shot.dispersion,first.shot.dispersion);
  assert.ok(finish.shot.delay>first.shot.delay);
  own.shotsFired=2;own.activeGun=1;
  assert.equal(decide(2.02,{blind:true}).fire,false);
  assert.equal(decide(3,{firm:false}).fire,false);
  assert.equal(decide(11,{disabled:true}).fire,false);
  assert.equal(decide(12).shot.size,'fine');
  assert.equal(decide(13,{disabled:true}).fire,true);
 });
 test(difficulty+' cannot finish from a stale, bearing-only or unconfirmed track',()=>{
  const game=createGame('dogfight'),{own,track}=aiObservation(game.ships[1],game.tracks.enemy,0);
  for(const changes of [{time:0},{rangeKnown:false},{firm:false}]){
   const c=tacticalCommand(own,{...track,time:10,disabled:true,...changes},10,{state:{},difficulty},
    ()=>({direction:own.gunDirection,time:3,distance:24000,reachable:true}));
   assert.equal(c.shot.size,'fine');
  }
 });
}

test('damage reaches the observer only after a sensor update, and a battery emits one finishing round',()=>{
 const g=createGame('dogfight',{models:{enemy:'Lonestar'}});
 g.aiDifficulty='easy';
 g.time=5; // Exercise the first armed tick with an unrefreshed track.
 const [player,enemy]=g.ships;
 player.weapons=0;
 assert.equal(g.tracks.enemy.disabled,undefined);
 step(g,.1);
 assert.equal(g.projectiles[0].size,'fine');
 for(let i=0;i<3;i++)step(g,1);
 assert.equal(g.tracks.enemy.disabled,true);
 const sizes=Object.values(g.shotSpecs).filter(p=>p.owner===enemy.id).map(p=>p.size);
 assert.equal(sizes.filter(size=>size==='large').length,1);
 assert.ok(!sizes.includes('medium'));
});

test('loss of facing sensors can blind a ship with working aft instruments',()=>{
 const g=createGame('training'),player=g.ships[0];
 for(const i of player.sensorSuite.clusters[0].instruments)i.health=0;
 step(g,.6);
 assert.equal(g.tracks.enemy.blind,true);
 assert.equal(g.tracks.enemy.disabled,false);
 assert.ok(player.sensorSuite.clusters[1].instruments.some(i=>i.health>0));
});
