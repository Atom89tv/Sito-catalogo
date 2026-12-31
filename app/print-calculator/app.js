import {
  parsePrintFile, createManualPrint, createSpool, updateSpool, suggestSpoolMatches,
  calculatePrintCost, createQuote, confirmPrintOutcome, undoPrintOutcome,
  resolveActualGramsBySlot,
  createInitialState, deserializeState, serializeState
} from './print-core.js?v=2';

const $ = (id) => document.getElementById(id);
const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const num = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'printCalculator.v1';

let wrapper = load();
let state = wrapper.core;
let currentPrint = null;
let plateIndex = 0;
let assignments = {};
let suggestions = [];
let calculation = null;
let currentQuoteId = null;
let pendingSlot = null;
let thumbUrl = null;
let dialogAction = null;
let dialogShowActual = false;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.core) return { core: deserializeState(raw.core), archivedIds: raw.archivedIds || [] };
  } catch {}
  return { core: createInitialState(), archivedIds: [] };
}
function save() {
  wrapper.core = state;
  try {
    localStorage.setItem(KEY, JSON.stringify({ core: JSON.parse(serializeState(state)), archivedIds: wrapper.archivedIds }));
  } catch {
    const el = $('resultStatus');
    if (el) el.textContent = 'Attenzione: non riesco a salvare sul dispositivo (spazio pieno o storage bloccato). Esporta i dati locali per non perderli.';
  }
}
function ensureMaterialOption(value) {
  if (!value) return;
  const select = $('spoolMaterial');
  if (![...select.options].some(o => o.value === value)) {
    const option = document.createElement('option');
    option.value = value; option.textContent = value;
    select.appendChild(option);
  }
  select.value = value;
}
function profile() {
  let p = state.printerProfiles.find(x => x.id === 'bambu-a1-pla') || state.printerProfiles[0];
  if (!p) { p = createInitialState().printerProfiles[0]; state.printerProfiles = [p]; }
  return p;
}
function activeSpools() { return state.spools.filter(s => !wrapper.archivedIds.includes(s.id)); }
function spoolName(s) { return s.brand || `${s.material} ${s.colorName || s.color || ''}`.trim(); }
function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '—';
  const h = Math.floor(sec/3600), m = Math.round((sec%3600)/60);
  return h ? `${h} h ${String(m).padStart(2,'0')} min` : `${m} min`;
}
function plate() { return currentPrint?.plates?.[plateIndex] || null; }
function printForCalc() {
  if (!currentPrint) return null;
  const p = plate();
  if (!p) return currentPrint;
  return { ...currentPrint, plates:[p], filaments:p.filaments || [], estimatedSeconds:p.estimatedSeconds, layerCount:p.layerCount };
}

function syncSettingsInputs() {
  const s = state.settings, p = profile();
  $('tariff').value = s.electricityEurPerKwh;
  $('watts').value = p.averageWatts;
  $('wear').value = p.maintenanceEurPerHour;
  $('failurePct').value = s.failureReservePercent;
  $('marginPct').value = s.marginPercent;
  $('rounding').value = String(s.roundingEur);
  $('laborEnabled').checked = !!s.laborEnabled;
  $('laborCost').value = s.laborEur || 0;
  $('packagingEnabled').checked = !!s.packagingEnabled;
  $('packagingCost').value = s.packagingEur || 0;
}
function readSettings() {
  const s = state.settings, p = profile();
  s.electricityEurPerKwh = Math.max(0, parseFloat($('tariff').value) || 0);
  p.averageWatts = Math.max(0, parseFloat($('watts').value) || 0);
  p.maintenanceEurPerHour = Math.max(0, parseFloat($('wear').value) || 0);
  p.purchasePriceEur = 0;
  s.failureReservePercent = Math.min(90, Math.max(0, parseFloat($('failurePct').value) || 0));
  s.marginPercent = Math.min(95, Math.max(0, parseFloat($('marginPct').value) || 0));
  s.roundingEur = parseFloat($('rounding').value) || 0.5;
  s.laborEnabled = $('laborEnabled').checked;
  s.laborEur = Math.max(0, parseFloat($('laborCost').value) || 0);
  s.packagingEnabled = $('packagingEnabled').checked;
  s.packagingEur = Math.max(0, parseFloat($('packagingCost').value) || 0);
  save();
}

