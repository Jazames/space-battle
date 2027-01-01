import {createMissile} from '../src/missiles.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,snapshot} from '../src/sim.js';
import {advanceHeist,canIntercept,crossingCourse,aboveHorizon,aftEscape,hunterCommand,heistInput} from '../src/heist.js';
import {blast,destroy} from '../src/combat.js';
import {scale,add,sub,dot,cross,len,unit,rotate} from '../src/flight.js';
import {updateCrew,STANDARD_GRAVITY as G} from '../src/crew.js';
import {sampleFlight} from '../src/breakaway.js';
import {orbitalStep} from '../src/orbital.js';

const setup=()=>createGame('sedna-heist',{body:'Earth',models:{player:'Lonestar'}});
test('Sedna has 36 pursuers, an outer cordon and two crew with ordinary overload mechanics',()=>{
 const g=setup(),[p,...ships]=g.ships;
 assert.equal(g.environment.body,'Sedna');
 assert.equal(p.model,'white-cat');
 assert.equal(ships.length,36);
 assert.deepEqual(new Set(ships.map(s=>s.model)),new Set(['Fast-Burn-Liner','Lonestar','Tuf-Voyaging','Black-Cat']));
 assert.ok(ships.slice(0,24).filter(s=>dot(sub(s.position,p.position),g.environment.sunDirection)>0).length>12);
 assert.ok(ships.slice(24).every(s=>len(sub(s.position,p.position))>5e6&&dot(sub(s.position,p.position),g.environment.sunDirection)<0));
 assert.deepEqual(p.crew.map(m=>m.name),['Pilot','Ship’s doctor']);
 step(g,.1);assert.equal(g.time,0);
 for(const s of g.ships){
  const limit=s===p?5.5:4;
  assert.ok(s.crew.every(m=>m.toleranceG===limit));
  s.thrust=limit*G;updateCrew(s,10);assert.equal(s.strain,0);
  s.thrust=(limit+1)*G;updateCrew(s,1);assert.equal(s.strain,40);
 }
 step(g,.1,{player:{proceed:'intro',throttle:.6,targetId:ships[7].id,launch:true,missile:'emp'}});
 assert.ok(p.engineThrust>5.5*G);
 assert.equal(snapshot(g).contacts.length,33);
 assert.equal(g.tracks.player.id,ships[7].id);
 assert.equal(g.projectiles.length,0);
 assert.deepEqual(p.ammo,{conventional:0,nuclear:0,emp:0});
});
function clearFleet(){
 const g=setup(),[p,...ships]=g.ships;
 g.heist.phase='chase';g.heist.clock=500;
 p.position=add(p.position,scale(p.forward,6.1e6));p.velocity=scale(p.forward,8000);
 for(const s of ships){
  s.position=sub(p.position,scale(p.forward,150000));
  s.velocity=scale(p.forward,5000);
 }
 return g;
}
test('the breakaway, drive outage and Act 2 use one continuous flight with the surviving pursuers',()=>{
 const g=clearFleet(),[p,a,b]=g.ships;
 assert.equal(snapshot(g).heist.breakaway,undefined);
 p.engineThrust=5.5*G;
 // One fast ship ahead and off the escape course, and one destroyed.
 a.position=add(add(p.position,scale(p.forward,2e6)),scale(p.up,6e6));
 a.velocity=scale(p.forward,12000);
 b.destroyed=true;
 advanceHeist(g);
 const frame=snapshot(g);
 assert.equal(frame.heist.phase,'outage');
 const film=frame.heist.breakaway;
 const start=sampleFlight(film,0),end=sampleFlight(film,film.duration);
 assert.equal(start.length,36);
 assert.ok(start[1][0]>start[0][0]);
 assert.ok(!g.heist.cutoff[b.id]);
 const right=unit(p.velocity);
 const survivors=g.ships.filter(s=>!s.destroyed);
 for(const [i,s] of survivors.entries()){
  const [x,y]=end[i];
  assert.ok(Number.isFinite(y));
  assert.equal(x,dot(g.heist.cutoff[s.id].position,right));
  if(i)assert.ok(end[0][0]-x>5.9e6);
 }
 const expected=structuredClone(g.heist.cutoff.player);
 assert.ok(Math.abs(len(sub(expected.velocity,p.velocity))/film.duration-5.5*G)<.05);
 const twin=structuredClone(g);
 step(g,.1,{player:{fire:true,throttle:1}});
 assert.equal(g.time,frame.time);
 assert.deepEqual(p.position,frame.own.position);
 step(g,.1,{player:{proceed:'outage'}});
 step(twin,.1,{player:{proceed:'outage'}});
 assert.equal(g.heist.phase,'fight');
 const checkpoint=g.checkpoint;
 assert.equal(snapshot(g).heist.breakaway,undefined);
 assert.equal(checkpoint.heist.breakaway,undefined);
 assert.equal(checkpoint.heist.cutoff,undefined);
 assert.deepEqual(checkpoint.ships,twin.checkpoint.ships);
 const coast=Math.round(checkpoint.time-frame.time-film.duration);
 assert.ok(coast>=360);
 for(let t=0;t<coast;t++)Object.assign(expected,orbitalStep(expected.position,expected.velocity,1,g.environment.mu));
 assert.deepEqual(checkpoint.ships[0].position,expected.position);
 assert.deepEqual(checkpoint.ships[0].velocity,expected.velocity);
 assert.equal(checkpoint.ships[0].thrust,0);
 assert.equal(checkpoint.ships[2].destroyed,true);
});
test('escape requires intact sensors and drive, advances the coast and regroups interceptors',()=>{
 for(const damage of [p=>p.engines--,p=>p.sensorSuite.clusters[0].instruments.forEach(i=>i.health=0)]){
  const g=clearFleet();damage(g.ships[0]);advanceHeist(g);assert.equal(g.heist.phase,'defeat');
 }
 const g=clearFleet();advanceHeist(g);assert.equal(g.heist.phase,'outage');
 step(g,.1);assert.equal(g.time,0);
 step(g,.1,{player:{proceed:'outage',throttle:0}});
 assert.ok(g.time>360);assert.equal(g.heist.phase,'fight');
 assert.equal(g.heist.sweaty,undefined);
 const launcher=g.ships.find(s=>s.id===g.heist.launcher);
 assert.equal(launcher.model,'Lonestar');
 const [cat,...fleet]=g.checkpoint.ships;
 const inbound=fleet.filter(s=>{
  const gap=sub(cat.position,s.position);
  return len(gap)<1e6&&dot(gap,sub(s.velocity,cat.velocity))>0;
 });
 assert.ok(inbound.length>=5);
 assert.ok(len(sub(cat.position,launcher.position))<500000);
 for(const s of g.ships.slice(1)){
  g.heist.nextSalvo=0;
  g.tracks[s.id].position=add(s.position,[0,10000,0]);
  assert.equal(hunterCommand(g,s).launch,s===launcher);
 }
});
function ambush(){
 const g=setup(),p=g.ships[0];
 g.heist.phase='signal';p.hull=85;
 p.velocity=scale(p.forward,8000);
 step(g,.1,{player:{proceed:'signal'}});
 return g;
}
test('Act 3 opens at 4 g away from the group under Snark tracking',()=>{
 const g=ambush(),p=g.ships[0];
 assert.ok(g.checkpoint.ships.slice(1).every(s=>Math.abs(len(sub(s.position,g.checkpoint.ships[0].position))-600000)<1e-6));
 assert.equal(g.heist.phase,'ambush');
 assert.equal(g.ships.length,5);
 assert.equal(p.driveMode,'fusion');
 assert.ok(Math.abs(p.engineThrust-4*G)<1e-6);
 assert.ok(g.ships.slice(1).every(s=>dot(sub(p.position,s.position),p.properAcceleration)>0));
 assert.equal(g.checkpoint.ships[0].throttle,4/12);
 assert.equal(snapshot(g).contacts[0].name,'Mining torchship');
 assert.equal(g.ships.filter(s=>s.model==='Sweaty').length,1);
 assert.equal(p.ammo.nuclear,0);assert.equal(p.hull,85);
 assert.ok(g.time>600&&len(p.position)>4.8e6);
 assert.equal(snapshot(g).contacts.length,4);
 for(const target of g.ships.slice(1))target.sensorBlackout=10;
 step(g,.2);
 for(const target of g.ships.slice(1)){
  const tr=g.tracks[target.id];
  assert.deepEqual(tr.position,p.position);assert.deepEqual(tr.velocity,p.velocity);
  assert.equal(tr.uncertainty,0);assert.ok(tr.firm);
  assert.equal(hunterCommand(g,target).launch,false);
 }
 const s=g.ships.find(s=>s.id===g.heist.sweaty);
 s.railgunAlerts=[{owner:'player',id:1,arrivalAt:g.time+3}];
 const c=hunterCommand(g,s);assert.equal(c.launch,false);assert.ok(c.evading);
 const t=g.tracks[s.id];
 for(const n of [0,.5,1]){
  const v=aftEscape(t,()=>n);
  assert.ok(dot(v,t.forward)<0);
  assert.ok(dot(v,unit(cross(t.up,t.forward)))<-.4);
 }
});
test('Act 3 fires sustained railgun volleys with all four ships while White Cat burns straight',()=>{
 const g=ambush(),[player,boss,...escorts]=g.ships;
 for(let i=0;i<20;i++)step(g,1,{player:{throttle:4/12}});
 assert.equal(g.heist.phase,'ambush');
 assert.equal(player.hull,85);
 assert.ok(g.projectiles.every(p=>p.kind==='round'&&p.size==='medium'));
 const signals=s=>g.weaponSignals.filter(a=>a.owner===s.id).map(a=>a.time-g.checkpoint.time);
 const lead=signals(boss);
 assert.ok(lead.length>=12&&lead[0]>=4&&lead[0]<5);
 let previous=lead[0];
 for(const escort of escorts){
  const shots=signals(escort);
  assert.ok(shots.length>=8,'sustained fire from '+escort.model);
  assert.ok(shots[0]>previous+.8,'opening volleys must be staggered');
  assert.ok(shots[2]-shots[0]<1.5);
  assert.ok(shots[3]-shots[2]>=3.75);
  assert.ok(!escort.railgunOverheated);
  previous=shots[0];
 }
});
test('Act 3 escort brackets rotate about the predicted intercept and narrow at short range',()=>{
 const g=ambush(),s=g.ships[2],track=g.tracks[s.id];
 const aim=n=>{
  s.shotsFired=n;
  const c=hunterCommand(g,s);
  return scale(c.aimDirection,c.aimRange);
 };
 const center=aim(0),left=sub(aim(1),center),right=sub(aim(2),center);
 assert.ok(Math.abs(len(left)-1200)<1);
 assert.ok(dot(unit(left),unit(right))<-.999);
 assert.ok(Math.abs(dot(unit(left),unit(sub(aim(4),center)))-Math.SQRT1_2)<.01);
 track.position=add(s.position,scale(s.forward,40000));
 track.velocity=[...s.velocity];
 const near=len(sub(aim(1),aim(0)));
 assert.ok(near>0&&near<20);
});
test('a disabled Act 3 gun cannot fire or spend its next burst',()=>{
 const g=ambush(),s=g.ships[2],start=s.nextVolley;
 s.weapons=0;
 for(let i=0;i<9;i++)step(g,1);
 assert.equal(s.shotsFired??0,0);
 assert.equal(s.nextVolley,start);
 s.weapons=100;
 step(g,.4);
 assert.equal(s.shotsFired??0,0,'gun must traverse before firing');
 for(let i=0;i<180&&!s.shotsFired;i++)step(g,1/60);
 assert.equal(s.shotsFired,1);
 assert.ok(Math.abs(s.nextVolley-g.time-.45)<1e-6);
});
test('only a nearby pulse opens the ten-second escape, then Leela burns until blackout',()=>{
 for(const type of ['emp','nuclear']){
  const g=setup(),p=g.ships[0],h=g.heist;
  h.phase='fight';h.nextSalvo=100;
  blast(g,add(p.position,[2e6,0,0]),type,'player');advanceHeist(g);assert.equal(h.window,0);
  blast(g,add(p.position,[20000,0,0]),type,'player');advanceHeist(g);assert.equal(h.window,10);
  assert.equal(p.cameraBlackout,10);assert.equal(p.sensorBlackout,20);
  const before=[...p.forward];
  step(g,1,{player:{leela:true}});assert.equal(h.phase,'spin');assert.ok(len(sub(before,p.forward))>.1);
  step(g,1);step(g,1);step(g,.3);assert.ok(p.thrust>8*G);
  step(g,1);assert.equal(snapshot(g).status,'active');assert.equal(p.engineThrust,0);
  assert.equal(h.phase,'signal');
  const time=g.time;step(g,1);assert.equal(g.time,time);
  assert.ok(p.crew.every(m=>m.blackout>0));
  step(g,.1,{player:{proceed:'signal'}});
  assert.equal(h.phase,'ambush');
  assert.ok(p.crew.every(m=>m.blackout===0&&m.health>0));
 }
});

