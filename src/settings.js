import {difficultyFor,levels} from './ai-behavior.js';

const difficultyHelp={
 novice:'Dodges every third shot. Returns one or two Fine shots per volley, then one Coarse shot against a disabled or blind ship.',
 easy:'Alternates 2 km dodges. Fires three Fine shots every 10 seconds, then one Coarse shot against a disabled or blind ship.',
 medium:'Fires at the regular pace and dodges about 4 km in random directions. Lonestar launches conventional missiles when ready.',
 hard:'Keeps up fire, varies its dodges and tries to hold 50 km. Lonestar launches one to four missiles every three minutes.'
};
export const DEFAULT_BINDINGS={pitchUp:'KeyW',pitchDown:'KeyS',yawLeft:'KeyA',yawRight:'KeyD',rollLeft:'KeyQ',rollRight:'KeyE',throttleUp:'ShiftLeft',throttleDown:'KeyZ',cut:'KeyX',fire:'Space',fragment:'KeyV',launch:'KeyG',leela:'KeyL',pilot:'F1',combat:'F2',map:'F3',audit:'F4',narrow:'Minus',widen:'Equal',pause:'KeyP',mapReset:'KeyR',next:'Enter'};
export const ACTION_LABELS={pitchUp:'Pitch up',pitchDown:'Pitch down',yawLeft:'Yaw left',yawRight:'Yaw right',rollLeft:'Roll left',rollRight:'Roll right',throttleUp:'Increase throttle',throttleDown:'Decrease throttle',cut:'Cut throttle',fire:'Fire railgun',fragment:'Cycle fragmentation',launch:'Launch missile',leela:'Ask Leela',pilot:'Maximize pilot',combat:'Maximize combat',map:'Maximize map',audit:'AI audit',narrow:'Narrow dispersion',widen:'Widen dispersion',pause:'Pause',mapReset:'Reset map angle',next:'Next tutorial step'};
export function keyLabel(code){return ({Minus:'−',Equal:'='})[code]||code.replace(/^Key/,'').replace(/^Digit/,'').replace('ShiftLeft','Left Shift').replace('ShiftRight','Right Shift').replace('ControlLeft','Left Ctrl').replace('ControlRight','Right Ctrl').replace('Arrow','');}
const validKey=code=>/^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-2])|Space|ShiftLeft|ShiftRight|ControlLeft|ControlRight|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Enter|Backspace|Minus|Equal|BracketLeft|BracketRight|Comma|Period|Slash|Semicolon|Quote|Backslash|Backquote|Home|End|PageUp|PageDown|Insert|Delete|Numpad[0-9])$/.test(code);
export function loadSettings(storage){
 let data={};
 try{data=JSON.parse(storage.getItem('white-cat-options')||'{}')||{};}catch{}
 const bindings={...DEFAULT_BINDINGS};
 // Preserve older custom bindings even when a new default is already taken.
 for(const action of Object.keys(bindings)){
  const code=data.bindings?.[action];
  if(validKey(code))bindKey({bindings},action,code);
 }
 if(!data.bindingVersion&&bindings.throttleDown==='ControlLeft'&&!Object.values(bindings).includes('KeyZ'))bindings.throttleDown='KeyZ';
 return {invertCameraY:data.invertCameraY===true,invertShipY:data.invertShipY===true,swapMouse:data.swapMouse===true,difficulty:difficultyFor(data.difficulty),bindings,volume:Number.isFinite(data.volume)?Math.max(0,Math.min(1,data.volume)):.5};
}
export function adjustThrottle(value,direction,dt){
 return Math.max(0,Math.min(1,value+direction*dt/7));
}
export function bindKey(settings,action,code){const previous=settings.bindings[action],other=Object.keys(settings.bindings).find(a=>a!==action&&settings.bindings[a]===code);if(other)settings.bindings[other]=previous;settings.bindings[action]=code;}
function pitchAction(action,settings){
 if(!settings.invertShipY)return action;
 if(action==='pitchUp')return 'pitchDown';
 if(action==='pitchDown')return 'pitchUp';
 return action;
}
export function canonicalKey(settings,code){const action=Object.keys(settings.bindings).find(a=>settings.bindings[a]===code);return action?DEFAULT_BINDINGS[pitchAction(action,settings)]:null;}
export function formatControls(text,settings){const tokens={G:'launch',L:'leela',F1:'pilot',F2:'combat',F3:'map',F4:'audit',Enter:'next',P:'pause',R:'mapReset','W':'pitchUp','S':'pitchDown','A':'yawLeft','D':'yawRight','Q':'rollLeft','E':'rollRight','X':'cut','V':'fragment','SPACE':'fire','Space':'fire','SHIFT':'throttleUp','LEFT SHIFT':'throttleUp','Left Shift':'throttleUp','Z':'throttleDown'};return text.replace(/LEFT SHIFT|Left Shift|SHIFT|SPACE|Space|Enter|F[1-4]|\b[WSADQEXZVGLRP]\b/g,t=>keyLabel(settings.bindings[pitchAction(tokens[t],settings)])).replace(/(Right|Left|right|left)-(drag|click)/g,(all,b,g)=>settings.swapMouse?({Right:'Left',Left:'Right',right:'left',left:'right'})[b]+'-'+g:all);}
export function createOptions(settings,{onChange,onOpen,onClose}){
 const dialog=document.createElement('dialog');dialog.id='optionsDialog';dialog.innerHTML='<h2>Options</h2><label>Onboard sound volume <output data-volume-label></output><input data-volume type="range" min="0" max="100" aria-label="Onboard sound volume"></label><p>Only your own railgun and onboard warning tones are audible.</p><label>Opponent difficulty <select data-difficulty aria-label="Opponent difficulty"></select></label><p data-behavior aria-live="polite"></p><p>All levels use the same sensors. Heian Maru and Ice-Tow always fly straight away.</p><h3>Vertical controls</h3><label><input type="checkbox" data-camera-y> Invert Y-axis for combat and map rotation</label><br><label><input type="checkbox" data-ship-y> Invert Y-axis for ship steering</label><br><label><input type="checkbox" data-swap> Swap left and right mouse buttons for selection and rotation</label><h3>Key bindings</h3><p>Click a control, then press its new key. Duplicate bindings swap. Escape cancels.</p><div class="key-bindings"></div><p data-message role="status"></p><button data-default>Reset controls to defaults</button> <button data-close class="primary">Done</button>';document.body.append(dialog);
 const swap=dialog.querySelector('[data-swap]');
 swap.onchange=()=>{settings.swapMouse=swap.checked;save();};
 const cameraY=dialog.querySelector('[data-camera-y]'),shipY=dialog.querySelector('[data-ship-y]');
 cameraY.onchange=()=>{settings.invertCameraY=cameraY.checked;save();};
 shipY.onchange=()=>{settings.invertShipY=shipY.checked;save();draw();};
 let pending=null;const list=dialog.querySelector('.key-bindings'),volume=dialog.querySelector('[data-volume]'),difficulty=dialog.querySelector('[data-difficulty]');
 for(const level of levels)difficulty.add(new Option(level[0].toUpperCase()+level.slice(1),level));
 function save(){try{localStorage.setItem('white-cat-options',JSON.stringify({...settings,bindingVersion:2}));dialog.querySelector('[data-message]').textContent='Options saved';}catch{dialog.querySelector('[data-message]').textContent='Options apply for this session; browser storage is unavailable.';}onChange();}
 function draw(){
  swap.checked=settings.swapMouse;cameraY.checked=settings.invertCameraY;
  shipY.checked=settings.invertShipY;
  difficulty.value=difficultyFor(settings.difficulty);
  dialog.querySelector('[data-behavior]').textContent=difficultyHelp[difficulty.value];
  list.replaceChildren();for(const action of Object.keys(ACTION_LABELS)){const row=document.createElement('label');row.textContent=ACTION_LABELS[pitchAction(action,settings)];const b=document.createElement('button');b.textContent=pending===action?'Press a key…':keyLabel(settings.bindings[action]);b.onclick=()=>{pending=action;draw();};row.append(b);list.append(row);}volume.value=String(Math.round(settings.volume*100));dialog.querySelector('[data-volume-label]').textContent=volume.value+'%';}
 document.addEventListener('keydown',e=>{if(!dialog.open||!pending)return;e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape'){pending=null;draw();return;}if(!validKey(e.code))return;bindKey(settings,pending,e.code);pending=null;save();draw();},true);
 difficulty.onchange=()=>{settings.difficulty=difficulty.value;save();draw();};volume.oninput=()=>{settings.volume=Number(volume.value)/100;save();draw();};dialog.querySelector('[data-default]').onclick=()=>{settings.bindings={...DEFAULT_BINDINGS};settings.swapMouse=false;settings.invertCameraY=settings.invertShipY=false;pending=null;save();draw();};dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{pending=null;onClose();});
 return {open(){onOpen();draw();dialog.showModal();}};
}