function renderSpools() {
  const list = $('spoolList');
  const spools = activeSpools();
  if (!spools.length) {
    list.innerHTML = '<p class="empty">Nessuna bobina in libreria. Aggiungi la prima qui sotto: prezzo e peso iniziale servono per il costo al grammo.</p>';
    return;
  }
  list.innerHTML = spools.map(s => `
    <article class="spool-item">
      <span class="swatch" style="background:${esc(s.color || '#888')}"></span>
      <div class="spool-main">
        <strong>${esc(spoolName(s))}</strong>
        <small>${esc(s.material)} · ${num.format(s.remainingGrams)} g rimasti su ${num.format(s.initialNetGrams)} g · ${eur.format(s.purchasePriceEur)}${s.amsSlot ? ` · AMS ${s.amsSlot}` : ''}</small>
        <div class="mini-actions">
          <button type="button" data-act="edit" data-id="${esc(s.id)}">Modifica / pesa</button>
          <button type="button" data-act="dup" data-id="${esc(s.id)}">Duplica</button>
          <button type="button" data-act="archive" data-id="${esc(s.id)}">Archivia</button>
        </div>
      </div>
    </article>`).join('');
}

function renderPlate() {
  const has = !!currentPrint && currentPrint.ok !== false;
  $('plateEmpty').hidden = has;
  $('plateBox').hidden = !has;
  if (!has) { renderSlots(); renderResult(); return; }
  const p = plate();
  $('fileName').textContent = `${currentPrint.fileName}${currentPrint.slicer ? ' · ' + currentPrint.slicer : ''}${currentPrint.printerModel ? ' · ' + currentPrint.printerModel : ''}`;
  const sel = $('plateSelect');
  $('plateSelectWrap').hidden = (currentPrint.plates || []).length < 2;
  sel.innerHTML = (currentPrint.plates || []).map((pl,i)=>`<option value="${i}" ${i===plateIndex?'selected':''}>Piatto ${pl.index}</option>`).join('');
  const grams = (p?.filaments || []).reduce((a,f)=>a+(f.grams||0),0);
  $('statTime').textContent = fmtTime(p?.estimatedSeconds);
  $('statLayers').textContent = p?.layerCount ?? '—';
  $('statGrams').textContent = grams ? `${num.format(grams)} g` : '—';
  $('statSlots').textContent = (p?.filaments || []).length || '—';
  const warns = [...(currentPrint.warnings || [])].map(w=>w.message);
  if ((p?.filaments||[]).some(f=>f.grams!=null)) warns.push('I grammi dello slicer possono includere supporti, prime tower e purge: non vengono ripartiti inventando numeri.');
  $('plateWarnings').textContent = warns.join(' ');
  const img = $('plateThumb');
  if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = null; }
  if (currentPrint.thumbnail?.bytes) {
    thumbUrl = URL.createObjectURL(new Blob([currentPrint.thumbnail.bytes], {type:'image/png'}));
    img.src = thumbUrl; img.hidden = false;
  } else img.hidden = true;
  renderSlots();
  renderResult();
}

function refreshSuggestions() {
  const p = plate();
  suggestions = p ? suggestSpoolMatches(p.filaments || [], activeSpools()) : [];
  for (const sug of suggestions) {
    if (!(sug.slot in assignments) && sug.suggestedSpoolId) assignments[sug.slot] = sug.suggestedSpoolId;
  }
}
function renderSlots() {
  const box = $('slots');
  const p = plate();
  if (!currentPrint || currentPrint.ok === false || !p) {
    box.innerHTML = '<p class="empty">Importa una stampa per vedere gli slot.</p>'; return;
  }
  refreshSuggestions();
  const spools = activeSpools();
  box.innerHTML = (p.filaments || []).map(f => {
    const sug = suggestions.find(x=>x.slot===f.slot);
    const chosenId = assignments[f.slot] || '';
    const spool = spools.find(s=>s.id===chosenId);
    let cls = 'ok', msg = 'Bobina abbinata.';
    if (!spool) { cls='bad'; msg='Senza bobina: scegli o crea una bobina per calcolare il costo.'; }
    else if (f.grams != null && spool.remainingGrams < f.grams) {
      cls='warn';
      msg = `Insufficiente: richiesti ${num.format(f.grams)} g, rimasti ${num.format(spool.remainingGrams)} g, mancano ${num.format(f.grams-spool.remainingGrams)} g.`;
    } else if (sug?.ambiguous && chosenId === sug.suggestedSpoolId) {
      cls='warn'; msg='Suggerimento ambiguo: controlla che sia la bobina giusta, colore e slot non la identificano con certezza.';
    } else if (sug?.suggestedSpoolId === chosenId) msg='Suggerita da slot/materiale/colore: conferma con la scelta qui sotto.';
    return `<article class="slot ${cls}">
      <div class="slot-head"><span class="swatch" style="background:${esc(f.color || '#888')}"></span>
      <strong>Slot AMS ${f.slot} · ${esc(f.material || 'materiale ?')}</strong>
      <span>${f.grams!=null?num.format(f.grams)+' g':'grammi ?'}${f.meters!=null?' · '+num.format(f.meters)+' m':''}</span></div>
      <label>Bobina
        <select data-slot="${f.slot}" class="slot-select">
          <option value="">— scegli bobina —</option>
          ${spools.map(s=>`<option value="${esc(s.id)}" ${s.id===chosenId?'selected':''}>${esc(spoolName(s))} · ${esc(s.material)} · ${num.format(s.remainingGrams)} g rimasti</option>`).join('')}
        </select>
      </label>
      <p class="slot-msg">${esc(msg)}</p>
      <button type="button" class="ghost small" data-quick="${f.slot}">Crea bobina per questo slot</button>
    </article>`;
  }).join('') || '<p class="empty">Nessun filamento rilevato nel file.</p>';
}

