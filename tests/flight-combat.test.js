import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {controlFlight,aiCommand,dot,len,sub} from '../src/flight.js';
import {blast,destroy,penetrate} from '../src/combat.js';
import {diskVisibility,solarVisibility,axisOrientation} from '../src/celestial-geometry.js';
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
test('persistent fusion throttle, attitude and immediate cutoff',()=>{const g=createGame();step(g,.1,{player:{throttle:.6,yaw:1}});const s=g.ships[0];assert.ok(s.forward[0]<0);step(g,.1);near(s.throttle,.6);near(s.engineThrust,.6*12*9.80665);s.blackout=2;step(g,.1,{player:{throttle:0}});near(s.engineThrust,0);});
test('camera control uses supplied camera axes and preserves orthonormal attitude',()=>{const a=createGame().ships[0],b=structuredClone(a);controlFlight(a,{yaw:1},1);controlFlight(b,{yaw:1,controlFrame:'camera',cameraUp:[1,0,0]},1);assert.ok(Math.abs(a.forward[0])>.4);assert.ok(Math.abs(b.forward[1])>.4);near(dot(b.forward,b.up),0);near(len(b.forward),1);});
test('barrel slew rates and authored carriage stops limit mouse aim',()=>{const s=createGame().ships[0];controlFlight(s,{aimDirection:[1,0,0]},.1);assert.ok(s.gunElevation<=.042000001);assert.ok(Math.abs(s.gunAzimuth)<=.07000001);assert.ok(s.gunError>1);for(let i=0;i<300;i++)controlFlight(s,{aimDirection:[-1,0,0]},.1);assert.ok(s.gunAzimuth>=-Math.PI/18&&s.gunAzimuth<=19*Math.PI/18);});
test('shots follow the actual barrel while it is still traversing',()=>{const g=createGame();step(g,1/60,{player:{aimDirection:[1,0,0],fire:true,shot:{delay:1}}});const s=g.ships[0],p=g.projectiles[0],v=sub(p.velocity,p.launchVelocity);assert.ok(v[2]>3990);assert.ok(v[0]<80);assert.ok(s.gunError>1);});
test('fragmentation emits individual shards with size-dependent coverage',()=>{for(const [size,count] of [['fine',1536],['medium',512],['large',30]]){const g=createGame();step(g,.1,{player:{fire:true,shot:{size,delay:0,dispersion:.03}}});assert.equal(g.projectiles.length,count);assert.ok(g.projectiles.every(p=>p.kind==='fragment'));assert.equal(new Set(g.projectiles.map(p=>p.id)).size,count);assert.ok(new Set(g.projectiles.map(p=>p.velocity[0])).size>1);}});
test('blind estimates and AI commands are unchanged by hidden maneuvers',()=>{const a=createGame('duel');step(a,.1);for(const s of a.ships)s.sensorBlackout=10;const b=structuredClone(a);b.ships[0].position[0]+=500000;b.ships[0].velocity[1]+=1000;step(a,.2);step(b,.2);assert.deepEqual(a.tracks.enemy,b.tracks.enemy);assert.deepEqual(aiCommand(a.ships[1],a.tracks.enemy,a.time),aiCommand(b.ships[1],b.tracks.enemy,b.time));assert.deepEqual(snapshot(a,'enemy').contact.position,snapshot(b,'enemy').contact.position);});
test('all three missile payloads launch with finite ammunition and cooldown',()=>{for(const missile of ['conventional','nuclear','emp']){const g=createGame('training',{models:{player:'Heian-Maru'}}),before=g.ships[0].ammo[missile];step(g,.1,{player:{launch:true,missile}});assert.equal(g.projectiles.length,1);assert.equal(g.projectiles[0].payload,missile);assert.equal(g.ships[0].ammo[missile],before-1);step(g,.1,{player:{launch:true,missile}});assert.equal(g.projectiles.length,1);}});
test('EMP blinds distant ships without hull damage; nuclear damage is local',()=>{const g=createGame(),far=g.ships[1];blast(g,g.ships[0].position,'emp','player');assert.equal(far.hull,100);assert.ok(far.sensorBlackout>0);blast(g,g.ships[0].position,'nuclear','player');assert.equal(far.hull,100);assert.equal(g.ships[0].hull,0);assert.ok(far.sensorBlackout>0);});
test('ship destruction cascades once and effects expire after outcome',()=>{const g=createGame();g.ships[1].position=[...g.ships[0].position];destroy(g,g.ships[0],'enemy');assert.equal(g.status,'draw');assert.equal(g.events.filter(e=>e.type==='destroyed').length,2);for(let i=0;i<9;i++)step(g,1);assert.equal(g.effects.length,0);});

