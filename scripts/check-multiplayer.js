// Optional Chrome check. Run scripts/serve.js on localhost and make Playwright available.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',args:[
 '--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding'
]});
const errors=[],pages=[];
async function open(model){
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 pages.push(page);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
 page.setDefaultTimeout(25000);
 await page.goto('http://127.0.0.1:5173/');
 await page.getByRole('button',{name:'Multiplayer (untested)',exact:true}).click();
 await page.selectOption('#networkShip',model);
 return page;
}
async function code(page,button,field){
 const previous=await page.inputValue(field);
 await page.click(button);
 await page.waitForFunction(([id,value])=>{const s=document.querySelector(id).value;return !!s&&s!==value;},[field,previous]);
 return page.inputValue(field);
}
async function accept(h,response){
 await h.fill('#incoming',response);await h.click('#accept');
 await h.waitForFunction(()=>document.querySelector('#incoming').value==='');
}
async function reply(g,invite){
 await g.fill('#guestCode',invite);
 return code(g,'#join','#returnCode');
}
async function start(h){
 await h.click('#startMatch');
 await Promise.all(pages.map(p=>p.waitForFunction(()=>!document.querySelector('#networkDialog').open&&spaceBattle.snapshot?.contacts.length===3&&spaceBattle.snapshot.time>.1)));
}
const state=p=>p.evaluate(()=>{const s=spaceBattle.snapshot;return [s.own.model,s.own.id,s.time,s.own.throttle,s.own.ammo.conventional];});
try{
 const h=await open('white-cat'),a=await open('Lonestar'),b=await open('Black-Cat'),c=await open('Fast-Burn-Liner');
 const guests=[a,b,c];
 await Promise.all(guests.map(p=>p.click('#guestTab')));
 const invite=await code(h,'#host','#outgoing');
 await h.fill('#incoming','broken');await h.click('#accept');
 await h.waitForSelector('#networkState[data-error]');
 assert.equal(await h.inputValue('#incoming'),'broken');
 const replies=await Promise.all(guests.map(p=>reply(p,invite)));
 for(const i of [1,2,0])await accept(h,replies[i]);
 await start(h);
 const original=await Promise.all(pages.map(state));
 assert.deepEqual(original.map(s=>s[0]),['white-cat','Lonestar','Black-Cat','Fast-Burn-Liner']);
 assert.equal(new Set(original.map(s=>s[1])).size,4);
 console.log('Shared invite and four ships',original);
 for(const p of pages)assert.ok((await p.context().cookies()).some(c=>c.name==='white_cat_match'));
 await a.keyboard.down('ShiftLeft');
 await a.waitForFunction(()=>spaceBattle.snapshot.own.throttle>.12);await a.keyboard.up('ShiftLeft');
 await b.keyboard.press('g');await b.waitForFunction(()=>spaceBattle.snapshot.own.ammo.conventional===11);
 await h.waitForFunction(()=>spaceBattle.snapshot.time>4.5);
 await h.reload();await h.click('[data-multi]');
 await h.waitForSelector('#recovery:visible');
 const fresh=await code(h,'#recover','#outgoing');
 assert.notEqual(fresh,invite);
 await h.fill('#incoming',replies[0]);await h.click('#accept');
 await h.waitForSelector('#networkState[data-error]');
 assert.equal(await h.inputValue('#incoming'),replies[0]);
 const answers=await Promise.all(guests.map(p=>reply(p,fresh)));
 for(const answer of answers)await accept(h,answer);
 await start(h);
 const resumed=await Promise.all(pages.map(state));
 console.log('Recovered after host refresh',resumed);
 for(const [i,s] of resumed.entries()){
  assert.deepEqual(s.slice(0,2),original[i].slice(0,2));
  assert.ok(s[2]>=2);
 }
 assert.ok(resumed[1][3]>.1);
 assert.equal(resumed[2][4],11);
 await a.reload();await a.click('[data-multi]');await a.click('#recover');
 await h.waitForSelector('#networkDialog[open]');
 await h.click('#networkDialog summary');
 const rejoin=await code(h,'#privateInvite','#outgoing');
 assert.equal(JSON.parse(rejoin).signals.length,1);
 await accept(h,await reply(a,rejoin));
 await start(h);
 assert.equal((await state(a))[1],original[1][1]);
 console.log('Single-guest invite retained the original ship.');
 await a.click('#more summary');await a.click('#networkButton');await a.click('#disconnect');
 await a.waitForSelector('[data-multi]');
 await a.waitForFunction(()=>!document.cookie.includes('white_cat_match='));
 console.log('Disconnect cleared local recovery.');
 assert.deepEqual(errors,[]);
} catch(e){
 for(const p of pages)console.error(await p.evaluate(()=>[document.querySelector('#networkState')?.textContent,document.querySelector('#roster')?.textContent,window.spaceBattle?.snapshot?.time]));
 throw e;
} finally{await browser.close();}