function renderResult() {
  calculation = null;
  const print = printForCalc();
  const bd = $('breakdown');
  if (!print || currentPrint.ok === false || !(print.filaments||[]).length) {
    $('totalCost').textContent = '—'; $('salePrice').textContent = '—'; bd.innerHTML='';
    $('resultStatus').textContent = 'Importa una stampa e abbina le bobine per vedere costo stimato e prezzo consigliato.';
    $('saveQuoteBtn').disabled = $('printedBtn').disabled = $('failedBtn').disabled = true;
    return;
  }
  try {
    calculation = calculatePrintCost({ print, spools: activeSpools(), assignments, printerProfile: profile(), settings: state.settings });
  } catch (e) {
    $('resultStatus').textContent = e.message; return;
  }
  const b = calculation.breakdown;
  $('totalCost').textContent = eur.format(calculation.estimatedCostEur);
  $('salePrice').textContent = eur.format(calculation.salePrice.recommendedEur);
  const rows = [
    ['Filamento', b.filamentEur],
    [`Elettricità (${b.electricityKwh ?? '—'} kWh × ${num.format(b.electricityEurPerKwh)} €/kWh)`, b.electricityEur],
    [`Usura (${num.format(b.wearRateEurPerHour)} €/ora)`, b.wearEur],
    ...(b.laborEur ? [['Manodopera', b.laborEur]] : []),
    ...(b.packagingEur ? [['Imballo', b.packagingEur]] : []),
    [`Margine fallimenti ${num.format(b.failureReservePercent)}%`, b.failureReserveEur],
    [`Utile stimato al prezzo consigliato (margine ${num.format(calculation.salePrice.marginPercent)}%)`, calculation.salePrice.estimatedProfitEur],
  ];
  bd.innerHTML = rows.map(([k,v])=>`<li><span>${esc(k)}</span><strong>${v==null?'—':eur.format(v)}</strong></li>`).join('');
  const warns = [...new Set(calculation.warnings.map(w=>w.message))];
  $('resultStatus').textContent = calculation.complete
    ? 'Stima completa con i dati del file e le tue impostazioni. ' + (warns.join(' ') || '')
    : 'Stima parziale: ' + warns.join(' ');
  const canSave = calculation.complete;
  $('saveQuoteBtn').disabled = !canSave;
  $('printedBtn').disabled = !canSave;
  $('failedBtn').disabled = !canSave;
}

function renderHistory() {
  const box = $('historyList');
  if (!state.quotes.length) { box.innerHTML = '<p class="empty">Nessun preventivo salvato su questo dispositivo.</p>'; return; }
  const label = { quote:'Preventivo', printed:'Stampato · grammi scalati', failed:'Fallita/parziale · grammi scalati' };
  box.innerHTML = [...state.quotes].reverse().map(q => `
    <article class="history-item">
      <div><strong>${esc(q.name)}</strong>
      <small>${new Date(q.createdAt).toLocaleString('it-IT')} · ${esc(label[q.status]||q.status)} · costo ${eur.format(q.calculation.estimatedCostEur)} · prezzo ${eur.format(q.calculation.salePrice.recommendedEur)}</small></div>
      <div class="mini-actions">
        ${(q.status==='printed'||q.status==='failed') ? `<button type="button" data-undo="${esc(q.id)}">Annulla scalata</button>` : ''}
        ${q.status==='quote' ? `<button type="button" data-delquote="${esc(q.id)}">Elimina</button>` : ''}
      </div>
    </article>`).join('');
}
function renderAll() { renderSpools(); renderPlate(); renderHistory(); }

