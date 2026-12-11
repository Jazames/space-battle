import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrew,updateCrew,STANDARD_GRAVITY} from '../src/crew.js';
const ship=()=>({crew:createCrew(),thrust:4.8*STANDARD_GRAVITY,throttle:1,properAcceleration:[1,0,0]});
test('doctor has independent exposure and blacks out before pilot at 4.8g',()=>{const s=ship();for(let i=0;i<40;i++)updateCrew(s,.1);assert.ok(s.crew[3].blackout>0);assert.equal(s.crew[0].blackout,0);assert.equal(s.crew[0].strain,0);});
test('pilot blackout cuts thrust and recovers after five seconds',()=>{const s=ship();s.thrust=6.5*STANDARD_GRAVITY;while(s.blackout===undefined||s.blackout===0)updateCrew(s,.1);assert.equal(s.blackout,5);assert.equal(s.thrust,0);assert.equal(s.throttle,0);for(let i=0;i<49;i++)updateCrew(s,.1);assert.ok(s.blackout>0);updateCrew(s,.101);assert.equal(s.blackout,0);});

test('blackout recovery requires tolerated acceleration and prolonged unconsciousness is fatal',()=>{
 const s=ship(),doctor=s.crew[3];doctor.blackout=5;
 for(let i=0;i<119;i++)updateCrew(s,1);
 assert.equal(doctor.blackout,5);assert.equal(doctor.health,100);
 updateCrew(s,1);assert.equal(doctor.health,0);
 s.thrust=0;updateCrew(s,10);assert.equal(doctor.health,0);
 const recovering=ship(),d=recovering.crew[3];d.blackout=5;recovering.thrust=d.toleranceG*STANDARD_GRAVITY;
 updateCrew(recovering,4);assert.equal(d.blackout,1);updateCrew(recovering,1);assert.equal(d.blackout,0);assert.equal(d.unconsciousSeconds,0);
});
