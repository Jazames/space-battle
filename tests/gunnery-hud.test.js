import test from 'node:test';import assert from 'node:assert/strict';
import {createGunneryHUD,clusterRailgunFlashes,placeHUDLabel,createInterceptCache} from '../src/gunnery-hud.js';import {createGame,step,snapshot} from '../src/sim.js';import {predictedIntercept} from '../src/flight.js';
test('intercept cache shares repeated solves and invalidates mutated physics and reset',()=>{
 let calls=0;const cache=createInterceptCache(()=>({call:++calls})),a={position:[1,2,3],velocity:[0,0,0]},b={position:[4,5,6],velocity:[0,0,0]},s={own:{position:[0,0,0],velocity:[0,0,0]}};
 const result=cache.solve(s,a);for(let i=0;i<4;i++)assert.equal(cache.solve(s,a),result);assert.equal(calls,1);
 cache.solve(s,b);assert.equal(calls,2);assert.equal(cache.solve(s,a),result);
 a.velocity[0]=5;cache.solve(s,a);assert.equal(calls,3);
 s.own.gravityContext={origin:[1,2,3]};cache.solve(s,a);assert.equal(calls,4);
 cache.solve({...s},a);assert.equal(calls,5);cache.reset();cache.solve(s,a);assert.equal(calls,6);
});
test('clicking the displayed intercept locks a moving prediction and empty click releases',()=>{
 globalThis.innerWidth=1000;globalThis.innerHeight=700;globalThis.devicePixelRatio=1;
 const ctx=new Proxy({},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)}),canvas={width:0,height:0,getContext:()=>ctx,getBoundingClientRect:()=>({width:1000,height:700})};
 const renderer={project:p=>({x:p[0]/100+500,y:p[2]/100+200,visible:true}),cameraAxes:()=>({right:[1,0,0]}),aimDirection:()=>[1,0,0]};
 const hud=createGunneryHUD(canvas,renderer),s=snapshot(createGame());
 const labels=[],redraw=()=>{
  labels.length=0;
  ctx.fillText=text=>labels.push(text);
  hud.draw(s,{delay:.2,dispersion:.008,size:'medium'});
  return labels.filter(t=>t.startsWith('TARGET')).length;
 };
 assert.equal(redraw(),0);
 const lead=predictedIntercept(s.own,s.contact),point=renderer.project(lead.position);
 assert.equal(hud.click(point.x,point.y),s.contact.id);assert.equal(hud.aim(s).locked,true);assert.deepEqual(hud.aim(s).direction,lead.direction);
 assert.equal(redraw(),1);
 s.contact.velocity[0]+=500;assert.deepEqual(hud.aim(s).direction,predictedIntercept(s.own,s.contact).direction);
 hud.click(-10000,-10000);assert.equal(hud.aim(s).locked,false);assert.deepEqual(hud.aim(s).direction,[1,0,0]);
 assert.equal(redraw(),0);
 hud.select(s.contact.id);
 assert.equal(redraw(),1);
 hud.reset();
 assert.equal(redraw(),0);
});
test('overlapping flashes share one group with nearest future arrival and exact count',()=>{
 const flashes=Array.from({length:12},(_,i)=>({point:{x:500+i,y:300-i},alert:{id:i,arrivalAt:100+i}}));flashes.push({point:{x:800,y:300},alert:{id:'far',arrivalAt:104}});
 const groups=clusterRailgunFlashes(flashes,103);assert.equal(groups.length,2);assert.equal(groups[0].flashes.length,12);assert.equal(groups[0].nearest.alert.id,3);
});
test('alert labels avoid top panels, lead targets, prior labels and viewport edges',()=>{
 const bounds={width:1000,height:700},blocked=[{x:0,y:0,width:1000,height:190},{x:470,y:250,width:340,height:86}];
 const label=placeHUDLabel({x:500,y:300},200,40,bounds,blocked);assert.ok(label);assert.ok(label.y>=196);assert.ok(label.x+label.width<470||label.y>=342||label.x>=816||label.y+label.height<=244);
 const next=placeHUDLabel({x:500,y:300},200,40,bounds,[...blocked,label]);assert.ok(next);assert.notDeepEqual(next,label);
 assert.equal(placeHUDLabel({x:10,y:10},200,40,bounds,[{x:0,y:0,width:1000,height:700}]),null);
});
test('a crowded volley renders one nearest-arrival label while retaining pulses and aim clicks',()=>{
 globalThis.innerWidth=1000;globalThis.innerHeight=700;globalThis.devicePixelRatio=1;
 const labels=[],arcs=[],ctx=new Proxy({fillText:t=>labels.push(t),arc:(...args)=>arcs.push(args),measureText:t=>({width:t.length*6})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)}),canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:1000,height:700})};
 const renderer={project:p=>({x:p[0]/100+500,y:p[2]/100+200,visible:true}),cameraAxes:()=>({right:[1,0,0]}),aimDirection:()=>[1,0,0]},hud=createGunneryHUD(canvas,renderer),s=snapshot(createGame());
 s.time=10;s.railgunAlerts=Array.from({length:12},(_,i)=>({id:i,position:[0,0,10000],observedAt:9.5,arrivalAt:15+i}));hud.draw(s,{delay:.2,dispersion:.008,size:'medium'});
 assert.equal(labels.filter(t=>t.startsWith('RAILGUN FLASH')).length,1);assert.ok(labels.includes('RAILGUN FLASH ×12'));assert.ok(labels.includes('~5.0s possible arrival'));assert.ok(arcs.filter(a=>a[2]===34.5).length===12);
 const point=renderer.project(predictedIntercept(s.own,s.contact).position);assert.equal(hud.click(point.x,point.y),s.contact.id);
});

