import test from 'node:test';import assert from 'node:assert/strict';
import {latestShooter,firstThreat,missileTracks,updateAttackAlerts} from '../src/attack-alerts.js';
import {createGunneryHUD} from '../src/gunnery-hud.js';
import {createGame,snapshot} from '../src/sim.js';import {recordProjectiles} from '../src/sensors.js';
test('missile warning starts at detection, works with IR-only bearings, and excludes friendly missiles',()=>{
 const g=createGame(),own=g.ships[0];g.projectiles=[{id:999,owner:'enemy',kind:'missile',burning:true,position:own.position.map((v,i)=>v+(i===2?1000:0)),velocity:[0,0,-100],forward:[0,0,-1]}];recordProjectiles(g);
 assert.equal(snapshot(g).missileWarnings.length,0,'no instantaneous warning before light arrival');
 g.time=.1;assert.deepEqual(snapshot(g).missileWarnings,[{id:999,bearingOnly:false}]);assert.equal(snapshot(g,'enemy').missileWarnings.length,0);
 for(const c of own.sensorSuite.clusters)for(const i of c.instruments)if(i.band!=='mid-ir')i.health=0;
 assert.deepEqual(snapshot(g).missileWarnings,[{id:999,bearingOnly:true}]);assert.ok(firstThreat(snapshot(g)).bearing);assert.equal(missileTracks(snapshot(g)).length,0);assert.equal(snapshot(g).projectiles.length,0,'bearing warning does not expose a hidden position');
 own.sensorBlackout=1;assert.equal(snapshot(g).missileWarnings.length,0);
 own.sensorBlackout=0;for(const c of own.sensorSuite.clusters)for(const i of c.instruments)i.health=0;assert.equal(snapshot(g).missileWarnings.length,0);
});

test('combat selects the nearest hostile missile and solves its intercept',()=>{
 const s=snapshot(createGame()),o=s.own;
 const missile=(id,range,owner='enemy')=>({id,owner,kind:'missile',burning:true,forward:[0,0,-1],position:o.position.map((v,i)=>v+(i===2?range:0)),velocity:o.velocity});
 s.projectiles=[missile(1,10,o.id),missile(2,9000),missile(3,3000)];
 s.missileWarnings=[{id:2},{id:3}];
 assert.equal(firstThreat(s).id,3);
 const hud=createGunneryHUD({getContext(){}},{});
 hud.select(3);
 const aim=hud.aim(s);
 assert.ok(aim.locked&&aim.range>0);
 assert.equal(aim.target.kind,'missile');
 assert.ok(Math.abs(aim.target.acceleration[2]+20*9.80665-o.gravity[2])<1e-6);
 s.projectiles[2].burnRemaining=150;
 assert.ok(Math.abs(firstThreat(s).acceleration[2]+24*9.80665-o.gravity[2])<1e-6);
});
test('other pilots can see a missile without receiving its target or an incoming warning',()=>{
 const g=createGame('multiplayer',{models:{guest2:'Heian-Maru'}}),o=g.ships[0];
 const missile=(id,targetId,range)=>({id,targetId,owner:'enemy',kind:'missile',burning:true,
  position:o.position.map((v,i)=>i===2?v+range:v),velocity:o.velocity,forward:[0,0,-1]});
 g.projectiles=[missile(31,'guest2',1000),missile(32,o.id,2000)];
 recordProjectiles(g);g.time=.1;
 const s=snapshot(g);
 assert.deepEqual(s.missileWarnings,[{id:32,bearingOnly:false}]);
 assert.equal(firstThreat(s).id,32);
 assert.deepEqual(missileTracks(s).map(p=>p.id),[31,32]);
 assert.ok(s.projectiles.every(p=>p.targetId===undefined));
 assert.deepEqual(snapshot(g,'guest2').missileWarnings.map(w=>w.id),[31]);
 for(const c of o.sensorSuite.clusters)for(const i of c.instruments)if(i.band!=='mid-ir')i.health=0;
 const bearing=snapshot(g);
 assert.deepEqual(bearing.missileWarnings,[{id:32,bearingOnly:true}]);
 assert.equal(firstThreat(bearing).id,32);
});
test('a missile takes priority over a brief railgun pulse until it clears',()=>{
 const nodes={attackFrame:{},missileWarning:{},railgunWarning:{}};
 const previous=globalThis.document;
 globalThis.document={getElementById:id=>nodes[id]};
 try{
  const s={status:'active',time:1,railgunAlerts:[{observedAt:0}]};
  updateAttackAlerts(s);assert.equal(nodes.attackFrame.className,'rail');
  s.missileWarnings=[{id:4}];updateAttackAlerts(s);assert.equal(nodes.attackFrame.className,'missile');
  s.time=40;updateAttackAlerts(s);assert.ok(nodes.railgunWarning.hidden&&!nodes.missileWarning.hidden);
  s.missileWarnings=[];updateAttackAlerts(s);assert.equal(nodes.attackFrame.className,'');
 }finally{globalThis.document=previous;}
});

test('railgun focus selects the latest shooter or looks at the flash without a firm track',()=>{
 const s={time:5,own:{id:'player'},contacts:[{id:'b',firm:true,position:[10,0,0]}],
  railgunAlerts:[{owner:'a',observedAt:4},{owner:'b',observedAt:4.5,position:[9,0,0]}]};
 assert.equal(latestShooter(s),s.contacts[0]);
 s.contacts[0].firm=false;
 assert.deepEqual(latestShooter(s),{position:[9,0,0]});
 s.time=7;assert.equal(latestShooter(s),null);
});
