'use strict';

const DB_NAME = 'foglio-pronto';
const DB_VERSION = 1;
const STORE = 'documents';
let pages = [];
let currentId = null;
let installPrompt = null;

const $ = (selector) => document.querySelector(selector);
const titleInput = $('#title');
const pagesEl = $('#pages');
const statusEl = $('#status');
const archiveEl = $('#archive');
const archiveEmptyEl = $('#archive-empty');

function setStatus(message) { statusEl.textContent = message; }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function safeName(value) { return (value || 'Documento').trim().replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'Documento'; }

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbAction(mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

function updateButtons() {
  const enabled = pages.length > 0;
  $('#save').disabled = !enabled;
  $('#pdf').disabled = !enabled;
  $('#share').disabled = !enabled;
  setStatus(enabled ? `${pages.length} ${pages.length === 1 ? 'pagina pronta' : 'pagine pronte'}.` : 'Aggiungi almeno una pagina.');
}

function renderPages() {
  pagesEl.replaceChildren(...pages.map((page, index) => {
    const item = document.createElement('li');
    item.className = 'page';
    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    const image = document.createElement('img');
    image.src = page.editedUrl || page.croppedUrl || page.url;
    image.alt = `Pagina ${index + 1}`;
    image.style.transform = `rotate(${page.rotation}deg)`;
    thumb.append(image);
    const body = document.createElement('div');
    body.className = 'page-body';
    const name = document.createElement('div');
    name.className = 'page-name';
    name.textContent = `${index + 1}. ${page.name}`;
    const actions = document.createElement('div');
    actions.className = 'page-actions';
    const controls = [
      ['↑', 'Sposta su', () => movePage(index, -1), index === 0],
      ['↓', 'Sposta giù', () => movePage(index, 1), index === pages.length - 1],
      ['↻', 'Ruota', () => { page.rotation = (page.rotation + 90) % 360; renderPages(); }, false],
      ['Bordi', 'Regola bordi', () => editCrop(page), false],
      ['Angoli', 'Raddrizza prospettiva', () => editPerspective(page), false],
      ['Modifica', 'Pulizia annotazioni firma', () => editPage(page), false],
      ['✕', 'Elimina', () => removePage(index), false],
    ];
    controls.forEach(([label, aria, handler, disabled]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', `${aria} pagina ${index + 1}`);
      button.disabled = disabled;
      if (label === '✕') button.className = 'delete';
      button.addEventListener('click', handler);
      actions.append(button);
    });
    body.append(name, actions);
    item.append(thumb, body);
    return item;
  }));
  updateButtons();
}

function movePage(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= pages.length) return;
  [pages[index], pages[target]] = [pages[target], pages[index]];
  renderPages();
}

function removePage(index) {
  URL.revokeObjectURL(pages[index].url);
  pages.splice(index, 1);
  renderPages();
}

function addFiles(fileList) {
  const images = [...fileList].filter((file) => file.type.startsWith('image/'));
  if (!images.length) { setStatus('Seleziona immagini valide.'); return; }
  images.forEach((file) => pages.push({
    id: uid(), name: file.name || 'Foto', blob: file, rotation: 0, crop:{l:0,r:0,t:0,b:0}, url: URL.createObjectURL(file),
  }));
  renderPages();
}

async function saveDocument() {
  const now = new Date().toISOString();
  const documentRecord = {
    id: currentId || uid(),
    title: safeName(titleInput.value),
    createdAt: now,
    updatedAt: now,
    pages: pages.map(({ id, name, blob, rotation, crop, croppedBlob, cropQuad, editedBlob }) => ({ id, name, blob, rotation, crop, croppedBlob, cropQuad, editedBlob })),
  };
  await dbAction('readwrite', (store) => store.put(documentRecord));
  currentId = documentRecord.id;
  setStatus('Documento salvato in archivio.');
  await renderArchive();
}

