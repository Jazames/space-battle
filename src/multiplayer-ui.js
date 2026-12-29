import {HostRoom,GuestRoom,readCode,seats} from './multiplayer-room.js';
import {loadRecovery,saveRecovery,forgetRecovery} from './match-recovery.js';
import {shipModel} from './fleet.js';

export function createMultiplayer({startHost,startGuest,stop,interrupt,receiveInput,receiveGuest}){
 const $=id=>document.getElementById(id),dialog=$('networkDialog');
 let host=null,guest=null,saved=null,busy=false,playing=false,waiting=false,timeout;
 const warn=()=>{$('storageNote').hidden=false;};
 const restored=loadRecovery().then(r=>{saved=r;refresh();}).catch(warn);
 function status(message,error=false){
  $('networkState').textContent=message;
  $('networkState').toggleAttribute('data-error',error);
 }
 function open(){if(!dialog.open)dialog.showModal();}
 function tab(isHost){
  $('fallback').hidden=!isHost;
  $('guestPanel').hidden=isHost;$('hostPanel').hidden=!isHost;
  $('hostTab').setAttribute('aria-pressed',String(isHost));
  $('guestTab').setAttribute('aria-pressed',String(!isHost));
 }
 function refresh(){
  const linked=!!(host||guest);
  $('disconnect').hidden=!linked;
  $('disconnect').disabled=busy;
  $('networkShip').disabled=busy||linked;
  $('hostBody').disabled=busy||!!host?.locked;
  $('hostTab').disabled=busy||!!guest;
  $('guestTab').disabled=busy||!!host;
  $('recovery').hidden=linked||!saved;
  if(saved)$('savedMatch').textContent=(saved.role==='host'?'Host':'Guest')+' · '+shipModel(saved.model).name+
   (saved.game?' · '+Math.floor(saved.game.time)+' s':'')+' saved';
  $('host').textContent=host?'Fresh invite':'Create invite code';
  const connected=host?.roster.filter(p=>host.links.get(p.id)?.state==='connected').length;
  $('privateInvite').disabled=$('host').disabled=!!(busy||waiting||host&&connected===(host.locked?host.roster.length:seats.length));
  $('copy').disabled=!$('outgoing').value;
  $('copyReturn').disabled=!$('returnCode').value;
  $('join').disabled=busy||guest?.ready===true;
  $('accept').disabled=busy||waiting||!host?.pending.some(p=>p?.state==='awaiting-answer');
  $('incoming').readOnly=busy||waiting;
  $('startMatch').disabled=busy||waiting||!host?.ready||playing;
  $('startMatch').textContent=playing?'In progress':host?.locked?'Resume match':'Start match';
  const names=host?.roster.map(p=>shipModel(p.model).name+(host.links.get(p.id)?.state==='connected'?' ✓':' (offline)'));
  $('roster').textContent=names?.length?names.join(' · '):'No guests connected';
 }
 function clearCodes(){
  for(const id of ['incoming','outgoing','guestCode','returnCode'])$(id).value='';
 }
 function remember(game){
  const room=host||guest;
  if(!room)return;
  const role=host?'host':'guest';
  const previous=saved?.room===room.room&&saved.role===role?saved:null;
  saved={key:previous?.key??crypto.randomUUID(),room:room.room,model:room.model,role,
   ...(host?{body:$('hostBody').value,roster:structuredClone(host.roster),game:game??previous?.game}:{pilot:guest.pilot})};
  saveRecovery(saved).catch(warn);
 }
 function leave(forget=false){
  clearTimeout(timeout);waiting=false;playing=false;
  host?.close();guest?.close();host=guest=null;
  if(forget){forgetRecovery(saved).catch(warn);saved=null;}
  clearCodes();tab(true);refresh();dialog.close();
  status('Choose a ship, then create an invite or join a game.');
 }
 function action(id,run){
  $(id).onclick=async()=>{
   if(busy)return;
   busy=true;refresh();
   try{await restored;await run();}
   catch(e){status(e.message,true);}
   finally{busy=false;refresh();}
  };
 }
 function copy(button,field){
  $(button).onclick=async()=>{
   try{await navigator.clipboard.writeText($(field).value);status('Copied. Send the complete code in a private message.');}
   catch{$(field).focus();$(field).select();status('Code selected. Copy it with Ctrl+C or ⌘C.');}
  };
 }
 function hostState(state,detail,id,pilot){
  if(pilot===waiting&&state!=='connecting'){
   if(state==='connected')$('incoming').value='';
   clearTimeout(timeout);waiting=false;
  }
  if(state==='connected'){
   remember();
   status(host.ready?(host.locked?'Connected. Resume the match when ready.':'Connected. Start when all invited pilots have joined.'):'Connected. Waiting for the other pilots to rejoin.');
  }else if(['closed','disconnected','error'].includes(state)){
   if(playing){playing=false;interrupt();open();}
   status((detail||'Link interrupted.')+' Create a fresh invite for disconnected pilots.',true);
  }
  refresh();
 }
 async function invite(record,single=false){
  if(!host)host=new HostRoom({room:record?.room,model:record?.model??$('networkShip').value,
   roster:record?.roster??[],locked:!!record?.game,onState:hostState,onMessage:receiveInput});
  tab(true);refresh();
  status('Creating your invite…');
  $('outgoing').value='';
  $('outgoing').value=await host.offer({single});
  if(single)dialog.querySelector('details').open=false;
  status(single?'Single-guest invite ready. Send it to one pilot only.':host.locked?'Send this new invite to the original pilots who need to reconnect.':
   'Invite ready. Send the same code to up to three guests.');
 }
 action('host',()=>invite());
 action('privateInvite',()=>invite(null,true));
 action('accept',async()=>{
  status('Connecting to the pilot…');
  waiting=readCode($('incoming').value,'return').pilot;
  try{await host.accept($('incoming').value);}catch(e){waiting=false;throw e;}
  if(waiting)timeout=setTimeout(()=>{
   host.cancelAttempt(waiting);waiting=false;status('No handshake yet. Check the other tab or send a fresh invite.',true);refresh();
  },30000);
 });
 action('startMatch',()=>{
  if(!host.ready)return;
  host.cancelOffers();$('outgoing').value='';
  const resumed=host.locked;
  host.locked=true;playing=true;
  startHost(resumed?saved?.game:null,$('hostBody').value);
  status('Match in progress. Keep the host tab visible.');dialog.close();
 });
 function guestState(state,detail){
  if(state==='connected'){
   remember();
   status('Connected. Waiting for the host to start or resume the match.');
  }else if(['closed','disconnected','error'].includes(state)){
   if(playing){playing=false;interrupt();open();}
   $('returnCode').value='';$('guestCode').value='';
   status((detail||'Link interrupted.')+' Ask the host for a fresh invite and send back a new return code.',true);
  }
  refresh();
 }
 action('join',async()=>{
  const text=$('guestCode').value,code=readCode(text,'invite');
  const previous=saved?.role==='guest'&&saved.room===code.room?saved:null;
  const candidate=new GuestRoom({model:previous?.model??$('networkShip').value,pilot:previous?.pilot});
  status('Creating your return code…');
  const response=await candidate.join(text);
  if(!dialog.open){candidate.close();return;}
  guest?.close();guest=candidate;
  $('networkShip').value=guest.model;
  guest.onState=guestState;
  guest.onMessage=message=>{
   if(!guest.ready)return;
   if(!playing&&message?.type==='snapshot-wire'){
    playing=true;startGuest();dialog.close();status('Match in progress.');refresh();
   }
   receiveGuest(message);
  };
  $('returnCode').value=response;
  status('Return code ready. Send it to the host and wait here.');
 });
 action('recover',async()=>{
  $('networkShip').value=saved.model;
  if(saved.role==='host'){
   $('hostBody').value=saved.game?.environment.body??saved.body??$('hostBody').value;
   await invite(saved);
  }
  else{tab(false);$('guestCode').focus();status('Ask the host for a fresh invite. Your saved pilot will rejoin automatically when the host accepts.');}
 });
 action('forget',async()=>{await forgetRecovery(saved);saved=null;status('Local recovery data cleared.');});
 $('hostBody').onchange=()=>{if(host?.roster.length&&!host.locked)remember();};
 $('hostTab').onclick=()=>tab(true);$('guestTab').onclick=()=>tab(false);
 $('disconnect').onclick=()=>{leave(true);stop();};
 copy('copy','outgoing');copy('copyReturn','returnCode');
 refresh();
 return {open,leave,checkpoint:remember,get host(){return host;},get guest(){return guest;},get playing(){return playing;}};
}