test('a CHAMP salvo opens one ten-second decision window and late requests do nothing',()=>{
 const g=setup(),p=g.ships[0],h=g.heist;
 h.phase='fight';
 const pulse=()=>{blast(g,p.position,'emp','hunter-1');advanceHeist(g);};
 pulse();
 for(let i=0;i<600;i++){
  if(i===120)pulse();
  heistInput(g,{},1/60);
 }
 assert.equal(h.window,0);
 heistInput(g,{leela:true},1/60);
 assert.equal(h.phase,'fight');
 pulse();assert.equal(h.window,10);
});

function incomingChamp(){
 const g=setup(),[p,hunter]=g.ships;
 Object.assign(g.heist,{phase:'fight',nextSalvo:100,lastBlast:0});
 const missile=createMissile(g,hunter,'emp',[0,0,1]);
 missile.burnRemaining=0;
 missile.position=add(p.position,[0,1000,1000]);
 missile.velocity=[...p.velocity];
 g.projectiles.push(missile);
 return {g,p,missile};
}

test('a nearby CHAMP stays live until shot down and pulses at interception',()=>{
 const {g,p,missile}=incomingChamp();
 step(g,.01);
 assert.ok(g.projectiles.includes(missile));
 assert.equal(p.sensorBlackout,0);
 assert.equal(g.heist.window,0);
 g.projectiles.push({id:g.nextId++,kind:'fragment',owner:p.id,size:'fine',age:0,
  position:add(missile.position,[-20,0,0]),velocity:add(missile.velocity,[4000,0,0]),radius:0});
 step(g,.01);
 assert.ok(!g.projectiles.includes(missile));
 const pulses=g.effects.filter(e=>e.type==='emp');
 assert.equal(pulses.length,1);
 assert.deepEqual(pulses[0].position,missile.position);
 assert.ok(p.sensorBlackout>0);
 assert.equal(g.heist.window,10);
 assert.equal(snapshot(g).status,'active');
 step(g,.01,{player:{leela:true}});
 assert.equal(g.heist.phase,'spin');
});

