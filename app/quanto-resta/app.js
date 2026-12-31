const KEY='budgetCasa.v1';const $=id=>document.getElementById(id);
const DEFAULT_CATS=[
{id:'cibo',name:'Cibo',icon:'🧺',color:'#16a34a'},{id:'casa',name:'Casa',icon:'🏠',color:'#e63b2e'},
{id:'bollette',name:'Bollette',icon:'💡',color:'#f59e0b'},{id:'trasporti',name:'Trasporti',icon:'🚌',color:'#0284c7'},
{id:'auto',name:'Auto e carburante',icon:'🚗',color:'#0ea5e9'},{id:'famiglia',name:'Figli e famiglia',icon:'🧸',color:'#ec4899'},
{id:'salute',name:'Salute',icon:'💊',color:'#14b8a6'},{id:'svago',name:'Svago',icon:'🎉',color:'#8b5cf6'},
{id:'abbigliamento',name:'Abbigliamento',icon:'👕',color:'#f97316'},{id:'altro',name:'Altro',icon:'🏷️',color:'#78716c'}];
const CAT_ICONS=['🧺','🏠','💡','🚌','🚗','🧸','💊','🎉','👕','🍕','☕','🐶','🌿','🎁','📚','💻','⚽','✈️','💈','🧹','🔧','❤️','⭐','🏷️'];
const CAT_COLORS=['#16a34a','#e63b2e','#f59e0b','#0284c7','#ec4899','#14b8a6','#8b5cf6','#f97316','#65a30d','#dc2626','#0891b2','#78716c'];
let db=JSON.parse(localStorage.getItem(KEY)||'null')||{incomes:[],expenses:[],bills:[],goal:{name:'Salvadanaio',targetCent:0},savings:[],categories:structuredClone(DEFAULT_CATS)};
db.settings=db.settings||{hideAmounts:false,reminders:{enabled:false,daysBefore:3}};db.settings.reminders=db.settings.reminders||{enabled:false,daysBefore:3};
function normalizeDb(){db.incomes=db.incomes||[];db.expenses=db.expenses||[];db.bills=db.bills||[];db.savings=db.savings||[];db.goal=db.goal||{name:'Salvadanaio',targetCent:0};
 if(!Array.isArray(db.categories)||!db.categories.length)db.categories=structuredClone(DEFAULT_CATS);
 const aliases={'Spesa alimentare':'Cibo'};
 db.expenses.forEach(x=>{if(aliases[x.category])x.category=aliases[x.category];
  let c=db.categories.find(y=>y.id===x.categoryId)||db.categories.find(y=>y.name.toLowerCase()===String(x.category||'').toLowerCase());
  if(!c){c={id:'cat'+Math.random().toString(36).slice(2,8),name:x.category||'Altro',icon:'🏷️',color:'#78716c'};db.categories.push(c)}
  x.categoryId=c.id;x.category=c.name});
 db.categories.forEach(c=>{c.icon=c.icon||'🏷️';c.color=c.color||'#16a34a'})}
