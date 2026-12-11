import test from 'node:test';import assert from 'node:assert/strict';import {matchSummary} from '../src/match-results.js';
test('debrief uses own visible stats and never hidden enemy damage',()=>{const s={status:'victory',time:125,own:{shotsFired:9,hull:42,crew:[{health:100},{health:0}]},enemy:{hits:999}};assert.deepEqual(matchSummary(s),{outcome:'victory',seconds:125,shots:9,hull:42,survivors:1,crew:2});});

test('result waits for explosion, supports rematch/menu and blocks guest retry',async()=>{
 const {createMatchResults}=await import('../src/match-results.js');const nodes=new Map();const panel={hidden:true,setAttribute(){},querySelector(key){if(!nodes.has(key))nodes.set(key,{});return nodes.get(key);}};
 const previous=globalThis.document;globalThis.document={createElement:()=>panel,body:{append(){}}};
 try{let t=0,retries=0,menus=0;const ui=createMatchResults({retry:()=>retries++,menu:()=>menus++,now:()=>t}),s={status:'defeat',time:40,own:{hull:0,crew:[]}};
 ui.update(s);assert.equal(panel.hidden,true);t=1600;ui.update(s,{guest:true});assert.equal(panel.hidden,false);assert.equal(nodes.get('[data-retry]').disabled,true);assert.equal(nodes.get('h2').textContent,'Vessel lost');
 ui.update(s,{suppressed:true});assert.equal(panel.hidden,true);ui.update(s);assert.equal(nodes.get('[data-retry]').disabled,false);nodes.get('[data-retry]').onclick();nodes.get('[data-menu]').onclick();assert.equal(retries,1);assert.equal(menus,1);ui.reset();assert.equal(panel.hidden,true);
 }finally{globalThis.document=previous;}
});

test('nuclear vessel loss leaves no surviving onboard crew in debrief',async()=>{const {createGame,snapshot}=await import('../src/sim.js');const {destroy}=await import('../src/combat.js');const g=createGame();destroy(g,g.ships[0],'enemy');const result=matchSummary(snapshot(g));assert.equal(result.survivors,0);assert.equal(result.outcome,'defeat');assert.equal(g.ships[0].throttle,0);});
