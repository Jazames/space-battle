import {playerShot} from '../src/ballistics.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {predictedIntercept,initializeFlight} from '../src/flight.js';
import {orbitalGravity,orbitalStep} from '../src/orbital.js';
import {muzzlePosition} from '../src/ship-geometry.js';
const mu=3.986004418e14,speed=8000;
function advance(p,v,t){let state={position:p,velocity:v};const n=Math.ceil(t*60);for(let i=0;i<n;i++)state=orbitalStep(state.position,state.velocity,t/n,mu);return state.position;}
test('numerical orbital aim intersects an independently integrated curved target after 90 seconds',()=>{
 const radius=7e6,angle=.35,velocity=Math.sqrt(mu/radius);
 const own={position:[radius,0,0],velocity:[0,velocity,0],orbitMu:mu};
 initializeFlight(own,[0,1,0]);own.gravity=orbitalGravity(own.position,mu);
 const track={position:[radius*Math.cos(angle),radius*Math.sin(angle),0],velocity:[-velocity*Math.sin(angle),velocity*Math.cos(angle),0]};track.acceleration=orbitalGravity(track.position,mu);
 const started=performance.now(),lead=predictedIntercept(own,track,speed),duration=performance.now()-started;
 assert.ok(lead.time>90);assert.ok(lead.reachable);
 const round=advance(muzzlePosition(own),own.velocity.map((v,i)=>v+speed*lead.direction[i]),lead.time);
 const target=advance(track.position,track.velocity,lead.time);
 assert.ok(Math.hypot(...round.map((v,i)=>v-target[i]))<2,'predicted round crosses hull within two metres');
 assert.ok(duration<1000,'single long orbital solve stays bounded');
});
test('shared Verlet integration conserves a circular orbit over a long forecast',()=>{
 const radius=7e6,velocity=Math.sqrt(mu/radius),end=advance([radius,0,0],[0,velocity,0],1800);
 assert.ok(Math.abs(Math.hypot(...end)-radius)<.01);
});
import {createGame,step} from '../src/sim.js';
test('a fired long orbital round survives and strikes the simulated target hull',()=>{
 const g=createGame('training',{body:'Earth',altitudeKm:629}),own=g.ships[0],target=g.ships[1],radius=7e6,angle=.2,velocity=Math.sqrt(mu/radius);
 own.position=[radius,0,0];own.velocity=[0,velocity,0];own.gravity=orbitalGravity(own.position,mu);
 target.position=[radius*Math.cos(angle),radius*Math.sin(angle),0];target.velocity=[-velocity*Math.sin(angle),velocity*Math.cos(angle),0];target.gravity=orbitalGravity(target.position,mu);target.acceleration=[...target.gravity];
 for(let i=0;i<8;i++)initializeFlight(own,predictedIntercept(own,target).direction);
 const lead=predictedIntercept(own,target);assert.ok(lead.time>90);
 Object.assign(g.tracks.player,{position:[...target.position],velocity:[...target.velocity],acceleration:[...target.acceleration]});
 step(g,.001,{player:{fire:true,throttle:0,aimRange:lead.distance,shot:playerShot(lead.distance,100,'medium')},enemy:{throttle:0}});
 assert.ok(g.projectiles.length>0);let hit=false;
 for(let i=0;i<Math.ceil(lead.time+2);i++){step(g,1,{player:{throttle:0},enemy:{throttle:0}});hit ||= g.effects.some(e=>e.type==='impact'&&e.owner==='player');}
 assert.ok(hit,'curved trajectory must intersect the real simulation hull');
});
import {differentialGravity,parentPosition} from '../src/orbital.js';
import {createEnvironment} from '../src/astronomy.js';
import {AstroTime,JupiterMoons,GeoMoon} from '../vendor/astronomy.js';
test('third-body field subtracts origin acceleration and has correct tidal signs',()=>{
 assert.deepEqual(differentialGravity([0,0,0],[1e8,0,0],1e15),[0,0,0]);
 const along=differentialGravity([1000,0,0],[1e8,0,0],1e15),across=differentialGravity([0,1000,0],[1e8,0,0],1e15);
 assert.ok(along[0]>0);assert.ok(across[1]<0);
 assert.ok(Math.abs(along[0]/(2*1e15*1000/1e24)-1)<.0001);
 assert.ok(Math.abs(across[1]/(-1e15*1000/1e24)-1)<.0001);
});
test('moving parent samples follow independent exact ephemeris throughout long forecasts',()=>{
 for(const body of ['Moon','Io','Europa','Ganymede','Callisto']){
  const context=createEnvironment({body}).gravityContext;
  for(const seconds of [0,123.45,1200,12000]){
   const t=AstroTime.FromTerrestrialTime(context.tt+seconds/86400),v=body==='Moon'?GeoMoon(t):JupiterMoons(t)[body.toLowerCase()],exact=[-v.x*149597870700,-v.y*149597870700,-v.z*149597870700],sample=parentPosition(context,seconds);
   assert.ok(Math.hypot(...sample.map((v,i)=>v-exact[i]))<3,body+' parent interpolation stays within three metres');
  }
  assert.ok(Math.hypot(...parentPosition(context,1200).map((v,i)=>v-parentPosition(context)[i]))>1e6);
 }
});
test('long Galilean intercept hits actual simulation using the moving Jupiter differential field',()=>{
 const g=createGame('training',{body:'Europa'}),own=g.ships[0],target=g.ships[1],radius=g.environment.radius+500000,angle=.65,velocity=Math.sqrt(g.environment.mu/radius);
 own.position=[radius,0,0];own.velocity=[0,velocity,0];own.gravity=orbitalGravity(own.position,g.environment.mu,own.gravityContext);
 target.position=[radius*Math.cos(angle),radius*Math.sin(angle),0];target.velocity=[-velocity*Math.sin(angle),velocity*Math.cos(angle),0];target.gravity=orbitalGravity(target.position,g.environment.mu,target.gravityContext);target.acceleration=[...target.gravity];
 for(let i=0;i<8;i++)initializeFlight(own,predictedIntercept(own,target).direction);
 const lead=predictedIntercept(own,target);assert.ok(lead.time>90);
 Object.assign(g.tracks.player,{position:[...target.position],velocity:[...target.velocity],acceleration:[...target.acceleration]});
 step(g,.001,{player:{fire:true,throttle:0,aimRange:lead.distance,shot:playerShot(lead.distance,100,'medium')},enemy:{throttle:0}});
 let hit=false;for(let i=0;i<Math.ceil(lead.time+2);i++){step(g,1,{player:{throttle:0},enemy:{throttle:0}});hit ||= g.effects.some(e=>e.type==='impact'&&e.owner==='player');}
 assert.ok(hit,'moving-parent prediction and real simulation must share the trajectory');
});
test('Galilean numerical aim agrees with independent RK4 and exact unsampled Jupiter ephemeris',()=>{
 const environment=createEnvironment(),context=environment.gravityContext,r=environment.radius+500000,v=Math.sqrt(environment.mu/r),angle=.65;
 const own={position:[r,0,0],velocity:[0,v,0],orbitMu:environment.mu,gravityContext:context};initializeFlight(own,[0,1,0]);own.gravity=orbitalGravity(own.position,own.orbitMu,context);
 const track={position:[r*Math.cos(angle),r*Math.sin(angle),0],velocity:[-v*Math.sin(angle),v*Math.cos(angle),0]};track.acceleration=orbitalGravity(track.position,own.orbitMu,context);
 const lead=predictedIntercept(own,track);
 function derivative(state,time){const moon=JupiterMoons(AstroTime.FromTerrestrialTime(context.tt+time/86400)).europa,parent=[-moon.x*149597870700,-moon.y*149597870700,-moon.z*149597870700],p=state.slice(0,3),delta=parent.map((v,i)=>v-p[i]),d=Math.hypot(...delta),q=Math.hypot(...parent),radius=Math.hypot(...p);return [...state.slice(3),...p.map((v,i)=>-environment.mu*v/radius**3+context.parentMu*(delta[i]/d**3-parent[i]/q**3))];}
 function integrate(p,velocity){let state=[...p,...velocity];const n=Math.ceil(lead.time),dt=lead.time/n;for(let i=0;i<n;i++){const t=i*dt,a=derivative(state,t),b=derivative(state.map((v,j)=>v+a[j]*dt/2),t+dt/2),c=derivative(state.map((v,j)=>v+b[j]*dt/2),t+dt/2),d=derivative(state.map((v,j)=>v+c[j]*dt),t+dt);state=state.map((v,j)=>v+dt*(a[j]+2*b[j]+2*c[j]+d[j])/6);}return state.slice(0,3);}
 const round=integrate(muzzlePosition(own),own.velocity.map((v,i)=>v+speed*lead.direction[i])),target=integrate(track.position,track.velocity);
 assert.ok(Math.hypot(...round.map((v,i)=>v-target[i]))<2);
});