normalizeDb();
const catById=id=>db.categories.find(c=>c.id===id)||db.categories.find(c=>c.name==='Altro')||db.categories[0];
const catIcon=c=>c.iconImage?`<img src="${c.iconImage}" alt="">`:esc(c.icon||'🏷️');
const catOptions=sel=>db.categories.map(c=>`<option value="${esc(c.id)}" ${c.id===sel?'selected':''}>${esc(c.icon||'🏷️')} ${esc(c.name)}</option>`).join('');
let cur=new Date();cur.setDate(1);
const fmt=c=>(c/100).toLocaleString('it-IT',{style:'currency',currency:'EUR'});
const money=c=>db.settings.hideAmounts?'€ ••••':fmt(c);
const ym=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const BILL_TYPES={bolletta:{label:'Bolletta',icon:'💡'},bollo_auto:{label:'Bollo auto',icon:'🚗'},assicurazione_auto:{label:'Assicurazione auto',icon:'🛡️'},assicurazione_casa:{label:'Assicurazione casa',icon:'🏠'},altra_scadenza:{label:'Altra scadenza',icon:'📅'},personalizzata:{label:'Voce personalizzata',icon:'✏️'}};
const billType=x=>BILL_TYPES[x.kind]||BILL_TYPES.bolletta;
const billTitle=x=>{const t=billType(x);return t.icon+' '+(x.label||t.label)};
const save=()=>{localStorage.setItem(KEY,JSON.stringify(db));render()};
const toast=t=>{const e=$('toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),2200)};
const cents=v=>Math.round(parseFloat(String(v).replace(',','.'))*100);
function monthData(){const m=ym(cur);
 const incomes=db.incomes.filter(x=>x.month===m||(x.recurring&&x.month<=m));
 const expenses=db.expenses.filter(x=>x.date.startsWith(m));
 const billsPaid=db.bills.filter(x=>x.status==='pagata'&&(x.paidDate||'').startsWith(m));
 const savings=db.savings.filter(x=>x.date.startsWith(m));
 const sum=a=>a.reduce((s,x)=>s+x.amountCent,0);
 const inc=sum(incomes),out=sum(expenses),bp=sum(billsPaid),sv=sum(savings);
 const upcoming=db.bills.filter(x=>x.status!=='pagata');
 return{m,incomes,expenses,billsPaid,savings,inc,out,bp,sv,avail:inc-out-bp-sv,upcoming,upSum:sum(upcoming)}}
function li(title,sub,amt,cls,btns=''){return `<li><div>${esc(title)}<small>${esc(sub)}</small></div><span class="amt ${cls}">${amt}</span>${btns}</li>`}
function render(){const d=monthData();
 $('monthLabel').textContent=cur.toLocaleDateString('it-IT',{month:'long',year:'numeric'});const eb=$('eyeBtn');eb.textContent=db.settings.hideAmounts?'🙈':'👁️';eb.setAttribute('aria-pressed',db.settings.hideAmounts);eb.setAttribute('aria-label',db.settings.hideAmounts?'Mostra importi':'Nascondi importi');renderReminders();
 $('available').textContent=money(d.avail);$('availNote').textContent=d.inc?'Entrate − spese − scadenze pagate − salvadanaio':'Aggiungi la prima entrata per iniziare';
 $('sumIn').textContent=money(d.inc);$('sumOut').textContent=money(d.out);$('sumBills').textContent=money(d.bp);$('sumSave').textContent=money(d.sv);
 $('commit').textContent=d.upcoming.length?`Impegni prossimi da pagare: ${money(d.upSum)} (${d.upcoming.length} scadenze) — non ancora sottratti.`:'Nessuna scadenza da pagare. 🎉';
 $('incomeList').innerHTML=d.incomes.length?d.incomes.map(x=>li(x.label,(x.recurring?'Ricorrente · ':'')+(x.note||''),'+'+money(x.amountCent),'pos',`<button class="iconBtn" data-del="incomes:${x.id}" aria-label="Elimina">🗑</button>`)).join(''):'<li class="empty">Nessuna entrata questo mese.</li>';
 $('expenseList').innerHTML=d.expenses.length?[...d.expenses].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>{const c=catById(x.categoryId);return `<li><div><span class="catChip" style="--cat:${esc(c.color)}">${catIcon(c)}</span><b>${esc(c.name)}</b><small>${esc(x.date+(x.note?' · '+x.note:''))}</small></div><span class="amt neg">−${money(x.amountCent)}</span><button class="iconBtn" data-del="expenses:${x.id}" aria-label="Elimina">🗑</button></li>`}).join(''):'<li class="empty">Nessuna spesa registrata.</li>';
 const cats={};d.expenses.forEach(x=>cats[x.categoryId]=(cats[x.categoryId]||0)+x.amountCent);
 const max=Math.max(1,...Object.values(cats));
 $('catCards').innerHTML=db.categories.map(c=>{const v=cats[c.id]||0,pct=d.out?Math.round(v/d.out*100):0;return `<article class="catCard" data-cat-add="${esc(c.id)}" style="--cat:${esc(c.color)}" title="Tocca per aggiungere una spesa"><span class="catPct">${pct}%</span><div class="catIcon">${catIcon(c)}</div><h3>${esc(c.name)}</h3><div class="catAmt">${money(v)}</div><div class="track"><div class="fill" style="width:${v/max*100}%;background:${esc(c.color)}"></div></div><button class="catEdit" data-cat-edit="${esc(c.id)}" aria-label="Modifica scheda ${esc(c.name)}">✏️</button></article>`}).join('');
 $('catBars').innerHTML=Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([id,v])=>{const c=catById(id);return `<div class="bar"><span><b>${esc(c.icon)} ${esc(c.name)}</b><b>${money(v)}</b></span><div class="track"><div class="fill" style="width:${v/max*100}%;background:${esc(c.color)}"></div></div></div>`}).join('');
 const sc=$('scanCategory');if(sc){const old=sc.value;sc.innerHTML=catOptions(old||'cibo')}
 const bills=[...db.bills].sort((a,b)=>(a.status==='pagata')-(b.status==='pagata')||a.due.localeCompare(b.due));
 $('billList').innerHTML=bills.length?bills.map(x=>{const late=x.status!=='pagata'&&x.due<today();const badge=x.status==='pagata'?'<span class="badge">Pagata</span>':late?'<span class="badge late">Scaduta</span>':'<span class="badge due">Da pagare</span>';
  return li(billTitle(x),billType(x).label+' · Scadenza '+x.due,money(x.amountCent),'',badge+`<button class="iconBtn" data-bill="${x.id}">${x.status==='pagata'?'↩':'✓'}</button><button class="iconBtn" data-del="bills:${x.id}" aria-label="Elimina">🗑</button>`)}).join(''):'<li class="empty">Nessuna scadenza. Aggiungi bolletta, bollo auto, assicurazioni o una voce personalizzata…</li>';
 const totalSaved=db.savings.reduce((s,x)=>s+x.amountCent,0),target=db.goal.targetCent||0,pct=target?Math.min(100,totalSaved/target*100):0;
 $('goalBox').innerHTML=`<p><b>${esc(db.goal.name)}</b>: ${money(totalSaved)}${target?' di '+money(target)+' ('+Math.round(pct)+'%)':''} <button class="iconBtn" id="editGoal">✏️ Obiettivo</button></p>${target?`<div class="progress"><div style="width:${pct}%"></div></div>`:''}`;
 $('editGoal').onclick=()=>openForm('goal');
 $('savingList').innerHTML=d.savings.length?d.savings.map(x=>li('Versamento',x.date+(x.note?' · '+x.note:''),'+'+money(x.amountCent),'gold',`<button class="iconBtn" data-del="savings:${x.id}" aria-label="Elimina">🗑</button>`)).join(''):'<li class="empty">Nessun versamento questo mese.</li>';
 const tips=[];
 if(d.upSum>d.avail&&d.inc)tips.push(`Le scadenze da pagare (${money(d.upSum)}) superano il disponibile stimato: mancano circa ${money(d.upSum-d.avail)}.`);
 if(!d.sv&&d.inc)tips.push('Questo mese non hai ancora messo nulla nel salvadanaio: anche 10 € sono un inizio.');
 const top=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0];
 if(top&&d.out)tips.push(`La categoria più pesante è ${catById(top[0]).name}: ${money(top[1])}, il ${Math.round(top[1]/d.out*100)}% delle spese del mese.`);
 if(d.avail>0&&d.inc)tips.push(`Dopo gli impegni noti ti restano ${money(d.avail)}: valuta tu quanto accantonare.`);
 if(!tips.length)tips.push('Aggiungi entrate e spese: qui vedrai suggerimenti semplici basati solo sui tuoi numeri.');
 $('tips').innerHTML=tips.map(t=>`<li>${esc(t)}</li>`).join('');
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{const[k,id]=b.dataset.del.split(':');if(confirm('Eliminare questa voce?')){db[k]=db[k].filter(x=>x.id!==id);save()}});
 document.querySelectorAll('[data-bill]').forEach(b=>b.onclick=()=>{const x=db.bills.find(y=>y.id===b.dataset.bill);
  if(x.status==='pagata'){x.status='da_pagare';x.paidDate=null}else{if(!confirm(`Segnare pagata ${x.label||billType(x).label} di ${money(x.amountCent)} oggi?`))return;x.status='pagata';x.paidDate=today()}save()});
 document.querySelectorAll('[data-cat-edit]').forEach(b=>b.onclick=e=>{e.stopPropagation();openCategory(b.dataset.catEdit)});
 document.querySelectorAll('[data-cat-add]').forEach(card=>card.onclick=()=>openForm('expense',card.dataset.catAdd));
}
$('prevM').onclick=()=>{cur.setMonth(cur.getMonth()-1);render()};
$('nextM').onclick=()=>{cur.setMonth(cur.getMonth()+1);render()};
let formType='';
const F={
 income:{t:'Nuova entrata',h:`<label>Descrizione<input name="label" required placeholder="Stipendio"></label><label>Importo €<input name="amount" type="number" step="0.01" min="0.01" required inputmode="decimal"></label><label class="check"><input type="checkbox" name="recurring"> Si ripete ogni mese</label><label>Nota<input name="note"></label>`},
 expense:{t:'Nuova spesa',h:''},
 bill:{t:'Nuova scadenza / promemoria',h:`<label>Tipo di promemoria<select name="kind" id="billKind"><option value="bolletta">💡 Bolletta</option><option value="bollo_auto">🚗 Bollo auto</option><option value="assicurazione_auto">🛡️ Assicurazione auto</option><option value="assicurazione_casa">🏠 Assicurazione casa</option><option value="altra_scadenza">📅 Altra scadenza</option><option value="personalizzata">✏️ Voce personalizzata</option></select></label><label id="billLabelWrap">Descrizione / fornitore<input name="label" placeholder="Luce, Enel…"></label><label>Importo €<input name="amount" type="number" step="0.01" min="0.01" required inputmode="decimal"></label><label>Scadenza<input name="due" type="date" value="${today()}" required></label><p class="muted">Con i promemoria attivi riceverai l'avviso prima della scadenza. Per la voce personalizzata scrivi tu il nome, ad esempio “Revisione auto”.</p>`},
 saving:{t:'Versa nel salvadanaio',h:`<label>Importo €<input name="amount" type="number" step="0.01" min="0.01" required inputmode="decimal"></label><label>Data<input name="date" type="date" value="${today()}" required></label><label>Nota<input name="note"></label>`},
 goal:{t:'Obiettivo salvadanaio',h:`<label>Nome<input name="name" value="${esc(db.goal.name)}" required></label><label>Obiettivo €<input name="amount" type="number" step="1" min="0" value="${(db.goal.targetCent||0)/100}"></label>`}};
