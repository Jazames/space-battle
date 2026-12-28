import test from 'node:test';import assert from 'node:assert/strict';
import {tutorialPreference,preferenceCookie,LESSONS,lessonText,tutorialStepDone,velocityGoal,angleToGoal} from '../src/tutorial.js';
import {loadSettings,bindKey,formatControls} from '../src/settings.js';
import {createGame,step} from '../src/sim.js';
test('tutorial defaults to reminder and stores both explicit choices in scoped cookies',()=>{
 assert.equal(tutorialPreference(''),'remind');assert.equal(tutorialPreference('x=1; white_cat_flight_tutorial=dismiss'),'dismiss');assert.equal(tutorialPreference('white_cat_flight_tutorial=remind'),'remind');assert.equal(tutorialPreference('white_cat_flight_tutorial=unexpected'),'remind');
 for(const v of ['dismiss','remind']){const c=preferenceCookie(v,'/Space-Battle/');assert.ok(c.includes('='+v+';'));assert.ok(c.includes('Path=/Space-Battle/'));assert.ok(c.includes('Max-Age=31536000'));assert.ok(c.includes('SameSite=Lax'));}
});
test('example encounter shoots occasionally with fine rounds and modest thrust',()=>{
 const g=createGame('tutorial-encounter');for(let i=0;i<8;i++)step(g,1);
 assert.ok(g.weaponSignals.some(p=>p.owner==='enemy'));assert.ok(g.weaponSignals.filter(p=>p.owner==='enemy').length<=2);assert.ok(g.ships[1].throttle<=.05);assert.ok(g.projectiles.filter(p=>p.owner==='enemy').every(p=>p.size==='fine'));
});

test('original lesson copy preserves key spelling and adapts only changed bindings',()=>{
 const settings=loadSettings({getItem:()=>null});
 const text=i=>lessonText(LESSONS[i-1][1],s=>formatControls(s,settings));
 for(let i=1;i<=18;i++)assert.equal(text(i),LESSONS[i-1][1]);
 assert.match(text(3),/attitude ladder.*0°.*10°/);
 assert.match(text(6),/use asdw/);
 assert.match(text(15),/pressing space bar/);
 bindKey(settings,'yawLeft','KeyJ');
 bindKey(settings,'rollRight','KeyB');
 bindKey(settings,'throttleUp','KeyT');
 bindKey(settings,'fire','KeyH');
 bindKey(settings,'launch','KeyM');
 settings.invertShipY=settings.swapMouse=true;
 assert.match(text(4),/holding left-click/);
 assert.match(text(6),/use J, W, D, S/);
 assert.match(text(7),/with q or B/);
 assert.match(text(8),/with T to increase thrust and z/);
 assert.match(text(14),/right clicking/);
 assert.match(text(15),/pressing H\./);
 assert.equal(text(17).match(/pressing M/g).length,2);
});

test('18 lessons, highlighting the right panes and requiring every direction',()=>{
 assert.equal(LESSONS.length,18);
 assert.deepEqual(LESSONS.slice(2,5).map(l=>l[3]),['pilot','combat','map']);
 const inputs=new Set(['KeyA','KeyD','KeyW','KeyQ','spread','combat']);
 for(const action of ['attitude','roll','pattern','map'])assert.equal(tutorialStepDone(action,inputs),false);
 for(const key of ['KeyS','KeyE','KeyV','map'])inputs.add(key);
 for(const action of ['attitude','roll','pattern','combat','map'])assert.equal(tutorialStepDone(action,inputs),true);
 assert.equal(tutorialStepDone(LESSONS[8][2],new Set()),true);
});
test('the throttle exercise accepts 17% through 30% inclusive',()=>{
 for(const throttle of [.16,.17,.2,.3,.31]){
  assert.equal(tutorialStepDone('throttle',null,{own:{throttle}}),throttle>=.17&&throttle<=.3);
 }
});
test('the velocity goal is fixed thirty degrees outward and requires a five degree match',()=>{
 const own={position:[0,1000,0],velocity:[100,0,0]};
 const goal=velocityGoal(own);
 assert.ok(Math.abs(angleToGoal(own,goal)-30)<1e-8&&goal[1]>0);
 for(const deg of [24,25,30,35,36]){
  const a=deg*Math.PI/180;
  own.velocity=[20*Math.cos(a),20*Math.sin(a),0];
  assert.equal(tutorialStepDone('velocity',null,{own},{goal}),deg>=25&&deg<=35);
 }
});
test('weapon checks require a lock or accepted action, not just the key stroke',()=>{
 const s={own:{shotsFired:3},school:{interceptions:0,launches:1}},base={shots:3,launches:1};
 assert.equal(tutorialStepDone('lock',null,s,base,'launcher'),false);
 assert.equal(tutorialStepDone('lock',null,s,base,'enemy'),true);
 const check=ok=>{for(const action of ['fire','intercept','launch'])assert.equal(tutorialStepDone(action,new Set(['Space','KeyG']),s,base),ok);};
 check(false);s.own.shotsFired++;s.school.interceptions++;s.school.launches++;check(true);
});