test('direct CHAMP impact permanently disables the player even during an escape window',()=>{
 const {g,p,missile}=incomingChamp();
 missile.position=add(p.position,scale(p.forward,120));
 missile.velocity=sub(p.velocity,scale(p.forward,8000));
 g.heist.window=5;
 step(g,.01);
 const s=snapshot(g);
 assert.equal(s.status,'defeat');
 assert.equal(s.heist.champHit,true);
 assert.equal(s.heist.window,0);
 assert.ok(!p.destroyed);
 for(let i=0;i<12;i++)step(g,1,{player:{leela:true,throttle:1,fire:true}});
 assert.equal(g.heist.phase,'defeat');
 assert.deepEqual([p.engines,p.weapons,p.sensors,p.thrust,p.damage.powerAvailable],[0,0,0,0,0]);
});

test('only destroying Sweaty triggers the final burn and victory',()=>{
 const g=ambush(),p=g.ships[0],h=g.heist;
 destroy(g,g.ships[2],'player');step(g,.1);
 assert.equal(h.phase,'ambush');assert.equal(h.window,0);
 assert.equal(snapshot(g).status,'active');
 const speed=len(p.velocity);
 destroy(g,g.ships.find(s=>s.id===h.sweaty),'player');step(g,.1);
 assert.equal(h.phase,'escape');assert.equal(snapshot(g).status,'active');
 for(let i=0;i<4;i++)step(g,1);
 assert.ok(p.engineThrust>50);assert.ok(len(p.velocity)>speed);
 for(let i=0;i<4;i++)step(g,1);
 assert.equal(snapshot(g).status,'victory');
});