function openForm(type,catId){formType=type;$('dlgTitle').textContent=F[type].t;
 $('fields').innerHTML=type==='expense'?`<label>Scheda / categoria<select name="categoryId">${catOptions(catId||db.categories[0].id)}</select></label><label>Importo €<input name="amount" type="number" step="0.01" min="0.01" required inputmode="decimal"></label><label>Data<input name="date" type="date" value="${today()}" required></label><label>Nota<input name="note" placeholder="Supermercato"></label>`:F[type].h;
 if(type==='bill'){const k=$('billKind'),inp=document.querySelector('#fields input[name=label]');const upd=()=>{const custom=k.value==='personalizzata'||k.value==='altra_scadenza';inp.required=custom;inp.placeholder={bolletta:'Luce, Enel…',bollo_auto:'Es. Skoda Octavia',assicurazione_auto:'Es. compagnia / targa',assicurazione_casa:'Es. compagnia / polizza',altra_scadenza:'Scrivi la scadenza',personalizzata:'Scrivi il nome del promemoria'}[k.value]};k.onchange=upd;upd()}
 $('dlg').showModal()}
let editingCat=null,catPhotoData=null,catPhotoRemoved=false;
function openCategory(id){editingCat=id||null;catPhotoData=null;catPhotoRemoved=false;formType='category';const c=id?catById(id):{name:'',icon:'🧺',color:'#16a34a'};
 $('dlgTitle').textContent=id?'Modifica scheda':'Nuova scheda';
 $('fields').innerHTML=`<div class="catPreview"><div class="catIcon" id="catPreviewIcon" style="--cat:${esc(c.color)};background:${esc(c.color)}">${catIcon(c)}</div><div><b id="catPreviewName">${esc(c.name||'La tua scheda')}</b><br><small class="muted">Anteprima icona e colore</small></div></div>
 <label>Nome scheda<input name="catName" required maxlength="32" value="${esc(c.name)}" placeholder="Es. Animali, Vacanze, Lavoro"></label>
 <label>Icona predefinita<div class="choiceGrid">${CAT_ICONS.map(i=>`<label><input type="radio" name="catIcon" value="${i}" ${i===c.icon?'checked':''}><span>${i}</span></label>`).join('')}</div></label>
 <label>Oppure scrivi la tua emoji<input name="catIconCustom" maxlength="8" placeholder="Es. 🐴"></label>
 <div style="margin:12px 0"><b style="color:#6b5844">Foto dalla galleria</b> <small>(ritagliata piccola, resta solo sul telefono)</small><br><span class="photoBtn">🖼️ Scegli foto<input type="file" id="catPhoto" accept="image/*" hidden></span> ${c.iconImage?'<button type="button" class="iconBtn" id="catPhotoRemove">Togli foto</button>':''}</div>
 <p id="catPhotoStatus" class="muted"></p>
 <label>Colore scheda<div class="choiceGrid colorGrid">${CAT_COLORS.map(col=>`<label><input type="radio" name="catColor" value="${col}" ${col===c.color?'checked':''}><span style="--sw:${col}"></span></label>`).join('')}</div></label>
 <label>Colore personalizzato<input name="catColorCustom" type="color" value="${esc(c.color)}"></label>
 ${id?'<button type="button" id="catDelete" class="danger" style="min-height:48px;border-radius:14px;width:100%">Elimina scheda</button><p class="muted">Le spese già registrate passeranno alla scheda Altro.</p>':''}`;
 const upd=()=>{const name=document.querySelector('[name=catName]').value||'La tua scheda';const custom=document.querySelector('[name=catIconCustom]').value.trim();const icon=custom||document.querySelector('[name=catIcon]:checked')?.value||'🏷️';const col=document.querySelector('[name=catColorCustom]').value;const pv=$('catPreviewIcon');pv.style.background=col;pv.innerHTML=catPhotoData?`<img src="${catPhotoData}" alt="">`:(!catPhotoRemoved&&c.iconImage?`<img src="${c.iconImage}" alt="">`:esc(icon));$('catPreviewName').textContent=name};
 document.querySelectorAll('#fields input').forEach(x=>x.addEventListener('input',upd));document.querySelectorAll('[name=catColor]').forEach(x=>x.onchange=()=>{document.querySelector('[name=catColorCustom]').value=x.value;upd()});
 $('catPhoto').onchange=async e=>{const file=e.target.files[0];if(!file)return;$('catPhotoStatus').textContent='Ritaglio la foto…';
  try{const bmp=await createImageBitmap(file),side=Math.min(bmp.width,bmp.height),cv=document.createElement('canvas');cv.width=cv.height=144;cv.getContext('2d').drawImage(bmp,(bmp.width-side)/2,(bmp.height-side)/2,side,side,0,0,144,144);catPhotoData=cv.toDataURL('image/jpeg',.82);catPhotoRemoved=false;$('catPhotoStatus').textContent='Foto pronta: verrà salvata solo in questa app, sul telefono.';upd()}catch(_){$('catPhotoStatus').textContent='Foto non leggibile: provane un’altra.'}};
 const rm=$('catPhotoRemove');if(rm)rm.onclick=()=>{catPhotoData=null;catPhotoRemoved=true;$('catPhotoStatus').textContent='Foto rimossa: userò l’icona scelta.';upd()};
 const del=$('catDelete');if(del)del.onclick=()=>{if(db.categories.length<=1){alert('Deve restare almeno una scheda.');return}
  if(!confirm(`Eliminare la scheda “${c.name}”? Le sue spese passeranno ad Altro.`))return;
  let other=db.categories.find(x=>x.name==='Altro'&&x.id!==c.id);if(!other){other={id:'altro'+Date.now().toString(36),name:'Altro',icon:'🏷️',color:'#78716c'};db.categories.push(other)}
  db.expenses.forEach(x=>{if(x.categoryId===c.id){x.categoryId=other.id;x.category=other.name}});
  db.categories=db.categories.filter(x=>x.id!==c.id);$('dlg').close();save();toast('Scheda eliminata')};
 $('dlg').showModal()}