async function renderArchive() {
  const documents = (await dbAction('readonly', (store) => store.getAll()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  archiveEmptyEl.hidden = documents.length > 0;
  archiveEl.replaceChildren(...documents.map((doc) => {
    const row = document.createElement('article');
    row.className = 'doc';
    const info = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = doc.title;
    const detail = document.createElement('p');
    detail.textContent = `${doc.pages.length} pagine · ${new Date(doc.updatedAt).toLocaleString('it-IT')}`;
    info.append(heading, detail);
    const actions = document.createElement('div');
    actions.className = 'doc-actions';
    const open = document.createElement('button');
    open.textContent = 'Apri';
    open.addEventListener('click', () => loadDocument(doc));
    const remove = document.createElement('button');
    remove.className = 'secondary';
    remove.textContent = 'Elimina';
    remove.addEventListener('click', async () => {
      if (!confirm(`Eliminare “${doc.title}” dall’archivio?`)) return;
      await dbAction('readwrite', (store) => store.delete(doc.id));
      if (currentId === doc.id) currentId = null;
      await renderArchive();
    });
    actions.append(open, remove);
    row.append(info, actions);
    return row;
  }));
}

function loadDocument(doc) {
  pages.forEach((page) => URL.revokeObjectURL(page.url));
  currentId = doc.id;
  titleInput.value = doc.title;
  pages = doc.pages.map((page) => ({ crop:{l:0,r:0,t:0,b:0}, ...page, url: URL.createObjectURL(page.blob) }));
  renderPages();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function pageToJpeg(page) {
  const bitmap = await createImageBitmap(page.editedBlob || page.croppedBlob || page.blob);
  const rotated = page.rotation % 180 !== 0;
  const crop = page.crop || {l:0,r:0,t:0,b:0};
  const sx = bitmap.width*crop.l/100, sy = bitmap.height*crop.t/100;
  const sw = bitmap.width*(100-crop.l-crop.r)/100, sh = bitmap.height*(100-crop.t-crop.b)/100;
  const q=document.getElementById('quality')?.value||'balanced'; const maxDim=q==='light'?1100:q==='high'?2400:1800; const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);
  const canvas = document.createElement('canvas');
  canvas.width = rotated ? height : width;
  canvas.height = rotated ? width : height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(page.rotation * Math.PI / 180);
  ctx.drawImage(bitmap, sx, sy, sw, sh, -width / 2, -height / 2, width, height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q==='light'?0.62:q==='high'?0.94:0.82));
  if (!blob) throw new Error('Impossibile preparare una pagina.');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

function buildPdf(images) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const push = (chunk) => { chunks.push(chunk); length += chunk.length; };
  const text = (value) => push(encoder.encode(value));
  const object = (id, body) => {
    offsets[id] = length;
    text(`${id} 0 obj\n`);
    if (typeof body === 'string') text(body); else body();
    text('\nendobj\n');
  };

  text('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const pageIds = images.map((_, index) => 3 + index * 3);
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${images.length} >>`);

  images.forEach((image, index) => {
    const pageId = pageIds[index];
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 24;
    const scale = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    const x = (pageWidth - width) / 2;
    const y = (pageHeight - height) / 2;
    const content = `q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im${index} Do Q`;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    object(contentId, () => {
      text(`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`);
    });
    object(imageId, () => {
      text(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`);
      push(image.bytes);
      text('\nendstream');
    });
  });

  const xref = length;
  const count = 3 + images.length * 3;
  text(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id += 1) text(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  text(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

async function createPdf() {
  if (!pages.length) throw new Error('Aggiungi almeno una pagina.');
  setStatus('Creazione PDF sul dispositivo…');
  const images = [];
  for (const page of pages) images.push(await pageToJpeg(page));
  const blob = buildPdf(images);
  setStatus(`PDF pronto: ${(blob.size / 1024).toFixed(0)} KB.`);
  return blob;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('#import').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
$('#camera').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
$('#save').addEventListener('click', () => saveDocument().catch((error) => setStatus(error.message)));
$('#refresh').addEventListener('click', () => renderArchive().catch((error) => setStatus(error.message)));
$('#pdf').addEventListener('click', async () => {
  try { download(await createPdf(), `${safeName(titleInput.value)}.pdf`); }
  catch (error) { setStatus(error.message); }
});
$('#share').addEventListener('click', async () => {
  try {
    const blob = await createPdf();
    const file = new File([blob], `${safeName(titleInput.value)}.pdf`, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: safeName(titleInput.value), files: [file] });
    } else {
      download(blob, file.name);
      setStatus('Condivisione file non supportata: PDF scaricato.');
    }
  } catch (error) {
    if (error.name !== 'AbortError') setStatus(error.message);
  }
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  $('#install').hidden = true;
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./service-worker.js');
renderPages();
renderArchive().catch((error) => setStatus(error.message));

function editCrop(page){
  page.crop ||= {l:0,r:0,t:0,b:0};
  const dlg=document.getElementById('cropDialog'), img=document.getElementById('cropImg'), frame=document.getElementById('cropFrame');
  img.src=page.url;
  const fields={l:document.getElementById('cropL'),r:document.getElementById('cropR'),t:document.getElementById('cropT'),b:document.getElementById('cropB')};
  Object.entries(fields).forEach(([k,input])=>{input.value=page.crop[k];input.oninput=()=>{page.crop[k]=+input.value;frame.style.inset=`${page.crop.t}% ${page.crop.r}% ${page.crop.b}% ${page.crop.l}%`}});
  frame.style.inset=`${page.crop.t}% ${page.crop.r}% ${page.crop.b}% ${page.crop.l}%`;
  document.getElementById('cropReset').onclick=()=>{page.crop={l:0,r:0,t:0,b:0};Object.values(fields).forEach(i=>i.value=0);frame.style.inset='0'};
  dlg.onclose=()=>renderPages();
  dlg.showModal();
}


async function detectQuad(blob){
 try{
  const bmp=await createImageBitmap(blob); const w=320,h=Math.max(1,Math.round(320*bmp.height/bmp.width));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,w,h);bmp.close();
  const d=x.getImageData(0,0,w,h).data, gray=new Float32Array(w*h); let sum=0;
  for(let i=0;i<w*h;i++){gray[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];sum+=gray[i];}
  const mean=sum/(w*h); let pts=[];
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(gray[yy*w+xx]>mean+18)pts.push([xx,yy]);
  if(pts.length<w*h*.08||pts.length>w*h*.92)return null;
  const pick=fn=>pts.reduce((a,p)=>fn(p)<fn(a)?p:a,pts[0]);
  const tl=pick(p=>p[0]+p[1]),tr=pick(p=>p[1]-p[0]),br=pick(p=>-(p[0]+p[1])),bl=pick(p=>p[0]-p[1]);
  return [tl,tr,br,bl].map(p=>({x:p[0]/w,y:p[1]/h}));
 }catch{return null;}
}
async function editPerspective(page){
 if(!page.cropQuad){const q=await detectQuad(page.blob); if(q){page.cropQuad=q; setStatus('Angoli rilevati in automatico: correggili se serve.');}}

 const dlg=document.getElementById('perspDialog'), box=document.getElementById('perspBox');
 FoglioProntoPerspectiveCrop.createPerspectiveCrop({container:box,imageUrl:page.url,initialQuad:page.cropQuad,
  onCancel:()=>dlg.close(),
  onApply:async(quad,onProgress)=>{
    page.croppedBlob=await FoglioProntoPerspectiveCrop.warpBlobToJpeg(page.blob,quad,{onProgress,maxDimension:1800,quality:.9});
    page.cropQuad=quad;
    if(page.croppedUrl)URL.revokeObjectURL(page.croppedUrl);
    page.croppedUrl=URL.createObjectURL(page.croppedBlob);
    renderPages(); setTimeout(()=>dlg.close(),500);
  }});
 dlg.showModal();
}

let editTarget=null;
function editPage(page){
 editTarget=page;
 const dlg=document.getElementById('editDialog'), img=document.getElementById('editImg'), cv=document.getElementById('drawCanvas');
 img.src=page.croppedUrl||page.url; img.style.filter='';
 img.onload=()=>{cv.width=img.clientWidth;cv.height=img.clientHeight;cv.getContext('2d').clearRect(0,0,cv.width,cv.height);};
 const mode=document.getElementById('editMode'), range=document.getElementById('contrastRange');
 const upd=()=>{const c=range.value; img.style.filter=mode.value==='gray'?'grayscale(1) contrast(1.15)':mode.value==='bw'?'grayscale(1) contrast(2.2) brightness(1.08)':mode.value==='contrast'?`contrast(${c}%) saturate(.75)`:`contrast(${c}%)`;};
 mode.onchange=upd; range.oninput=upd; upd();
 let drawing=false,last=null;
 cv.onpointerdown=e=>{drawing=true;last=[e.offsetX,e.offsetY];cv.setPointerCapture(e.pointerId);};
 cv.onpointermove=e=>{if(!drawing)return;const x=cv.getContext('2d');x.strokeStyle='#dc2626';x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(last[0],last[1]);x.lineTo(e.offsetX,e.offsetY);x.stroke();last=[e.offsetX,e.offsetY];};
 cv.onpointerup=cv.onpointercancel=()=>drawing=false;
 document.getElementById('clearDraw').onclick=()=>cv.getContext('2d').clearRect(0,0,cv.width,cv.height);
 document.getElementById('cancelEdit').onclick=()=>dlg.close();
 document.getElementById('applyEdit').onclick=async()=>{
   const bmp=await createImageBitmap(page.croppedBlob||page.blob);
   const out=document.createElement('canvas');out.width=bmp.width;out.height=bmp.height;
   const x=out.getContext('2d');x.filter=img.style.filter;x.drawImage(bmp,0,0);x.filter='none';
   x.drawImage(cv,0,0,out.width,out.height);
   page.editedBlob=await new Promise(r=>out.toBlob(r,'image/jpeg',.92));
   if(page.editedUrl)URL.revokeObjectURL(page.editedUrl);
   page.editedUrl=URL.createObjectURL(page.editedBlob);
   renderPages();dlg.close();setStatus('Pulizia/annotazioni applicate.');
 };
 dlg.showModal();
}