test('coasting after the rescue brings three counter-orbiting Lonestars over the horizon at 30 seconds',()=>{
 const g=setup(),[p,...fleet]=g.ships,patrol=fleet.filter(s=>s.model==='Lonestar');
 assert.equal(p.throttle,0);
 assert.ok(Math.abs(dot(p.position,p.velocity))<1e-6);
 assert.ok(Math.abs(len(p.velocity)**2-g.environment.mu/len(p.position))<1e-6);
 assert.equal(patrol.length,3);
 assert.deepEqual(fleet.filter(s=>!aboveHorizon(p.position,s.position,g.environment.radius)),patrol);
 for(const s of fleet.slice(3))assert.ok(len(sub(s.position,p.position))>900000);
 for(let i=0;i<29;i++)step(g,1,{player:{proceed:'intro'}});
 step(g,.95,{player:{targetId:patrol[0].id}});
 const before=snapshot(g);
 assert.equal(before.contacts.length,33);
 for(const s of patrol){
  assert.ok(!before.ships.some(c=>c.id===s.id));
  assert.notEqual(before.contact.id,s.id);
  assert.equal(s.throttle,0);
  assert.equal(g.tracks[s.id].firm,false);
 }
 step(g,.1);
 assert.equal(snapshot(g).contacts.length,36);
 for(const s of patrol)assert.ok(g.heist.contacts[s.id].firm);
});