$('addCat').onclick=()=>openCategory(null);
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>openForm(b.dataset.add));
$('form').addEventListener('submit',e=>{if(e.submitter&&e.submitter.value==='cancel')return;e.preventDefault();
 const f=new FormData(e.target),id=Date.now().toString(36)+Math.random().toString(36).slice(2,6),amt=cents(f.get('amount'));
 if(formType==='income')db.incomes.push({id,month:ym(cur),label:f.get('label'),amountCent:amt,recurring:!!f.get('recurring'),note:f.get('note')});
 if(formType==='expense'){const c=catById(f.get('categoryId'));db.expenses.push({id,categoryId:c.id,category:c.name,amountCent:amt,date:f.get('date'),note:f.get('note'),origin:'manuale',confirmed:true})}
 if(formType==='bill'){const kind=f.get('kind')||'bolletta';db.bills.push({id,kind,label:(f.get('label')||'').trim()||BILL_TYPES[kind].label,amountCent:amt,due:f.get('due'),status:'da_pagare',paidDate:null})}
 if(formType==='saving')db.savings.push({id,amountCent:amt,date:f.get('date'),note:f.get('note'),origin:'manuale'});
 if(formType==='goal')db.goal={name:f.get('name'),targetCent:amt};
 if(formType==='category'){const name=String(f.get('catName')||'').trim();if(!name)return;
  const dup=db.categories.find(x=>x.name.toLowerCase()===name.toLowerCase()&&x.id!==editingCat);if(dup){alert('Esiste già una scheda con questo nome.');return}
  const icon=String(f.get('catIconCustom')||'').trim()||f.get('catIcon')||'🏷️',color=f.get('catColorCustom')||'#16a34a';
  if(editingCat){const c=catById(editingCat);c.name=name;c.icon=icon;c.color=color;if(catPhotoData)c.iconImage=catPhotoData;if(catPhotoRemoved)delete c.iconImage;db.expenses.forEach(x=>{if(x.categoryId===c.id)x.category=name})}
  else db.categories.push({id:'cat'+id,name,icon,color,...(catPhotoData?{iconImage:catPhotoData}:{})})}
 $('dlg').close();save();toast('Salvato ✓')});
