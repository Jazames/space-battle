import test from 'node:test';import assert from 'node:assert/strict';
import {tutorialPreference,preferenceCookie,TUTORIAL_LEVELS,tutorialStepDone} from '../src/tutorial.js';
import {createGame,step} from '../src/sim.js';
test('tutorial defaults to reminder and stores both explicit choices in scoped cookies',()=>{
 assert.equal(tutorialPreference(''),'remind');assert.equal(tutorialPreference('x=1; white_cat_flight_tutorial=dismiss'),'dismiss');assert.equal(tutorialPreference('white_cat_flight_tutorial=remind'),'remind');assert.equal(tutorialPreference('white_cat_flight_tutorial=unexpected'),'remind');
 for(const v of ['dismiss','remind']){const c=preferenceCookie(v,'/Space-Battle/');assert.ok(c.includes('='+v+';'));assert.ok(c.includes('Path=/Space-Battle/'));assert.ok(c.includes('Max-Age=31536000'));assert.ok(c.includes('SameSite=Lax'));}
});
test('five tutorial levels gate actual controls and end in an encounter',()=>{
 assert.equal(TUTORIAL_LEVELS.length,5);assert.equal(TUTORIAL_LEVELS[4].steps[0][2],'victory');
 const s={own:{throttle:0,railgunHeat:0,ammo:{conventional:12,nuclear:4,emp:8}},status:'active'},base={heat:0,ammo:24};
 assert.equal(tutorialStepDone('attitude',new Set(['pitch']),s,base),false);assert.equal(tutorialStepDone('attitude',new Set(['pitch','yaw']),s,base),true);
 assert.equal(tutorialStepDone('thrust',new Set(),s,base),false);s.own.throttle=.1;assert.equal(tutorialStepDone('thrust',new Set(),s,base),true);
 assert.equal(tutorialStepDone('fire',new Set(['fire']),s,base),false);s.own.railgunHeat=25;assert.equal(tutorialStepDone('fire',new Set(),s,base),true);
 s.own.ammo.conventional--;assert.equal(tutorialStepDone('missile',new Set(),s,base),true);
 assert.equal(tutorialStepDone('lock',new Set(),s,base),false);assert.equal(tutorialStepDone('lock',new Set(['lock']),s,base),true);
 assert.equal(tutorialStepDone('victory',new Set(),s,base),false);s.status='victory';assert.equal(tutorialStepDone('victory',new Set(),s,base),true);
});
test('example encounter shoots occasionally with fine rounds and modest thrust',()=>{
 const g=createGame('tutorial-encounter');for(let i=0;i<8;i++)step(g,1);
 assert.ok(g.weaponSignals.some(p=>p.owner==='enemy'));assert.ok(g.weaponSignals.filter(p=>p.owner==='enemy').length<=2);assert.ok(g.ships[1].throttle<=.05);assert.ok(g.projectiles.filter(p=>p.owner==='enemy').every(p=>p.size==='fine'));
});