test('escape depends on intercept reach, even with a ship ahead of White Cat',()=>{
 const g=clearFleet(),[p,s]=g.ships;
 p.engineThrust=5.5*G;
 s.position=add(p.position,scale(p.forward,150000));
 assert.equal(canIntercept(p,s),true);
 advanceHeist(g);assert.equal(g.heist.phase,'chase');
 assert.equal(g.heist.escapeGoal,'Evade interception');
 s.position=add(s.position,scale(p.up,200000));
 assert.ok(dot(sub(s.position,p.position),p.velocity)>0);
 assert.equal(canIntercept(p,s),false);
 advanceHeist(g);assert.equal(g.heist.phase,'outage');
});

test('a bound orbit does not win even if no pursuer can intercept',()=>{
 const g=setup();g.heist.phase='chase';
 for(const s of g.ships.slice(1))s.weapons=0;
 advanceHeist(g);
 assert.equal(g.heist.phase,'chase');
});

test('Act 1 accepts escape at 4,766 km after five minutes if the swarm is falling behind',()=>{
 const g=clearFleet(),h=g.heist,p=g.ships[0];
 h.clock=299.99;advanceHeist(g);assert.equal(h.phase,'chase');
 assert.match(snapshot(g).heist.escapeGoal,/1 s$/);
 for(const ship of g.ships)ship.position=sub(ship.position,scale(p.forward,1334000));
 h.clock=300;
 advanceHeist(g);assert.equal(h.phase,'outage');
});