function download(name,content,type='application/json'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
$('expJson').onclick=()=>download('budget-casa.json',JSON.stringify(db,null,2));
$('expCsv').onclick=()=>{const rows=[['tipo','data_o_mese','descrizione','importo_euro','stato']];
 db.incomes.forEach(x=>rows.push(['entrata',x.month,x.label,x.amountCent/100,x.recurring?'ricorrente':'']));
 db.expenses.forEach(x=>rows.push(['spesa',x.date,x.category+' '+(x.note||''),-x.amountCent/100,'']));
 db.bills.forEach(x=>rows.push([billType(x).label,x.due,x.label||billType(x).label,-x.amountCent/100,x.status]));
 db.savings.forEach(x=>rows.push(['salvadanaio',x.date,x.note||'',-x.amountCent/100,'']));
 download('budget-casa.csv',rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(';')).join('\n'),'text/csv')};
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keyFrom(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
$('expEnc').onclick=async()=>{const pw=prompt('Password per il backup cifrato (non dimenticarla):');if(!pw)return;
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFrom(pw,salt),new TextEncoder().encode(JSON.stringify(db)));
 download('budget-casa-backup-cifrato.json',JSON.stringify({app:'Budget Casa',encrypted:true,salt:b64(salt),iv:b64(iv),data:b64(ct)}));toast('Backup cifrato creato')};
