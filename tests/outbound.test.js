import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,step} from '../src/sim.js';
import {aiCommand,add,dot,scale,sub,unit} from '../src/flight.js';
import {aiObservation} from '../src/ai-observation.js';

for(const enemy of ['Heian-Maru','Ice-Tow']){
 test(enemy+' starts outbound and holds its course under incoming fire',()=>{
  const g=createGame('dogfight',{models:{enemy},inclinationDeg:17});
  const [player,ship]=g.ships,away=unit(sub(ship.position,player.position));
  assert.ok(dot(ship.forward,away)>.99999);
  assert.ok(dot(ship.properAcceleration,away)>0);
  assert.deepEqual(snapshot(g).contact.forward,ship.forward);
  const inbound={kind:'round',owner:'player',id:42,
   position:add(ship.position,[10000,0,0]),velocity:add(ship.velocity,[-1000,0,0])};
  const o=aiObservation(ship,g.tracks.enemy,0,[inbound]);
  const fly=model=>aiCommand({...o.own,model},o.track,0,{projectiles:o.projectiles});
  assert.equal(fly('white-cat').tactic,'evade');
  const command=fly(enemy);
  assert.deepEqual([command.yaw,command.pitch,command.roll],[0,0,0]);
  assert.equal(command.throttle,aiCommand(o.own,o.track,0).throttle);
  // The orbit initially carries the freighter toward the player. Its
  // outbound burn must reduce the closing speed before reversing it.
  const initial=dot(sub(ship.velocity,player.velocity),away);
  assert.ok(initial<0);
  for(let i=0;i<7;i++)step(g,1);
  assert.ok(dot(ship.forward,away)>.99999);
  assert.ok(dot(sub(ship.velocity,player.velocity),away)>initial);
 });
 test(enemy+' retains normal human piloting and multiplayer spawn',()=>{
  const g=createGame('multiplayer',{models:{player:enemy,enemy}});
  const [a,b]=g.ships;
  assert.ok(dot(a.forward,b.forward)<-.99999);
  const heading=[...b.forward];
  step(g,.6,{enemy:{yaw:1,controlFrame:'ship'}});
  assert.ok(dot(b.forward,heading)<.99999);
 });
}
