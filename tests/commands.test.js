import {playerShot} from '../src/ballistics.js';
import test from 'node:test';import assert from 'node:assert/strict';import {sanitizeCommand} from '../src/commands.js';
test('remote input only permits bounded flight and weapon controls',()=>{const c=sanitizeCommand({throttle:12,yaw:-100,fire:'yes',launch:true,aimDirection:[0,0,20],cameraUp:[0,NaN,1],emp:true,hull:1000,shot:{size:'large',delay:999,dispersion:-1},repairCompartment:'engineering'});assert.deepEqual(c,{throttle:1,yaw:-1,fire:false,launch:true,aimDirection:[0,0,1],shot:{size:'large',delay:0,dispersion:.12},repairCompartment:'engineering'});});
test('invalid network payloads cannot inject vectors or diagnostic actions',()=>{for(const input of [null,[],7,'text'])assert.deepEqual(sanitizeCommand(input),{});const c=sanitizeCommand({aimDirection:[0,0,0],cameraRight:[Infinity,0,1],pitch:null,driveMode:'reactor',isolateCompartment:'__proto__',emp:true});assert.deepEqual(c,{fire:false,launch:false});});

test('remote shots retain long fuses while respecting the fixed angle and minimum width',()=>{
 const aimRange=250000,shot=playerShot(aimRange,300,'fine');
 assert.deepEqual(sanitizeCommand({aimRange,shot}).shot,shot);
 assert.deepEqual(sanitizeCommand({aimRange,shot:{...shot,dispersion:0,delay:1000}}).shot,playerShot(aimRange,100,'fine'));
});