async function handleFile(file) {
  if (!file) return;
  $('importStatus').textContent = 'Leggo il file sul dispositivo…';
  try {
    const parsed = await parsePrintFile({ name: file.name, data: await file.arrayBuffer(), type: file.type });
    if (parsed.ok === false) {
      currentPrint = null; assignments = {}; currentQuoteId = null;
      $('importStatus').textContent = parsed.warnings.map(w=>w.message).join(' ') + ' In Bambu Studio fai lo slicing ed esporta .gcode.3mf, oppure usa “Inserisci a mano”.';
      $('manualBox').hidden = false;
      renderAll(); return;
    }
    currentPrint = parsed; plateIndex = 0; assignments = {}; currentQuoteId = null;
    const dup = parsed.hash && state.quotes.some(q=>q.print.hash===parsed.hash);
    $('importStatus').textContent = `File letto localmente: ${parsed.fileName}. Controlla piatto e abbinamento bobine.` + (dup ? ' Attenzione: questo file risulta già in un preventivo salvato.' : '');
    renderAll();
    document.querySelector('[aria-labelledby="plateTitle"]')?.scrollIntoView({behavior:'smooth', block:'start'});
  } catch (e) {
    $('importStatus').textContent = 'Non riesco a leggere questo file: ' + e.message;
  }
}

function ensureQuote() {
  if (currentQuoteId) {
    const existing = state.quotes.find(q=>q.id===currentQuoteId && q.status==='quote');
    if (existing) return existing;
  }
  const q = createQuote({ print: printForCalc(), calculation, assignments, printerProfileId: profile().id });
  state.quotes.push(q); currentQuoteId = q.id; save(); renderHistory();
  return q;
}
function openDialog(title, bodyHtml, action, showActual=false) {
  $('confirmTitle').textContent = title;
  $('confirmBody').innerHTML = bodyHtml;
  $('actualGramsWrap').hidden = !showActual;
  $('completionWrap').hidden = !showActual;
  $('actualGrams').value = '';
  $('completionPct').value = '50';
  dialogAction = action;
  dialogShowActual = showActual;
  $('confirmDlg').showModal();
}
function deductionSummary(percent=100, actualTotal=null) {
  const lines = calculation.filamentLines.filter(l=>l.spoolId && l.grams!=null);
  const bySlot = resolveActualGramsBySlot(lines, {
    completionPercent: percent,
    actualGramsRaw: actualTotal==null ? '' : String(actualTotal)
  });
  return deductionSummaryBySlot(bySlot);
}
function deductionSummaryBySlot(bySlot) {
  const lines = calculation.filamentLines.filter(l=>l.spoolId && l.grams!=null);
  return lines.map(l=>{
    const spool = state.spools.find(s=>s.id===l.spoolId);
    const grams = bySlot[l.slot] ?? 0;
    return `<li>Slot ${l.slot}: ${num.format(grams)} g da ${esc(spool?spoolName(spool):'bobina')} (rimasti ${spool?num.format(spool.remainingGrams):'—'} g)</li>`;
  }).join('');
}
function refreshDeductionSummary() {
  if (!dialogShowActual || !calculation) return;
  const list = $('deductionList');
  if (!list) return;
  const lines = calculation.filamentLines.filter(l=>l.spoolId && l.grams!=null);
  const bySlot = resolveActualGramsBySlot(lines, {
    completionPercent: parseFloat($('completionPct').value)||0,
    actualGramsRaw: $('actualGrams').value
  });
  list.innerHTML = deductionSummaryBySlot(bySlot);
}

