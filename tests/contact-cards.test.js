import test from 'node:test';
import assert from 'node:assert/strict';
import {contactOrientation,createContactCards} from '../src/contact-cards.js';

const own={id:'player',position:[0,0,0],forward:[0,0,1],up:[0,1,0]};
const contact={id:'enemy',name:'White Cat',position:[0,0,10],forward:[0,0,1],up:[0,1,0],firm:true};
const near=(actual,expected)=>actual.forEach((value,index)=>assert.ok(Math.abs(value-expected[index])<1e-10,`${actual} != ${expected}`));

test('contact orientation uses observer line of sight and ship roll',()=>{
 const front=contactOrientation(own,contact);near(front.forward,[0,0,1]);near(front.up,[0,-1,0]);
 const side=contactOrientation(own,{...contact,position:[10,0,0]});near(side.forward,[-1,0,0]);
 const rolled=contactOrientation({...own,up:[1,0,0]},contact);near(rolled.up,[-1,0,0]);
 // Bearings supplied by sensors take precedence over extrapolated positions.
 const bearing=contactOrientation(own,{...contact,bearing:[1,0,0]});near(bearing.forward,side.forward);
 for(const position of [[0,10,0],[0,-10,0],[0,0,0]]){
  const pose=contactOrientation(own,{...contact,position});
  assert.ok(Object.values(pose).flat().every(Number.isFinite));
  Object.values(pose).forEach(v=>assert.ok(Math.abs(Math.hypot(...v)-1)<1e-10));
 }
 assert.equal(contactOrientation(own,{...contact,forward:undefined}),null);
});

function fakeElement(tag='div'){
 const classes=new Set(),attributes={};
 const element={tag,children:[],hidden:false,clientWidth:176,clientHeight:89,
  classList:{add(...names){names.forEach(n=>classes.add(n));},toggle(name,on){on?classes.add(name):classes.delete(name);},contains(name){return classes.has(name);}},
  setAttribute(name,value){attributes[name]=value;},getAttribute(name){return attributes[name];},
  append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}};
 if(tag==='canvas'){
  const context={points:[],clearRect(){this.points=[];},moveTo(...p){this.points.push(['M',...p]);},lineTo(...p){this.points.push(['L',...p]);},setTransform(){},beginPath(){},closePath(){},stroke(){},fill(){}};
  element.getContext=()=>context;
 }
 return element;
}

test('cards freeze last observed silhouette on loss and omission, then clear on reset',()=>{
 const original=globalThis.document;globalThis.document={createElement:fakeElement};
 try{
  const container=fakeElement(),cards=createContactCards(container);
  cards.update({own,contacts:[contact]});
  const card=container.children[0],canvas=card.children[1],status=card.children[2],stamp=card.children[3];
  const observed=structuredClone(canvas.getContext().points);assert.ok(observed.length>20);
  assert.equal(status.textContent,'SENSOR TRACK');
  cards.update({own:{...own,position:[100,0,0],up:[1,0,0]},contacts:[{...contact,firm:false,forward:[1,0,0],up:[0,0,1]}]});
  assert.deepEqual(canvas.getContext().points,observed);
  assert.equal(status.textContent,'searching for target');assert.equal(stamp.textContent,'LAST SEEN');
  assert.ok(card.classList.contains('has-last-seen'));
  cards.update({own,contacts:[]});assert.deepEqual(canvas.getContext().points,observed);
  cards.update({own,contacts:[{...contact,forward:[1,0,0]}]});
  assert.notDeepEqual(canvas.getContext().points,observed);assert.ok(!card.classList.contains('has-last-seen'));
  cards.reset();assert.equal(container.children.length,0);assert.equal(container.hidden,true);
  cards.update({own,contact:{...contact,firm:false}});
  const newCard=container.children[0];assert.ok(!newCard.classList.contains('has-last-seen'));
  assert.equal(newCard.children[2].textContent,'searching for target');
  // Never-observed contacts draw only the reference cross, with no fabricated pose.
  assert.equal(newCard.children[1].getContext().points.length,4);
 }finally{globalThis.document=original;}
});


test('destroyed card remains destroyed through tracking loss and omission',()=>{const original=globalThis.document;globalThis.document={createElement:fakeElement};try{const box=fakeElement(),cards=createContactCards(box);cards.update({own,contact});cards.update({own,contact:{...contact,destroyed:true,hull:0}});const card=box.children[0];assert.equal(card.children[2].textContent,'DESTROYED');cards.update({own,contacts:[]});assert.equal(card.children[2].textContent,'DESTROYED');cards.update({own,contact:{...contact,firm:false}});assert.equal(card.children[2].textContent,'DESTROYED');assert.ok(card.classList.contains('is-destroyed'));cards.reset();cards.update({own,contact});assert.equal(box.children[0].children[2].textContent,'SENSOR TRACK');}finally{globalThis.document=original;}});