test('failure runs three seconds of effects and retries each encounter with original damage and ammo',()=>{
 for(const [page,phase] of [['intro','chase'],['outage','fight'],['signal','ambush']]){
  const g=page==='outage'?clearFleet():setup();
  g.heist.phase=page;
  const p=g.ships[0];
  const carrier=(page==='signal'?g.heist.reserve:g.ships).find(s=>s.model==='Fast-Burn-Liner');
  carrier.ammo.nuclear=2;p.hull=86;
  step(g,.05,{player:{proceed:page}});
  const t=g.time;
  carrier.ammo.nuclear=0;
  destroy(g,p,'enemy');step(g,.05);
  assert.equal(g.heist.phase,'defeat');
  for(let i=0;i<2;i++)step(g,1,{player:{proceed:'defeat'}});
  assert.ok(snapshot(g).heist.failureAge>=2);
  assert.ok(g.effects.some(e=>e.destroyedShip==='player'));
  assert.equal(g.heist.phase,'defeat');
  step(g,1);
  assert.ok(snapshot(g).heist.failureAge>=3-1e-8);
  step(g,.05,{player:{proceed:'defeat',throttle:0}});
  if(phase==='ambush')assert.equal(g.ships[0].throttle,4/12);
  assert.equal(g.heist.phase,phase);
  assert.ok(Math.abs(g.time-t)<.1);
  assert.equal(g.ships.find(s=>s.id===carrier.id).ammo.nuclear,2);
  assert.equal(g.ships[0].ammo.nuclear,0);
  assert.equal(g.ships[0].hull,86);
  assert.equal(g.ships[0].destroyed,false);
  assert.ok(Object.values(g.heist.contacts).includes(g.tracks.player));
 }
});

test('three marginal limb routes have overlapping intercepts and no open straight dash',()=>{
 const [p,...fleet]=setup().ships;
 const guards=fleet.filter(s=>!s.behindSedna);
 function threats(az,el){
  const tilt=el*Math.PI/180;
  const forward=add(scale(rotate(p.forward,p.up,az*Math.PI/180),Math.cos(tilt)),scale(p.up,Math.sin(tilt)));
  const burn={...p,forward,engineThrust:5.5*G};
  return guards.filter(s=>canIntercept(burn,s)).length;
 }
 for(let az=0;az<360;az+=10){
  for(let el=-30;el<=90;el+=10)assert.ok(threats(az,el)>=2,'unopposed heading '+az+' / '+el);
 }
 for(const az of [60,180,340])assert.equal(threats(az,-30),2);
 for(const az of [0,120,270])assert.ok(threats(az,-30)>2);
 assert.ok(threats(0,0)>=5&&threats(0,90)>=5);
});

test('a pursuer leads an accelerating crossing target before getting in firing range',()=>{
 const g=setup(),s=g.ships[5];
 g.heist.phase='chase';
 s.forward=[1,0,0];s.up=[0,1,0];
 Object.assign(g.tracks[s.id],{firm:true,position:add(s.position,[1e6,0,0]),velocity:s.velocity,acceleration:[0,12,0]});
 const orders=hunterCommand(g,s);
 assert.ok(orders.pitch>.3);
 assert.ok(!orders.fire&&!orders.launch);
 const tr=g.tracks[s.id];
 tr.position=add(s.position,[200001,0,0]);
 assert.equal(hunterCommand(g,s).closePass,false);
 tr.position=add(s.position,[200000,0,0]);
 const pass=hunterCommand(g,s);
 assert.equal(pass.closePass,true);
 assert.equal(pass.shot.size,'fine');
 tr.firm=false;
 assert.ok(!hunterCommand(g,s).closePass);
});

