// Optional browser checks. Start scripts/serve.js and make Playwright and Chrome available.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding'
]});
const errors=[];
async function open(){
 const p=await browser.newPage({viewport:{width:1366,height:768}});
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(25000);
 await p.goto('http://127.0.0.1:5173/');
 await p.waitForSelector('[data-single]');
 return p;
}
async function local(){
const p=await open(),click=s=>p.click(s),wait=f=>p.waitForFunction(f),snap=()=>p.evaluate(()=>{let s=spaceBattle.snapshot;return [s.time,s.own.throttle,s.own.shotsFired,s.own.ammo.conventional,spaceBattle.game.scenario]});
await click('[data-single]');
 await click('[data-dogfight]');
 await click('[data-remind]');
 await wait(()=>spaceBattle.snapshot.time>.1);
for(const [width,height] of [[1366,768],[1280,720],[1440,900]]){await p.setViewportSize({width,height});let box=await p.locator('.contact-card').boundingBox();
 console.log(width,box);
 assert.ok(box.x>width/2+60)}
await p.focus('#size');
 await p.selectOption('#size','fine');
 assert.notEqual(await p.evaluate(()=>document.activeElement.id),'size');
 await p.keyboard.down('z');
 await wait(()=>spaceBattle.snapshot.own.throttle<.15);
 await p.keyboard.up('z');
 console.log('Z',await snap());
 await p.keyboard.press('x');
 await wait(()=>spaceBattle.snapshot.own.throttle===0);
await p.keyboard.press('Space');
 await wait(()=>spaceBattle.snapshot.own.shotsFired>0);
 console.log('tap',await snap());
 await click('#pause');
 assert.ok(await p.isDisabled('#launch'));
 await p.evaluate(()=>document.querySelector('#launch').click());
 await click('#pause');
 await click('#help');
 await p.waitForTimeout(450);const before=await snap();
 await p.waitForTimeout(600);
 assert.deepEqual(await snap(),before);
 assert.equal(before[3],12);
 await p.keyboard.press('Escape');
if(!await p.isVisible('#networkButton'))await click('#more summary');
await click('#networkButton');
 await click('#guestTab');
 await click('#join');
 assert.match(await p.textContent('#networkState'),/signaling JSON/);
 await p.keyboard.press('Escape');
 await p.waitForFunction(t=>spaceBattle.snapshot.time>t,before[0]);
await click('#help');
 await click('#flightSchool');
 await click('[data-start]');
 await click('.tutorial-levels button:last-child');
 assert.ok(await p.isHidden('[data-skip]'));
 assert.ok(await p.isDisabled('#locationButton'));
 await click('#restart');
 assert.equal((await snap())[4],'tutorial-encounter');
 await click('[data-exit]');
 await click('[data-remind]');
 console.log('exit',await snap());
 assert.equal((await snap())[4],'dogfight');
await click('#mainMenuButton');
 await click('[data-tutorial]');
 await click('[data-start]');
await click('[data-exit]');
 await click('[data-dismiss]');
 await p.waitForSelector('[data-single]');
await p.close();
}
async function multiplayer(){
const h=await open(),g=await open();
for(const p of [h,g])await p.click('[data-multi]');
await h.selectOption('#networkShip','Fast-Burn-Liner');
await g.selectOption('#networkShip','Lonestar');
await g.click('#guestTab');
await h.click('#host');
await h.waitForFunction(()=>!!document.querySelector('#outgoing').value);
await g.fill('#guestCode',await h.inputValue('#outgoing'));
await g.click('#join');
await g.waitForFunction(()=>!!document.querySelector('#returnCode').value);
await h.fill('#incoming',await g.inputValue('#returnCode'));
await h.click('#accept');
await h.waitForFunction(()=>!document.querySelector('#incoming').value);
await h.click('#startMatch');
for(const p of [h,g])await p.waitForFunction(()=>spaceBattle.peer.ready&&spaceBattle.snapshot?.time>.05);
for(const [page,own,other] of [[h,'FAST-BURN LINER','Lonestar Security'],[g,'LONESTAR','Fast-Burn Liner']]){
 await page.waitForFunction(([a,b])=>document.querySelector('#shipModelStatus').textContent.startsWith(a)&&document.querySelector('.contact-card-title')?.textContent===b,[own,other]);
}
assert.equal(await h.evaluate(()=>spaceBattle.snapshot.contact.model),'Lonestar');
assert.equal(await g.evaluate(()=>spaceBattle.snapshot.own.model),'Lonestar');
console.log('linked');
 await g.keyboard.down('ShiftLeft');
 await g.waitForFunction(()=>spaceBattle.snapshot.own.throttle>.1);
 await g.keyboard.up('ShiftLeft');
await g.evaluate(()=>{document.querySelector('.contact-card').dataset.old='1'});
 if(!await h.isVisible('#restart'))await h.click('#more summary');
 await h.click('#restart');
 await g.waitForFunction(()=>document.querySelector('.contact-card')&&!document.querySelector('.contact-card').dataset.old);
await g.waitForTimeout(600);
 console.log('rematch',await g.evaluate(()=>[spaceBattle.snapshot.time,spaceBattle.snapshot.own.throttle,document.querySelector('.contact-card-status').textContent]));
 assert.equal(await g.evaluate(()=>spaceBattle.snapshot.own.throttle),0);
await h.click('#pause');
 await g.waitForFunction(()=>document.querySelector('#launch').disabled);
 await h.click('#pause');
 await g.waitForFunction(()=>!document.querySelector('#launch').disabled);
 console.log('pause OK');
await h.click('#pause');
await g.waitForFunction(()=>document.querySelector('#launch').disabled);
if(!await h.isVisible('#restart'))await h.click('#more summary');
 await h.click('#restart');
await g.waitForFunction(()=>!document.querySelector('#launch').disabled);
await g.keyboard.down('ShiftLeft');
await g.waitForFunction(()=>spaceBattle.snapshot.own.throttle>.05);
await g.keyboard.up('ShiftLeft');
}
try{
 if(!process.argv.includes('--multiplayer'))await local();
 await multiplayer();
 assert.deepEqual(errors,[]);
 console.log('Browser checks passed.');
}finally{await browser.close();}