test('eclipse geometry handles unobstructed, partial and total solar disks',()=>{near(diskVisibility(1,2,0),0);near(diskVisibility(1,1,3),1);assert.ok(diskVisibility(1,1,1)>0&&diskVisibility(1,1,1)<1);const bodies=[{id:'Sun',position:[100,0,0],radius:10},{id:'moon',position:[50,0,0],radius:10}];near(solarVisibility([0,0,0],bodies),0);near(solarVisibility([0,0,0],bodies,'moon'),1);});
test('date-driven axial spin produces an orthonormal rotating frame',()=>{const a=axisOrientation({north:{x:0,y:0,z:1},ra:0,spin:0}),b=axisOrientation({north:{x:0,y:0,z:1},ra:0,spin:90});near(dot(a.x,b.x),0);near(dot(a.x,a.y),0);near(len(a.z),1);});

test('forward and rear overtravel aim across the carriage blind side',()=>{
 for(const angle of [5,10,15,20,160,165,170,175]){
  const s=createGame().ships[0],r=angle*Math.PI/180;
  const desired=[Math.sin(r),0,Math.cos(r)];
  for(let i=0;i<400;i++)controlFlight(s,{aimDirection:desired},.05);
  assert.ok(s.gunError<1e-6,'unreachable aim at '+angle+' degrees: '+s.gunError);
  assert.ok(s.gunElevation>=-Math.PI/9-1e-9&&s.gunElevation<=10*Math.PI/9+1e-9);
 }
});

test('railgun reaches the full 20 degree forward cone from either carriage stop',()=>{
 for(const start of [-Math.PI/18,19*Math.PI/18])for(const degrees of [0,5,10,15,20])for(let bearing=0;bearing<360;bearing+=5){
  const s=createGame().ships[0],angle=degrees*Math.PI/180,az=bearing*Math.PI/180;
  s.gunAzimuth=start;
  const desired=[Math.sin(angle)*Math.sin(az),Math.sin(angle)*Math.cos(az),Math.cos(angle)];
  for(let i=0;i<240;i++)controlFlight(s,{aimDirection:desired},.05);
  assert.ok(s.gunError<1e-6,'forward cone '+degrees+' deg, bearing '+bearing+' deg, start '+start);
 }
});

test('railgun launches at 8 km/s relative to the ship',()=>{
 const g=createGame();step(g,.001,{player:{fire:true,shot:{delay:1}}});
 const p=g.projectiles[0];assert.ok(Math.abs(len(sub(p.velocity,p.launchVelocity))-8000)<.01);
});

test('ship nuclear cloud carries a copied detonation velocity and fixed emission position',()=>{const g=createGame(),s=g.ships[1];s.velocity=[1200,-300,80];const initial=[...s.position];destroy(g,s,'player');const e=g.effects.find(e=>e.type==='nuclear');assert.deepEqual(e.velocity,[1200,-300,80]);s.velocity[0]=9999;step(g,.5);for(let i=0;i<3;i++)near(e.position[i],initial[i]+[1200,-300,80][i]*.5,1e-6);assert.deepEqual(e.emissionPosition,initial);});

test('screen steering moves the nose in requested screen directions from front and rear views',()=>{const axes={cameraForward:[0,0,1],cameraUp:[0,1,0],cameraRight:[-1,0,0]};for(const facing of [1,-1])for(const [key,axis] of [['yaw',axes.cameraRight],['pitch',axes.cameraUp]])for(const sign of [-1,1]){const s=createGame().ships[0];s.forward=[0,0,facing];s.up=[0,1,0];const before=[...s.forward];controlFlight(s,{controlFrame:'camera',...axes,[key]:sign},.3);assert.ok(dot(s.forward.map((v,i)=>v-before[i]),axis)*sign>.01);}});

test('screen-mode roll stays about the ship nose even while looking from the side',()=>{const s=createGame().ships[0],f=[...s.forward],up=[...s.up];controlFlight(s,{controlFrame:'camera',cameraForward:[1,0,0],cameraUp:[0,1,0],cameraRight:[0,0,1],roll:1},.5);assert.ok(len(s.forward.map((v,i)=>v-f[i]))<.001);assert.ok(len(s.up.map((v,i)=>v-up[i]))>.1);});

test('screen turns pass broadside and both directions work at a side or pole view',()=>{
 const axes={controlFrame:'camera',cameraForward:[0,0,1],cameraUp:[0,1,0],cameraRight:[-1,0,0]};
 for(const [key,axis] of [['yaw',axes.cameraRight],['pitch',axes.cameraUp]]){
  for(const sign of [-1,1]){
   const s=createGame().ships[0];s.forward=[...axis];s.up=key==='yaw'?[0,1,0]:[0,0,1];
   controlFlight(s,{...axes,[key]:sign},.4);
   assert.ok(sign*s.forward[2]<-.05);
  }
  const s=createGame().ships[0];s.forward=[0,0,1];s.up=[0,1,0];
  for(let i=0;i<240;i++)controlFlight(s,{...axes,[key]:1},1/60);
  assert.ok(s.forward[2]<-.3);
  const before=dot(s.forward,axis);
  for(let i=0;i<60;i++)controlFlight(s,{...axes,[key]:-1},1/60);
  assert.ok(dot(s.forward,axis)<before-.1);
 }
});