test('pursuit solves the earliest reachable crossing even for a very short opening',()=>{
 // A faster accelerating target is reachable for only 40 ms at ~180 s.
 const thrust=4*G,extra=1.5*G,mid=180,half=.02;
 const r=[.5*extra*(mid**2-half**2),0,0],v=[-mid*extra,0,0],a=[thrust+extra,0,0];
 const course=crossingCourse(r,v,a,thrust);
 assert.ok(Math.abs(Math.sqrt(2*len(course)/thrust)-(mid-half))<1e-5);
 const long=crossingCourse([0,0,.5*thrust*800**2],[0,0,0],[0,0,0],thrust);
 assert.ok(Math.abs(Math.sqrt(2*len(long)/thrust)-800)<1e-6);
});

test('a hunter leads a sustained lateral burn even while evading fire',()=>{
 const g=setup(),s=g.ships[5],tr=g.tracks[s.id];
 g.heist.phase='chase';
 s.forward=[1,0,0];s.up=[0,1,0];s.gravity=[0,0,0];
 Object.assign(tr,{position:add(s.position,[1e6,0,0]),velocity:s.velocity,acceleration:[0,15,0]});
 const chase=hunterCommand(g,s);
 assert.ok(Math.abs(chase.pitch-2*15/(4*G))<1e-6);
 s.pursuit.dodge={direction:[0,0,1],distance:5000,until:100,turnAt:50};
 const dodge=hunterCommand(g,s);
 assert.ok(dodge.evading&&dodge.pitch>.7&&Math.abs(dodge.yaw)>.01);
 assert.ok(dodge.throttle<=4/12);
 tr.acceleration=[0,-15,0];
 assert.ok(hunterCommand(g,s).pitch<-.7);
});

test('chase uses the track at the current tick without changing the stored observation',()=>{
 const g=setup(),s=g.ships[5],tr=g.tracks[s.id];
 g.heist.phase='chase';g.heist.lastSample=5;g.time=5.08;
 const position=add(s.position,[200500,0,0]);
 Object.assign(tr,{position,velocity:[-10000,0,0],acceleration:[50,0,0],time:4.99});
 s.velocity=[0,0,0];
 assert.equal(hunterCommand(g,s,5).closePass,false);
 assert.equal(hunterCommand(g,s).closePass,true);
 assert.deepEqual(tr.position,position);
 assert.equal(tr.velocity[0],-10000);
});

test('Act 1 hunters fire independently of alerts and only dodge hostile fire within reach',()=>{
 const g=setup(),[p,...fleet]=g.ships;
 g.heist.phase='chase';
 const group=fleet.slice(3,7);
 for(const [i,s] of group.entries()){
  s.position=add(p.position,scale(p.forward,[40000,80000,200000,320000][i]));
  s.velocity=[...p.velocity];
  const initial=hunterCommand(g,s);
  assert.equal(!!initial.closePass,i<3);
  assert.ok(!initial.evading);
  s.railgunAlerts=[{owner:group[1].id,id:1,position:p.position,firedAt:0}];
  const friendly=hunterCommand(g,s);
  assert.equal(!!friendly.closePass,i<3);
  assert.ok(!friendly.evading);
 }
 g.time=.1;
 for(const [i,s] of group.entries()){
  s.railgunAlerts.push({owner:'player',id:2,position:p.position,firedAt:0,arrivalAt:5});
  const orders=hunterCommand(g,s);
  assert.equal(!!orders.closePass,i<3);
  assert.equal(orders.evading,i<3);
  assert.ok(orders.throttle<=4/12);
  assert.ok(!orders.launch);
 }
 g.time=30;
 assert.ok(!hunterCommand(g,group[0]).evading);
 assert.ok(hunterCommand(g,group[0]).closePass);
});