$('impFile').onchange=async e=>{try{let j=JSON.parse(await e.target.files[0].text());
 if(j.encrypted){const pw=prompt('Password del backup:');if(!pw)return;
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},await keyFrom(pw,unb64(j.salt)),unb64(j.data));
  j=JSON.parse(new TextDecoder().decode(pt))}
 if(!j.incomes||!j.expenses)throw new Error('formato');
 if(confirm('Importare? I dati attuali verranno sostituiti.')){db=j;db.settings=db.settings||{hideAmounts:false,reminders:{enabled:false,daysBefore:3}};normalizeDb();save();toast('Importato ✓')}
 }catch(_){alert('File non valido o password errata. Nessun dato modificato.')}e.target.value=''};
$('wipe').onclick=()=>{if(confirm('Cancellare TUTTI i dati di Budget Casa da questo telefono?')&&confirm('Confermi davvero? Non si può annullare.')){const st=db.settings;db={incomes:[],expenses:[],bills:[],goal:{name:'Salvadanaio',targetCent:0},savings:[],categories:structuredClone(DEFAULT_CATS),settings:st};save();toast('Dati cancellati')}};
// --- Privacy occhietto ---
$('eyeBtn').onclick=()=>{db.settings.hideAmounts=!db.settings.hideAmounts;save();toast(db.settings.hideAmounts?'Importi nascosti 🙈':'Importi visibili 👁️')};
// --- Promemoria ---
function dueSoon(){const days=+db.settings.reminders.daysBefore||0;const limit=new Date();limit.setDate(limit.getDate()+days);const lim=limit.toISOString().slice(0,10);
 return db.bills.filter(x=>x.status!=='pagata'&&x.due<=lim).sort((a,b)=>a.due.localeCompare(b.due))}
