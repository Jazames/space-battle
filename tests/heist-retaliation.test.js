import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {initializeFlight,add,sub,scale} from '../src/flight.js';
import {playerShot,footprintDiameter} from '../src/ballistics.js';
import {hunterCommand} from '../src/heist.js';

function encounter(range,offsets){
 const g=createGame('sedna-heist'),[player,...fleet]=g.ships;
 const ships=fleet.slice(3,4+offsets.length);
 g.ships=[player,...ships];
 const centre=add(player.position,scale(player.forward,range));
 for(const [i,s] of ships.entries()){
  s.position=add(centre,scale(player.up,(offsets[i-1]??0)*1000));
  s.velocity=[...player.velocity];
  initializeFlight(s,sub(player.position,s.position));
  Object.assign(g.heist.contacts[s.id],{position:s.position,velocity:s.velocity});
 }
 const attack={proceed:'intro',fire:true,targetId:ships[0].id,aimDirection:player.forward,
  aimRange:range,shot:playerShot(range,300,'medium')};
 return {g,player,ships,attack};
}

test('unprovoked pursuers track outside 200 km and fire fine rounds on entry',()=>{
 const {g,player,ships:[s]}=encounter(201000,[]);
 s.velocity=add(player.velocity,scale(player.forward,-1000));
 step(g,.5,{player:{proceed:'intro'}});
 assert.ok(s.orders.aimDirection);
 assert.equal(s.orders.closePass,false);
 assert.equal(g.projectiles.length,0);
 for(let i=0;i<120&&!s.shotsFired;i++)step(g,1/60);
 const round=g.projectiles[0];
 const distance=Math.hypot(...sub(s.position,player.position));
 assert.ok(distance<=200000&&distance>=199500,'opened fire at '+distance+' m');
 assert.equal(round.owner,s.id);
 assert.equal(round.kind,'round');
 assert.equal(round.size,'fine');
 assert.ok(Math.abs(footprintDiameter(s.orders.aimRange,round)-500)<1e-6);
 assert.ok(!player.shotsFired&&!s.pursuit.attack);
 assert.equal(s.shotsFired,1);
 for(let i=0;i<7;i++)step(g,1);
 assert.equal(s.shotsFired,1);
 step(g,1);step(g,.1);
 assert.equal(s.shotsFired,2);
});

test('shooting a distant hunter brings real return fire from it and its two closest allies',t=>{
 t.mock.method(Math,'random',()=>.5);
 const {g,ships,attack}=encounter(1500000,[1200,850,950]);
 step(g,1/60,{player:attack});
 assert.equal(g.weaponSignals.length,1);
 for(let i=0;i<6&&snapshot(g).railgunAlerts.length<3;i++)step(g,1);
 const expected=[ships[0],ships[2],ships[3]].map(s=>s.id).sort();
 const shots=g.projectiles.filter(p=>p.owner!=='player');
 assert.deepEqual(shots.map(p=>p.owner).sort(),expected);
 assert.ok(shots.every(p=>p.size==='fine'&&p.kind==='round'));
 assert.deepEqual(snapshot(g).railgunAlerts.map(a=>a.owner).sort(),expected);
 assert.ok(snapshot(g).railgunStatus.ready);
});

test('outside 200 km a dense group sends at most the eight nearest armed allies',t=>{
 t.mock.method(Math,'random',()=>.5);
 const {g,ships,attack}=encounter(240000,[12,4,1,6,8,3,7,2,9,5,10]);
 ships[3].weapons=0;
 step(g,1/60,{player:attack});
 step(g,.8);
 const expected=ships.filter((_,i)=>![1,3,11].includes(i));
 // A random dodge can put a turret against its end stop. Check the
 // engagement order immediately, independent of its physical slew time.
 assert.deepEqual(ships.filter(s=>s.pursuit.attack).map(s=>s.id),expected.map(s=>s.id));
 for(let i=0;i<6&&ships.filter(s=>s.shotsFired).length<9;i++)step(g,1);
 assert.deepEqual(ships.filter(s=>s.shotsFired).map(s=>s.id),expected.map(s=>s.id));
 assert.ok(ships[1].pursuit.dodge,'other hunters still evade');
});

test('a blocked trigger and switching locks do not call for help, a launched missile does',()=>{
 const {g,player,ships,attack}=encounter(1200000,[100,300,800]);
 player.cooldown=1;
 step(g,.2,{player:attack});
 step(g,.2,{player:{targetId:ships[3].id}});
 assert.ok(ships.every(s=>!s.pursuit.attack&&!s.shotsFired));
 step(g,1/60,{player:{targetId:ships[0].id,launch:true,missile:'conventional'}});
 assert.ok(ships.slice(0,3).every(s=>s.pursuit.attack));
 assert.ok(!ships[3].pursuit.attack);
});

test('free aim identifies a hunter along the barrel, and return fire requires a firm track',()=>{
 const {g,ships,attack}=encounter(1500000,[100,250,400,1000]);
 step(g,1/60,{player:{...attack,targetId:null}});
 assert.ok(ships.slice(0,4).every(s=>s.pursuit.attack));
 assert.ok(!ships[4].pursuit.attack);
 const target=ships[0],track=g.tracks[target.id];
 assert.ok(!hunterCommand(g,target).returnFire,'wait for the signal');
 g.time+=.1;
 track.firm=false;
 assert.ok(!hunterCommand(g,target).returnFire);
 track.firm=true;
 assert.ok(hunterCommand(g,target).returnFire);
});
