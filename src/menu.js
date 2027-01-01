import {LOW_DOGFIGHT_ORBITS_KM} from './astronomy.js';
import {FLEET,carriesMissiles,shipModel} from './fleet.js';
function fleetPicker(menu){
 const choices=FLEET.map(s=>'<option value="'+s.id+'">'+s.name+'</option>').join('');
 let saved={};
 try{saved=JSON.parse(localStorage.getItem('white-cat-fleet')||'{}')||{};}catch{}
 const selection={player:shipModel(saved.player),opponent:shipModel(saved.opponent)};
 const player=menu.querySelector('#playerShip'),opponent=menu.querySelector('#opponentShip');
 const network=document.createElement('label');
 network.innerHTML='Your ship <select id="networkShip" aria-label="Your multiplayer ship"></select>';
 document.querySelector('#networkDialog h2').after(network);
 const remote=network.querySelector('select');
 function refresh(){
  for(const [side,selector] of [['player',player],['opponent',opponent]]){
   const ship=selection[side],panel=selector.parentElement;
   selector.value=ship.id;
   panel.querySelector('img').src=ship.image;
   const armament=carriesMissiles(ship.id)?'Railgun + missiles':'Railgun only';
   const role=ship.id==='Lonestar'?'Intercepts missiles within 1 km · Moderate fragments count as fine':ship.role;
   panel.querySelector('small').textContent=armament+' · '+role;
  }
  remote.value=selection.player.id;
 }
 for(const selector of [player,opponent,remote]){
  selector.innerHTML=choices;
  if(selector===remote)for(const option of remote.options){
   if(carriesMissiles(option.value))option.textContent+=' · Missiles';
  }
  selector.onchange=()=>{
   selection[selector===opponent?'opponent':'player']=shipModel(selector.value);
   refresh();
   try{localStorage.setItem('white-cat-fleet',JSON.stringify({player:selection.player.id,opponent:selection.opponent.id}));}catch{}
  };
 }
 refresh();
 return selection;
}
export function createMainMenu({heist,singlePlayer,multiplayer,options,tutorial}){
 const menu=document.createElement('main');menu.id='mainMenu';menu.innerHTML='<div class="menu-brand">WHITE CAT<small>ORBITAL COMBAT</small></div><p class="menu-tagline">Command your ship. Read the sky. Lead the shot.</p><nav aria-label="Main menu"><button data-single>Single player scenarios</button><button data-multi>Multiplayer (untested)</button><button data-options>Options</button><button data-tutorial>Tutorial</button></nav>'+
 `<div class="menu-credits">
   <div>created by <a href="https://x.com/magor__missabib" target="_blank" rel="noopener noreferrer">@magor__missabib</a></div>
   <div>Based on scenes from <a href="https://devoneriksen.com/" target="_blank" rel="noopener noreferrer">Devon Eriksen</a>'s <cite><a href="https://devoneriksen.com/products/theft-of-fire-orbital-space-1" target="_blank" rel="noopener noreferrer">Theft of Fire</a></cite></div>
 </div>`+
 '<section data-scenarios hidden><h2>Single player scenarios</h2><article><h3>Dogfight</h3><p>Start 500 km apart on a five-minute intercept. Steer and aim during the countdown. Weapons unlock at FIGHT. Lonestar has automatic point defense and ablative armor.</p><div class="ship-picker"><label>Your ship<select id="playerShip" aria-label="Your ship"></select><img alt="" loading="lazy"><small></small></label><label>Opponent<select id="opponentShip" aria-label="Opponent ship"></select><img alt="" loading="lazy"><small></small></label></div><div class="launch-row"><label class="orbit-picker">Orbit around <select id="dogfightBody"></select></label><button data-dogfight class="primary">Launch dogfight</button></div></article>'+
 ' <article data-sedna-heist><h3>Sedna Heist</h3><p>White Cat · Break through a cordon of ships above Sedna.</p><button data-heist class="primary">Launch Sedna Heist</button></article>'+
 ' <button data-back>Back</button></section>';document.body.append(menu);
 // Both launch menus offer exactly the bodies available in Location.
 const dogfightBody=menu.querySelector('#dogfightBody'),hostBody=document.getElementById('hostBody');
 const bodies=document.getElementById('orbitBody');
 for(const picker of [dogfightBody,hostBody]){
  for(const option of bodies.options){
   const entry=option.cloneNode(true);
   if(picker===dogfightBody&&Object.hasOwn(LOW_DOGFIGHT_ORBITS_KM,option.value)){
    entry.value=option.value;
    entry.textContent+=' · Below horizon';
   }
   picker.add(entry);
  }
  picker.value=bodies.value;
 }
 function setBody(body){dogfightBody.value=hostBody.value=body;}
 const spoiler=document.createElement('dialog');
 spoiler.setAttribute('aria-labelledby','spoilerTitle');
 spoiler.innerHTML='<form method="dialog"><h2 id="spoilerTitle">Warning, spoilers for Orbital Space #1: Theft of Fire</h2><button value="cancel" autofocus>Back</button> <button value="play" class="primary">Continue</button></form>';
 document.body.append(spoiler);
 spoiler.onclose=()=>{if(spoiler.returnValue==='play')heist();};
 menu.querySelector('[data-heist]').onclick=()=>{spoiler.returnValue='';spoiler.showModal();};
 const nav=menu.querySelector('nav'),scenarios=menu.querySelector('[data-scenarios]');menu.querySelector('[data-single]').onclick=()=>{nav.hidden=true;scenarios.hidden=false;};menu.querySelector('[data-back]').onclick=()=>{nav.hidden=false;scenarios.hidden=true;};menu.querySelector('[data-dogfight]').onclick=()=>singlePlayer(dogfightBody.value);menu.querySelector('[data-multi]').onclick=multiplayer;menu.querySelector('[data-options]').onclick=options;menu.querySelector('[data-tutorial]').onclick=tutorial;
 return {fleet:fleetPicker(menu),setBody,show(){menu.hidden=false;document.body.classList.add('in-menu');nav.hidden=false;scenarios.hidden=true;},hide(){menu.hidden=true;document.body.classList.remove('in-menu');}};
}