function renderReminders(){const r=db.settings.reminders;$('remEnabled').checked=!!r.enabled;$('remDays').value=String(r.daysBefore??3);
 const perm=('Notification' in window)?Notification.permission:'non supportate';
 $('remStatus').textContent='Notifiche browser: '+perm+(perm==='denied'?' (bloccate nelle impostazioni del telefono/browser: resta l’avviso in app)':'');
 const soon=r.enabled?dueSoon():[];
 $('remBanner').innerHTML=soon.length?soon.map(x=>{const late=x.due<today();return `<p class="remItem ${late?'late':''}">${late?'⚠️ Scaduta':'🔔 In scadenza'}: <b>${esc(billTitle(x))}</b> · ${money(x.amountCent)} · ${x.due}</p>`}).join(''):(r.enabled?'<p class="muted">Nessuna scadenza in arrivo nel periodo scelto.</p>':'');
 if(r.enabled)notifyDue(soon)}
async function notifyDue(soon){if(!('Notification' in window)||Notification.permission!=='granted'||!soon.length)return;
 const seen=JSON.parse(localStorage.getItem(KEY+'.notified')||'[]');let changed=false;
 for(const x of soon){const k=x.id+':'+x.due+':'+db.settings.reminders.daysBefore;if(seen.includes(k))continue;seen.push(k);changed=true;
  const title='Budget Casa: scadenza in arrivo',body=`${billTitle(x)} · ${db.settings.hideAmounts?'importo nascosto':fmt(x.amountCent)} · scadenza ${x.due}`;
  try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)await reg.showNotification(title,{body,icon:'icons/icon.svg',tag:k});else new Notification(title,{body})}catch(_){}}
 if(changed)localStorage.setItem(KEY+'.notified',JSON.stringify(seen.slice(-100)))}
$('remEnabled').onchange=e=>{db.settings.reminders.enabled=e.target.checked;save();if(e.target.checked)toast('Promemoria attivi 🔔')};
$('remDays').onchange=e=>{db.settings.reminders.daysBefore=+e.target.value;save()};
$('remNotify').onclick=async()=>{if(!('Notification' in window)){alert('Questo browser non supporta le notifiche: userò l’avviso dentro l’app.');return}
 const perm=await Notification.requestPermission();db.settings.reminders.enabled=true;save();
 toast(perm==='granted'?'Notifiche attivate 🔔':'Notifiche non permesse: avviso in app attivo')};
setInterval(()=>{if(db.settings.reminders.enabled)renderReminders()},3600000);
// --- Scansione OCR / PDF locale ---
const loadScript=src=>new Promise((res,rej)=>{const sc=document.createElement('script');sc.src=src;sc.onload=res;sc.onerror=rej;document.head.appendChild(sc)});
const scanStatus=t=>{$('scanStatus').textContent=t};
async function ocrImage(blob){scanStatus('Leggo la foto sul telefono… può richiedere qualche secondo.');
 if('TextDetector' in window){try{const bmp=await createImageBitmap(blob);const blocks=await new TextDetector().detect(bmp);const txt=blocks.map(b=>b.rawValue).join('\n');if(txt.trim().length>20)return txt}catch(_){}}
 if(!window.Tesseract)await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
 const {data}=await Tesseract.recognize(blob,'ita+eng',{logger:m=>{if(m.status==='recognizing text')scanStatus('Lettura OCR in corso: '+Math.round(m.progress*100)+'%')}});
 return data.text||''}