test('long intercept HUD scales dots and labels the complete flight time and range',()=>{
 globalThis.innerWidth=1000;globalThis.innerHeight=700;globalThis.devicePixelRatio=1;
 const labels=[],ctx=new Proxy({fillText:t=>labels.push(t)},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)}),canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:1000,height:700})};
 const renderer={project:p=>({x:p[0]/100+500,y:p[2]/100+200,visible:true}),cameraAxes:()=>({right:[1,0,0]}),aimDirection:()=>[1,0,0]},hud=createGunneryHUD(canvas,renderer),s=snapshot(createGame());
 s.contact.position=s.own.position.map((v,i)=>v+(i===2?60000:0));s.contact.velocity=s.own.velocity.map((v,i)=>v+(i===2?7500:0));s.contact.acceleration=[...s.own.gravity];
 hud.draw(s,{delay:.2,dispersion:.008,size:'medium'});
 const lead=predictedIntercept(s.own,s.contact);assert.ok(lead.time>90);assert.ok(labels.some(t=>t.includes('intercept')&&t.includes('km range')));assert.ok(labels.some(t=>t.includes('km shot travel')));
 const end=renderer.project(lead.position);assert.equal(hud.click(end.x,end.y),s.contact.id);assert.ok(Math.abs(hud.aim(s).range-lead.distance)<.001);
});

test('own missile keeps its blue link to the launch target after a lock change',()=>{
 globalThis.innerWidth=1000;globalThis.innerHeight=700;globalThis.devicePixelRatio=1;
 const labels=[],dots=[];
 const ctx=new Proxy({fillText(t,x,y){labels.push([t,this.fillStyle]);},arc(x,y,r){if(r===1.8&&this.fillStyle==='#55acff')dots.push([x,y]);}},
  {get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:1000,height:700})};
 const renderer={project:p=>({x:p[0],y:p[1],visible:true}),cameraAxes:()=>({right:[1,0,0]}),aimDirection:()=>[1,0,0]};
 const g=createGame('multiplayer',{models:{player:'Heian-Maru',guest2:'Black-Cat'}});
 step(g,.05,{player:{launch:true,targetId:'guest2'}});
 const s=snapshot(g),m=s.projectiles.find(p=>p.kind==='missile');
 assert.equal(m.targetId,'guest2');
 m.position=[200,300,10];
 s.contacts.find(c=>c.id===m.targetId).position=[700,300,10];
 const hud=createGunneryHUD(canvas,renderer);hud.select('enemy');
 hud.draw(s,{size:'medium',delay:0,dispersion:.12});
 assert.ok(labels.some(([text,color])=>text==='our missile'&&color==='#72bdff'));
 assert.ok(dots.length>20&&dots.every(([x,y])=>x>200&&x<700&&y===300));
 assert.equal(hud.selected,'enemy');
});