// Events
$('fileInput').addEventListener('change', e => handleFile(e.target.files[0]));
const dz = $('dropZone');
['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag');}));
['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');}));
dz.addEventListener('drop', e => handleFile(e.dataTransfer.files[0]));
$('manualBtn').addEventListener('click', ()=>{ $('manualBox').hidden = !$('manualBox').hidden; });
$('manualApply').addEventListener('click', ()=>{
  const grams = parseFloat($('manualGrams').value), hours = parseFloat($('manualHours').value);
  if (!(grams>0) || !(hours>0)) { $('importStatus').textContent='Inserisci grammi e ore maggiori di zero.'; return; }
  currentPrint = createManualPrint({
    name: $('manualName').value || 'Stampa manuale',
    estimatedSeconds: Math.round(hours*3600),
    layerCount: parseInt($('manualLayers').value)||null,
    filaments: [{ slot:1, material:$('manualType').value||'PLA', color:$('manualColor').value, grams }]
  });
  plateIndex=0; assignments={}; currentQuoteId=null;
  $('importStatus').textContent='Dati manuali pronti. Abbina una bobina qui sotto.';
  renderAll();
});
$('plateSelect').addEventListener('change', e=>{ plateIndex=parseInt(e.target.value)||0; assignments={}; currentQuoteId=null; renderPlate(); });

document.addEventListener('change', e=>{
  if (e.target.classList?.contains('slot-select')) {
    const slot = e.target.dataset.slot;
    if (e.target.value) assignments[slot]=e.target.value; else delete assignments[slot];
    currentQuoteId=null; renderSlots(); renderResult();
  }
});
document.addEventListener('click', e=>{
  const quick = e.target.closest('[data-quick]');
  if (quick) {
    pendingSlot = parseInt(quick.dataset.quick);
    const f = plate()?.filaments.find(x=>x.slot===pendingSlot);
    $('spoolId').value=''; $('spoolName').value = f ? `${f.material||'PLA'} slot ${pendingSlot}` : '';
    ensureMaterialOption(f?.material || 'PLA');
    if (f?.color) $('spoolColor').value = f.color;
    $('spoolInitial').value=1000; $('spoolPrice').value=''; $('spoolRemaining').value='';
    $('spoolFormWrap').open = true;
    $('spoolFormWrap').scrollIntoView({behavior:'smooth'});
    $('spoolPrice').focus();
    return;
  }
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    const spool = state.spools.find(s=>s.id===actBtn.dataset.id);
    if (!spool) return;
    if (actBtn.dataset.act==='edit') {
      $('spoolId').value=spool.id; $('spoolName').value=spoolName(spool);
      ensureMaterialOption(spool.material || 'Altro');
      $('spoolColor').value=spool.color||'#e08a4c'; $('spoolInitial').value=spool.initialNetGrams;
      $('spoolPrice').value=spool.purchasePriceEur; $('spoolRemaining').value=spool.remainingGrams;
      $('spoolFormWrap').open=true; $('spoolFormWrap').scrollIntoView({behavior:'smooth'});
    } else if (actBtn.dataset.act==='dup') {
      const copy = createSpool({...spool, id:undefined, brand:spoolName(spool)+' (copia)'});
      state.spools.push(copy); save(); renderAll();
    } else if (actBtn.dataset.act==='archive') {
      openDialog('Archiviare bobina?', `<p>${esc(spoolName(spool))} sparirà da libreria e abbinamenti. Lo storico resta intatto.</p>`, ()=>{
        wrapper.archivedIds.push(spool.id); save(); renderAll();
      });
    }
    return;
  }
  const undo = e.target.closest('[data-undo]');
  if (undo) {
    openDialog('Annullare la scalata?', '<p>I grammi scalati tornano sulle bobine e il preventivo torna modificabile.</p>', ()=>{
      state = undoPrintOutcome(state, undo.dataset.undo).state; save(); renderAll();
      $('resultStatus').textContent='Scalata annullata, grammi ripristinati.';
    });
    return;
  }
  const del = e.target.closest('[data-delquote]');
  if (del) {
    openDialog('Eliminare preventivo?', '<p>Il preventivo verrà rimosso dallo storico locale.</p>', ()=>{
      state.quotes = state.quotes.filter(q=>q.id!==del.dataset.delquote); save(); renderHistory();
    });
  }
});

$('spoolForm').addEventListener('submit', e=>{
  e.preventDefault();
  const id = $('spoolId').value;
  const initial = parseFloat($('spoolInitial').value)||1000;
  const remainingRaw = $('spoolRemaining').value;
  const data = {
    id: id || undefined,
    brand: $('spoolName').value.trim(),
    material: $('spoolMaterial').value,
    color: $('spoolColor').value,
    initialNetGrams: initial,
    remainingGrams: remainingRaw==='' ? initial : parseFloat(remainingRaw),
    purchasePriceEur: parseFloat($('spoolPrice').value)||0,
    amsSlot: pendingSlot || undefined
  };
  let spool;
  if (id) {
    const i = state.spools.findIndex(s=>s.id===id);
    spool = i>=0 ? updateSpool(state.spools[i], data) : createSpool(data);
    if (i>=0) state.spools[i] = spool; else state.spools.push(spool);
  } else {
    spool = createSpool(data);
    state.spools.push(spool);
  }
  if (pendingSlot) { assignments[pendingSlot]=spool.id; pendingSlot=null; }
  currentQuoteId=null;
  save(); e.target.reset(); $('spoolId').value=''; $('spoolInitial').value=1000;
  $('spoolFormWrap').open=false; renderAll();
});
$('spoolCancel').addEventListener('click', ()=>{ $('spoolForm').reset(); $('spoolId').value=''; $('spoolFormWrap').open=false; pendingSlot=null; });