async function pdfText(file){scanStatus('Leggo il PDF sul telefono…');
 if(!window.pdfjsLib){await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'}
 const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;let txt='';
 for(let i=1;i<=Math.min(pdf.numPages,6);i++){const page=await pdf.getPage(i);const tc=await page.getTextContent();txt+=tc.items.map(x=>x.str).join(' ')+'\n'}
 if(txt.replace(/\s/g,'').length>40)return txt;
 scanStatus('PDF senza testo (scansione): leggo la prima pagina come immagine…');
 const page=await pdf.getPage(1),vp=page.getViewport({scale:2}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;
 await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
 return ocrImage(await new Promise(r=>cv.toBlob(r,'image/png')))}
const SUPPLIERS=['Enel Energia','Enel','Plenitude','Eni','Hera','Iren','A2A','Edison','Acea','Acquedotto','TIM','Vodafone','WindTre','Fastweb','Iliad','Sky','Netflix','Amazon','Coop','Conad','Esselunga','Lidl','Eurospin','Carrefour','Pam','Despar'];
function parseDoc(text,kind){const t=text.replace(/\u00a0/g,' ');
 const supplier=SUPPLIERS.find(x=>new RegExp(x.replace(/ /g,'\\s+'),'i').test(t))||(t.split('\n').map(x=>x.trim()).find(x=>x.length>2&&x.length<40)||'');
 const amounts=[...t.matchAll(/(?:€|EUR)?\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})\s*(?:€|EUR)?/g)].map(m=>({v:parseFloat(m[1].replace(/\./g,'').replace(',','.')),i:m.index})).filter(x=>x.v>0&&x.v<100000);
 let amount=null;const keyRe=/(totale(?:\s+da\s+pagare|\s+complessivo|\s+documento)?|importo(?:\s+da\s+pagare)?|da\s+pagare|saldo)/gi;let km;
 while((km=keyRe.exec(t))){const near=amounts.filter(a=>a.i>=km.index&&a.i<km.index+90).sort((a,b)=>a.i-b.i)[0];if(near)amount=near.v}
 if(amount==null&&amounts.length)amount=Math.max(...amounts.map(a=>a.v));
 const dates=[...t.matchAll(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/g)].map(m=>({iso:`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`,i:m.index}));
 let date='';const dueRe=/(scadenza|entro\s+il|da\s+pagare\s+entro)/gi;let dm;
 while((dm=dueRe.exec(t))){const near=dates.filter(d=>d.i>=dm.index&&d.i<dm.index+80).sort((a,b)=>a.i-b.i)[0];if(near)date=near.iso}
 if(!date)date=kind==='bill'?(dates.sort((a,b)=>b.iso.localeCompare(a.iso))[0]?.iso||today()):(dates[0]?.iso||today());
 return{label:supplier,amount,date}}
let scanKind='expense';
async function handleScan(file,kind){if(!file)return;scanKind=kind;
 try{const text=file.type==='application/pdf'||/\.pdf$/i.test(file.name)?await pdfText(file):await ocrImage(file);
  if(!text.trim())throw new Error('vuoto');
  const p=parseDoc(text,kind),f=$('scanForm');f.kind.value=kind;f.label.value=p.label;f.amount.value=p.amount??'';f.date.value=p.date;
  f.category.value=kind==='bill'?'casa':'cibo';$('scanRaw').textContent=text.slice(0,4000);
  scanStatus('Lettura finita: controlla i dati e conferma.');$('scanDlg').showModal();
 }catch(e){scanStatus('Non sono riuscito a leggere il documento. Riprova con foto più nitida e dritta, oppure inserisci a mano.');console.warn(e)}}
$('scanReceipt').onchange=e=>{handleScan(e.target.files[0],'expense');e.target.value=''};
$('scanBillImg').onchange=e=>{handleScan(e.target.files[0],'bill');e.target.value=''};
$('scanBillPdf').onchange=e=>{handleScan(e.target.files[0],'bill');e.target.value=''};
$('scanForm').addEventListener('submit',e=>{if(e.submitter&&e.submitter.value==='cancel')return;e.preventDefault();
 const f=new FormData(e.target),id=Date.now().toString(36)+Math.random().toString(36).slice(2,6),amt=cents(f.get('amount'));
 if(f.get('kind')==='bill')db.bills.push({id,kind:'bolletta',label:f.get('label'),amountCent:amt,due:f.get('date'),status:'da_pagare',paidDate:null,origin:'scansione'});
 else{const c=catById(f.get('category'));db.expenses.push({id,categoryId:c.id,category:c.name,amountCent:amt,date:f.get('date'),note:f.get('label'),origin:'scansione',confirmed:true})}
 $('scanDlg').close();save();toast('Salvato dalla scansione ✓')});

render();
if('serviceWorker' in navigator){let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloaded)return;reloaded=true;location.reload()});navigator.serviceWorker.register('service-worker.js?v=5',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{})}