test('Act 2 first salvo waits for actual fusion thrust, then fires at 20 seconds even outside 500 km',()=>{
 const g=clearFleet(),[p,s]=g.ships;
 g.ships=[p,s];s.behindSedna=false;
 g.heist.phase='fight';g.heist.launcher=s.id;g.heist.nextSalvo=null;g.heist.openingSalvo=true;
 s.position=add(p.position,scale(p.forward,800000));s.velocity=[...p.velocity];
 Object.assign(g.tracks[s.id],{position:p.position,velocity:p.velocity,firm:true});
 for(let i=0;i<22;i++)step(g,1,{player:{throttle:0}});
 assert.equal(g.heist.nextSalvo,null);assert.equal(s.ammo.emp,8);
 const start=g.time;
 step(g,1,{player:{throttle:4/12}});
 assert.ok(Math.abs(g.heist.nextSalvo-start-20)<1e-6);
 for(let i=0;i<18;i++)step(g,1,{player:{throttle:0}});
 assert.equal(s.ammo.emp,8);
 step(g,1,{player:{throttle:4/12}});
 assert.equal(s.ammo.emp,7);
 assert.ok(Math.abs(g.projectiles.find(m=>m.kind==='missile').launchedAt-start-20)<1e-6);
 assert.equal(g.heist.remaining,0);
 assert.ok(Math.abs(g.heist.nextSalvo-start-65)<1e-6);
 for(let i=0;i<7;i++)step(g,1);
 assert.equal(s.ammo.emp,7);

});

test('fast coasting contacts stay steady between 10 Hz sensor samples',()=>{
 const g=ambush(),p=g.ships[0],target=g.ships[1];
 p.velocity=target.velocity=[23000,0,0];
 step(g,.3,{player:{throttle:0}}); // acquire the new relative velocity
 for(let i=0;i<25;i++){
  step(g,1/60,{player:{throttle:0}});
  const view=snapshot(g),track=view.contacts.find(c=>c.id===target.id);
  assert.ok(len(sub(track.position,target.position))<5,'contact jumped between readings');
  assert.equal(track.observationTime,g.heist.contacts[target.id].time);
 }
});

test('Act 2 counts only active incoming missiles when limiting subsequent salvos',()=>{
 const g=setup(),other=g.ships[1],h=g.heist,ship=g.ships.find(s=>s.model==='Fast-Burn-Liner');
 Object.assign(h,{phase:'fight',launcher:ship.id,nextSalvo:0,openingSalvo:false});
 g.tracks[ship.id].position=add(ship.position,[0,0,100000]);
 const incoming=()=>createMissile(g,ship,'emp',ship.forward);
 g.projectiles=[incoming(),incoming(),incoming(),{...incoming(),kind:'missile-debris'},{...createMissile(g,other,'emp',other.forward),targetId:ship.id}];
 assert.equal(hunterCommand(g,ship).launch,false);
 g.projectiles.shift();
 assert.equal(hunterCommand(g,ship).launch,true);
 assert.equal(h.remaining,0);
 assert.equal(h.nextSalvo,45);
});

test('the Act 3 group closes on a straight 5 g escape burn in about three minutes',()=>{
 const g=ambush(),[p,...ships]=g.ships;
 // Isolate the approach from damage, projectile dodges and victory.
 for(const s of ships)s.weapons=0;
 const minimum=ships.map(()=>({distance:Infinity}));
 for(let t=1;t<=190;t++){
  step(g,1,{player:{throttle:5/12}});
  for(const [i,s] of ships.entries()){
   const distance=len(sub(s.position,p.position));
   if(distance<minimum[i].distance)minimum[i]={distance,t};
  }
 }
 for(const {distance,t} of minimum){
  assert.ok(t>=175&&t<=185,'closest pass at '+t+' s');
  assert.ok(distance<12000,'miss distance '+distance+' m');
 }
});