['tariff','watts','wear','failurePct','marginPct','rounding','laborEnabled','laborCost','packagingEnabled','packagingCost']
  .forEach(id=>$(id).addEventListener('input', ()=>{ readSettings(); currentQuoteId=null; renderResult(); }));
$('tariffItaly').addEventListener('click', ()=>{ $('tariff').value='0.32'; state.settings.electricityPreset='italia-media-stima'; readSettings(); currentQuoteId=null; renderResult(); });
$('tariffArera').addEventListener('click', ()=>{ $('tariff').value='0.4343'; state.settings.electricityPreset='arera-2026-q4'; readSettings(); currentQuoteId=null; renderResult(); });

$('saveQuoteBtn').addEventListener('click', ()=>{
  const q = ensureQuote();
  $('resultStatus').textContent = `Preventivo salvato nello storico (${q.name}). Nessun grammo scalato finché non confermi l'esito.`;
});
$('printedBtn').addEventListener('click', ()=>{
  openDialog('Segna come stampato', `<p>Confermi che la stampa è riuscita? Verranno scalati:</p><ul>${deductionSummary(100)}</ul><p>Potrai annullare dallo storico.</p>`, ()=>{
    try {
      const q = ensureQuote();
      state = confirmPrintOutcome(state, q.id, { outcome:'success' }).state;
      currentQuoteId=null; save(); renderAll();
      $('resultStatus').textContent='Stampato confermato e grammi scalati. Annullabile dallo storico.';
    } catch(err){ $('resultStatus').textContent=err.message; }
  });
});
$('failedBtn').addEventListener('click', ()=>{
  openDialog('Segna fallita o parziale', `<p>Indica percentuale completata oppure grammi reali consumati in totale. Se inserisci i grammi reali, vengono ripartiti in proporzione tra gli slot.</p><ul id="deductionList">${deductionSummary(50)}</ul>`, ()=>{
    try {
      const q = ensureQuote();
      const percent = Math.min(100, Math.max(0, parseFloat($('completionPct').value)||0));
      const lines = calculation.filamentLines.filter(l=>l.spoolId && l.grams!=null);
      const actualGramsBySlot = resolveActualGramsBySlot(lines, {
        completionPercent: percent,
        actualGramsRaw: $('actualGrams').value
      });
      state = confirmPrintOutcome(state, q.id, { outcome:'failed', completionPercent:percent, actualGramsBySlot }).state;
      currentQuoteId=null; save(); renderAll();
      $('resultStatus').textContent='Esito fallito/parziale registrato e grammi scalati. Annullabile dallo storico.';
    } catch(err){ $('resultStatus').textContent=err.message; }
  }, true);
});
$('completionPct').addEventListener('input', refreshDeductionSummary);
$('actualGrams').addEventListener('input', refreshDeductionSummary);
$('confirmCancel').addEventListener('click', ()=>$('confirmDlg').close());
$('confirmAccept').addEventListener('click', ()=>{ const fn=dialogAction; dialogAction=null; $('confirmDlg').close(); fn?.(); });

$('exportBtn').addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify({core:JSON.parse(serializeState(state)), archivedIds:wrapper.archivedIds}, null, 2)], {type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='print-calculator-dati.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
});
$('importDataInput').addEventListener('change', async e=>{
  const file=e.target.files[0]; if(!file) return;
  try {
    const raw=JSON.parse(await file.text());
    state=deserializeState(raw.core||raw); wrapper.archivedIds=raw.archivedIds||[];
    save(); syncSettingsInputs(); renderAll();
    $('resultStatus').textContent='Dati locali importati.';
  } catch { $('resultStatus').textContent='File dati non valido, nulla è stato sostituito.'; }
});

syncSettingsInputs();
renderAll();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(()=>{});
