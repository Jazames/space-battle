let pending = {}, priority = null, driveMode = null, initialized = false;
const $ = id => document.getElementById(id);
const percent = value => Math.max(0, Math.min(100, Number(value) || 0));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state = value => value > 65 ? 'healthy' : value > 25 ? 'damaged' : 'critical';
export function initializeDamageUI() {
 if (initialized) return; initialized = true;
 const dialog = document.createElement('dialog'); dialog.id = 'systemsDialog'; dialog.setAttribute('aria-labelledby','systemsTitle');
 dialog.innerHTML = `<button class="close" aria-label="Close systems">×</button><div class="eyebrow">WHITE CAT · DAMAGE CONTROL</div><h2 id="systemsTitle">Ship systems</h2><p id="systemsAlert" role="status"></p><div class="systems-layout"><section><h3>Internal cutaway</h3><div id="damageCutaway"></div><p class="systems-key"><span class="healthy">● Operational</span> <span class="damaged">● Damaged</span> <span class="critical">● Critical / offline</span></p><div id="systemReadouts"></div><details><summary id="rcsSummary">Cold-gas attitude control</summary><p>Remaining jets automatically compensate. Releasing the controls commands them to stop rotation.</p><div id="rcsReadouts"></div></details></section><section><h3>Drive selection</h3><label for="systemsDriveMode">Propulsion</label><select id="systemsDriveMode"><option value="fusion">Fusion drive</option><option value="chemical">Chemical backup · up to 0.5 g</option></select><p id="chemicalReadout"></p><h3>Atmosphere & repairs</h3><p id="repairSupplies"></p><div id="compartmentList"></div><p id="repairStatus"></p></section></div><section class="sensor-systems"><h3>Sensor instruments</h3><p id="sensorCapacity"></p><div id="sensorInstruments"></div><label for="sensorPriority">Processing priority</label><select id="sensorPriority"><option value="missiles">Incoming missiles</option><option value="selected">Selected target</option><option value="ships">Ship contacts</option><option value="debris">Debris</option></select><p class="hint">Damaged instruments reduce detection and tracking capacity. Priority allocates limited tracking time.</p></section>`;
 document.body.append(dialog);
 $('systemsButton')?.addEventListener('click', () => dialog.showModal());
 dialog.querySelector('.close').addEventListener('click', () => dialog.close());
 $('systemsDriveMode').addEventListener('change', event => { driveMode = event.target.value; });
 $('sensorPriority').addEventListener('change', event => { priority = event.target.value; });
 dialog.addEventListener('click', event => {
  const button = event.target.closest('button[data-compartment]'); if (!button) return;
  pending[button.dataset.action] = button.dataset.compartment;
  button.disabled = true;
 });
 const alert = document.createElement('div'); alert.id = 'damageAlert'; alert.setAttribute('role','status'); alert.hidden = true;
 document.querySelector('.ship-status')?.append(alert);
}
export function resetDamageControls(){pending={};priority=null;driveMode=null;}
export function damageCommand() { const command = {...pending}; pending = {}; if (priority) command.sensorPriority = priority; if (driveMode) command.driveMode = driveMode; return command; }
export function updateDamageUI(snapshot) {
 if (!initialized) initializeDamageUI();
 const ship = snapshot.own || snapshot.ship || snapshot, damage = ship.damage;
 if (!damage) return;
 const fusion = damage.fusion || {}, compartments = damage.compartments || [];
 const emergency = ['pending','ejecting'].includes(fusion.state);
 const fusionText = emergency ? `FUSION EMERGENCY · ${fusion.state === 'pending' ? 'Ejection in' : 'Emergency burn'} ${Math.max(0, Number(fusion.timer)||0).toFixed(1)} s` : fusion.state === 'offline' ? 'FUSION OFFLINE · reactor ejected' : 'Fusion containment stable';
 $('systemsAlert').textContent = fusionText; $('systemsAlert').className = emergency || fusion.state === 'offline' ? 'critical' : 'healthy';
 const leaks = compartments.filter(c => c.breaches?.some(b => !b.sealed)).length;
 $('damageAlert').hidden = !emergency && fusion.state !== 'offline' && !leaks;
 $('damageAlert').textContent = emergency || fusion.state === 'offline' ? fusionText : `HULL BREACH · ${leaks} compartment${leaks === 1 ? '' : 's'} · Open Systems`;
 if (!$('systemsDialog').open) return;
 $('systemsDriveMode').value = driveMode || ship.driveMode || 'fusion';
 $('chemicalReadout').textContent = 'Chemical backup · Fuel ' + percent(damage.chemical?.fuel).toFixed(0) + '% · Health ' + percent(damage.chemical?.health).toFixed(0) + '%';
 const jets=ship.rcs?.thrusters||[],online=jets.filter(t=>t.health>0).length;
 $('rcsSummary').textContent='Cold-gas control · '+online+'/'+jets.length+' jets available'+(online===0?' · NO CONTROL':online<jets.length?' · compensating':'');
 $('rcsReadouts').innerHTML=jets.map(t=>'<div class="systems-meter"><span>'+esc(t.name)+'</span><meter min="0" max="100" value="'+percent(t.health)+'"></meter><strong>'+percent(t.health).toFixed(0)+'% · '+(t.health<=0?'OFFLINE':t.firing>.02?'FIRING':'READY')+'</strong></div>').join('');
 const components = ship.components || [];
 const readouts = [...components.filter(c=>c.id!=='sensors').map(c=>[c.id === 'reactor' && fusion.ejected ? 'Reactor · ejected' : c.name || c.id,c.id === 'reactor' && fusion.ejected ? 0 : c.health]), ['Sensors',ship.sensors], ['Power available',damage.powerAvailable], ['Structural thrust limit',100*(damage.structuralLimit ?? 1)], ...Object.entries(damage.systems || {}), ['Coolant',damage.coolant],['Heat',damage.heat]];
 $('systemReadouts').innerHTML = readouts.map(([name,value])=>`<div class="systems-meter"><span>${esc(name)}</span><meter min="0" max="100" value="${percent(value)}" aria-label="${esc(name)}"></meter><strong>${percent(value).toFixed(0)}%</strong></div>`).join('');
 const coreClass = fusion.ejected || fusion.state === 'offline' ? 'offline' : emergency ? 'critical' : 'healthy';
 $('damageCutaway').innerHTML = `<svg viewBox="0 0 360 230" role="img" aria-label="Long cylindrical spine with broad forward cargo section, narrow fusion core and wider manifold. Core 2 meter diameter, manifold 4 meter diameter. Schematic, not to scale."><text x="18" y="24">AFT / DRIVE</text><text x="250" y="24">FORWARD / CARGO</text><path d="M20 96 H232 V51 H334 V181 H232 V136 H20 Z" fill="#091723" stroke="#7794a6" stroke-width="2"/><path d="M25 116 H330" stroke="#456373" stroke-dasharray="4 4"/><g class="${coreClass}"><rect x="32" y="110" width="178" height="12" rx="6"/><path d="M100 110 V66 H24" fill="none" stroke="currentColor"/><text x="24" y="58">CORE · Ø 2 m ${fusion.ejected?'EJECTED':''}</text></g><g class="${emergency?'critical':fusion.state==='offline'?'offline':'healthy'}"><rect x="210" y="104" width="17" height="24" rx="3"/><path d="M219 129 V158 H100" fill="none" stroke="currentColor"/><text x="25" y="174">MANIFOLD · Ø 4 m</text></g><text x="278" y="110" text-anchor="middle">CARGO</text><text x="278" y="126" text-anchor="middle">FORWARD HOLD</text><text x="20" y="204">Long spine · internal fusion assembly</text><text x="20" y="219">Schematic; diameters labeled in physical meters</text></svg>`; $('repairSupplies').textContent = `${damage.kits ?? 0} repair kits · Air reserve ${percent(damage.airReserve).toFixed(0)}%`;
 // Keep controls and focus stable while the simulation updates.
 const signature = compartments.map(c=>c.id).join('|');
 if ($('compartmentList').dataset.signature !== signature) {
  $('compartmentList').dataset.signature = signature;
  $('compartmentList').innerHTML = compartments.map(c=>`<article class="compartment" data-id="${esc(c.id)}"><h4>${esc(c.name||c.id)}</h4><p class="compartment-state"></p><progress max="100" aria-label="Repair progress"></progress><div><button data-action="repairCompartment" data-compartment="${esc(c.id)}">Repair breach</button> <button data-action="isolateCompartment" data-compartment="${esc(c.id)}">Isolate</button></div></article>`).join('');
 }
 compartments.forEach((c,i)=>{
  const row = $('compartmentList').children[i], breaches = (c.breaches||[]).filter(b=>!b.sealed), progress = breaches.length ? percent(Number(breaches[0].progress)/90*100) : 100;
  row.querySelector('p').textContent = `${percent(c.pressure).toFixed(0)}% pressure · ${c.isolated?'Isolated':'Connected'} · ${breaches.length} open breaches${breaches.length ? ` · Patch ${Math.round(progress*.9)}/90 s` : ""}`;
  row.className = `compartment ${state(percent(c.pressure))}`; row.querySelector('progress').value = progress; row.querySelector('progress').setAttribute('aria-label', 'Repair ' + Math.round(progress * .9) + ' of 90 seconds');
  row.querySelector('[data-action="repairCompartment"]').disabled = !breaches.length || !(damage.kits>0 || breaches.some(b=>b.kitCommitted));
  const isolate = row.querySelector('[data-action="isolateCompartment"]'); isolate.textContent = c.isolated?'Reconnect':'Isolate'; isolate.disabled = false;
 });
 $('repairStatus').textContent = damage.repairStatus || 'Repair crews standing by';
 const suite = ship.sensorSuite || {}, clusters = suite.clusters || [], instruments = clusters.flatMap(c => c.instruments || []);
 const capacity = instruments.reduce((sum,i)=>sum+Math.floor((i.capacity||0)*percent(i.health)/100),0);
 $('sensorCapacity').textContent = `Bearing-only objects: ${suite.bearingContacts?.length||0} · Tracking capacity: ${suite.capacity ?? capacity} · Active tracks: ${suite.activeTracks ?? suite.tracks?.length ?? '—'} · Instruments online ${instruments.filter(i=>i.health>0).length}/${instruments.length}`;
 const open = new Set([...$('sensorInstruments').querySelectorAll('details[open]')].map(el=>el.dataset.cluster));
 $('sensorInstruments').innerHTML = clusters.map(c=>{
  const list = c.instruments || [], health = list.length ? list.reduce((sum,i)=>sum+percent(i.health),0)/list.length : percent(c.health);
  return `<details data-cluster="${esc(c.id)}" ${open.has(c.id)?'open':''}><summary class="${state(health)}">${esc(c.name||c.id)} · ${health.toFixed(0)}% · ${list.filter(i=>i.health>0).length}/${list.length} instruments</summary><div class="instrument-grid">${list.map(i=>`<span class="${state(percent(i.health))}">${esc(i.name||i.band||i.id)} <strong>${percent(i.health).toFixed(0)}%</strong><small>${Number(i.fov)||0}° field · ${Number(i.magnification)||1}× · ${i.ranging?'active ranging':'passive'} · ${Math.floor((i.capacity||0)*percent(i.health)/100)} tracks</small></span>`).join('')}</div></details>`;
 }).join('') || `Sensor health ${percent(ship.sensors).toFixed(0)}%`;
 if (!priority && typeof suite.priority === 'string') $('sensorPriority').value = suite.priority;
}




