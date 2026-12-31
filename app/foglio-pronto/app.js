'use strict';

const DB_NAME = 'foglio-pronto';
const DB_VERSION = 1;
const STORE = 'documents';

let pages = [];
let currentId = null;
let currentCreatedAt = null;
let isDirty = false;
let isBusy = false;
let cachedPdf = null;
let installPrompt = null;

const $ = (selector) => document.querySelector(selector);
const titleInput = $('#title');
const newTitleEl = $('#new-title');
const newDocBtn = $('#new-doc');
const importBtn = $('#import-btn');
const cameraBtn = $('#camera-btn');
const qualitySelect = $('#quality');
const pagesEl = $('#pages');
const statusEl = $('#status');
const archiveEl = $('#archive');
const archiveEmptyEl = $('#archive-empty');
const confirmDialog = $('#confirmDialog');
const confirmTitleEl = $('#confirmTitle');
const confirmMsgEl = $('#confirmMsg');
const confirmAcceptEl = $('#confirmAccept');

function setStatus(message) { statusEl.textContent = message; }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function safeName(value) { return (value || 'Documento').trim().replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'Documento'; }
function invalidatePdfCache() { cachedPdf = null; }
function revokePageUrls(page) {
  if (!page) return;
  if (page.url) { URL.revokeObjectURL(page.url); page.url = null; }
  if (page.croppedUrl) { URL.revokeObjectURL(page.croppedUrl); page.croppedUrl = null; }
  if (page.editedUrl) { URL.revokeObjectURL(page.editedUrl); page.editedUrl = null; }
}

if (confirmDialog && !('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, d) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  confirmDialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, confirmDialog); });
  confirmDialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, confirmDialog)) confirmDialog.close(); });
}

function confirmModal({ title, message, confirmLabel = 'Conferma' }) {
  confirmTitleEl.textContent = title;
  confirmMsgEl.textContent = message;
  confirmAcceptEl.textContent = confirmLabel;
  confirmDialog.returnValue = '';
  return new Promise((resolve) => {
    confirmDialog.addEventListener('close', () => {
      const ok = confirmDialog.returnValue === 'confirm';
      confirmDialog.returnValue = '';
      resolve(ok);
    }, { once: true });
    confirmDialog.showModal();
  });
}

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

function updateButtons(keepStatus = false) {
  const enabled = pages.length > 0;
  $('#save').disabled = !enabled || isBusy;
  $('#pdf').disabled = !enabled || isBusy;
  $('#share').disabled = !enabled || isBusy;
  importBtn.disabled = isBusy;
  cameraBtn.disabled = isBusy;
  newDocBtn.disabled = isBusy;
  newDocBtn.hidden = !(currentId !== null || enabled);
  newTitleEl.textContent = currentId ? 'Modifica documento' : 'Nuovo documento';
  if (!keepStatus && !isBusy) {
    setStatus(enabled ? `${pages.length} ${pages.length === 1 ? 'pagina pronta' : 'pagine pronte'}.` : 'Aggiungi almeno una pagina.');
  }
}

function renderPages(keepStatus = false) {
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
      ['↑', 'Sposta su', () => movePage(index, -1), index === 0 || isBusy],
      ['↓', 'Sposta giù', () => movePage(index, 1), index === pages.length - 1 || isBusy],
      ['↻', 'Ruota', () => { page.rotation = (page.rotation + 90) % 360; isDirty = true; invalidatePdfCache(); renderPages(); }, isBusy],
      ['Bordi', 'Regola bordi', () => editCrop(page), isBusy],
      ['Angoli', 'Raddrizza prospettiva', () => editPerspective(page), isBusy],
      ['Modifica', 'Pulizia annotazioni firma', () => editPage(page), isBusy],
      ['✕', 'Elimina', () => removePage(index), isBusy],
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
  updateButtons(keepStatus);
}

function movePage(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= pages.length) return;
  [pages[index], pages[target]] = [pages[target], pages[index]];
  isDirty = true;
  invalidatePdfCache();
  renderPages();
}

function removePage(index) {
  revokePageUrls(pages[index]);
  pages.splice(index, 1);
  isDirty = pages.length > 0 || currentId !== null;
  invalidatePdfCache();
  renderPages();
}

function addFiles(fileList) {
  const images = [...fileList].filter((file) => file.type.startsWith('image/'));
  if (!images.length) { setStatus('Seleziona immagini valide.'); return; }
  images.forEach((file) => pages.push({
    id: uid(),
    name: file.name || 'Foto',
    blob: file,
    rotation: 0,
    crop: { l: 0, r: 0, t: 0, b: 0 },
    url: URL.createObjectURL(file),
    croppedBlob: null,
    croppedUrl: null,
    cropQuad: null,
    editedBlob: null,
    editedUrl: null,
  }));
  isDirty = true;
  invalidatePdfCache();
  renderPages();
}

async function resetEditor() {
  pages.forEach(revokePageUrls);
  pages = [];
  currentId = null;
  currentCreatedAt = null;
  isDirty = false;
  invalidatePdfCache();
  titleInput.value = 'Documento';
  renderPages(true);
  setStatus('Nuovo documento pronto. Aggiungi almeno una pagina.');
  await renderArchive();
}

async function saveDocument() {
  if (!pages.length || isBusy) return;
  isBusy = true;
  updateButtons(true);
  try {
    const now = new Date().toISOString();
    const documentRecord = {
      id: currentId || uid(),
      title: safeName(titleInput.value),
      createdAt: currentCreatedAt || now,
      updatedAt: now,
      pages: pages.map(({ id, name, blob, rotation, crop, croppedBlob, cropQuad, editedBlob }) => ({
        id,
        name,
        blob,
        rotation,
        crop,
        croppedBlob: croppedBlob || null,
        cropQuad: cropQuad || null,
        editedBlob: editedBlob || null,
      })),
    };
    await dbAction('readwrite', (store) => store.put(documentRecord));
    currentId = documentRecord.id;
    currentCreatedAt = documentRecord.createdAt;
    isDirty = false;
    setStatus('Documento salvato in archivio.');
    await renderArchive();
  } finally {
    isBusy = false;
    updateButtons(true);
  }
}

async function renderArchive() {
  const documents = (await dbAction('readonly', (store) => store.getAll()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  archiveEmptyEl.hidden = documents.length > 0;
  archiveEl.replaceChildren(...documents.map((doc) => {
    const isActive = doc.id === currentId;
    const row = document.createElement('article');
    row.className = isActive ? 'doc is-active' : 'doc';
    const info = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'doc-head';
    const heading = document.createElement('strong');
    heading.textContent = doc.title;
    head.append(heading);
    if (isActive) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'In modifica';
      head.append(badge);
    }
    const detail = document.createElement('p');
    const count = doc.pages.length;
    detail.textContent = `${count} ${count === 1 ? 'pagina' : 'pagine'} · ${new Date(doc.updatedAt).toLocaleString('it-IT')}`;
    info.append(head, detail);
    const actions = document.createElement('div');
    actions.className = 'doc-actions';
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = 'Apri';
    open.setAttribute('aria-label', `Apri ${doc.title}`);
    open.addEventListener('click', async () => {
      if (isBusy) return;
      if (isDirty && pages.length > 0 && doc.id !== currentId) {
        const ok = await confirmModal({
          title: 'Aprire un altro documento?',
          message: 'Le modifiche non salvate al documento aperto andranno perse.',
          confirmLabel: 'Apri comunque',
        });
        if (!ok) return;
      }
      loadDocument(doc);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Elimina';
    remove.setAttribute('aria-label', `Elimina ${doc.title}`);
    remove.addEventListener('click', async () => {
      if (isBusy) return;
      const ok = await confirmModal({
        title: 'Eliminare documento?',
        message: `“${doc.title}” verrà rimosso dall’archivio su questo dispositivo.`,
        confirmLabel: 'Elimina',
      });
      if (!ok) return;
      await dbAction('readwrite', (store) => store.delete(doc.id));
      if (currentId === doc.id) {
        currentId = null;
        currentCreatedAt = null;
        isDirty = pages.length > 0;
        updateButtons(true);
      }
      setStatus('Documento eliminato dall’archivio.');
      await renderArchive();
    });
    actions.append(open, remove);
    row.append(info, actions);
    return row;
  }));
}

function loadDocument(doc) {
  pages.forEach(revokePageUrls);
  currentId = doc.id;
  currentCreatedAt = doc.createdAt || doc.updatedAt;
  isDirty = false;
  invalidatePdfCache();
  titleInput.value = doc.title;
  pages = doc.pages.map((page) => ({
    crop: { l: 0, r: 0, t: 0, b: 0 },
    ...page,
    url: URL.createObjectURL(page.blob),
    croppedUrl: page.croppedBlob ? URL.createObjectURL(page.croppedBlob) : null,
    editedUrl: page.editedBlob ? URL.createObjectURL(page.editedBlob) : null,
  }));
  renderPages();
  renderArchive().catch((error) => setStatus(error.message));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function pageToJpeg(page) {
  const bitmap = await createImageBitmap(page.editedBlob || page.croppedBlob || page.blob);
  const rotated = page.rotation % 180 !== 0;
  const crop = page.crop || { l: 0, r: 0, t: 0, b: 0 };
  const sx = (bitmap.width * crop.l) / 100;
  const sy = (bitmap.height * crop.t) / 100;
  const sw = Math.max(1, (bitmap.width * (100 - crop.l - crop.r)) / 100);
  const sh = Math.max(1, (bitmap.height * (100 - crop.t - crop.b)) / 100);
  const q = qualitySelect ? qualitySelect.value : 'balanced';
  const maxDim = q === 'light' ? 1100 : q === 'high' ? 2400 : 1800;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = rotated ? height : width;
  canvas.height = rotated ? width : height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((page.rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, sx, sy, sw, sh, -width / 2, -height / 2, width, height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q === 'light' ? 0.62 : q === 'high' ? 0.94 : 0.82));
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
    const landscape = image.width > image.height;
    const pageWidth = landscape ? 841.89 : 595.28;
    const pageHeight = landscape ? 595.28 : 841.89;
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
  if (cachedPdf) {
    setStatus(`PDF pronto: ${(cachedPdf.size / 1024).toFixed(0)} KB.`);
    return cachedPdf;
  }
  setStatus('Creazione PDF sul dispositivo…');
  const images = [];
  for (const page of pages) images.push(await pageToJpeg(page));
  const blob = buildPdf(images);
  cachedPdf = blob;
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

titleInput.addEventListener('input', () => {
  if (pages.length > 0 || currentId) isDirty = true;
});
if (qualitySelect) qualitySelect.addEventListener('change', invalidatePdfCache);
importBtn.addEventListener('click', () => { if (!isBusy) $('#import').click(); });
cameraBtn.addEventListener('click', () => { if (!isBusy) $('#camera').click(); });
$('#import').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
$('#camera').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
newDocBtn.addEventListener('click', async () => {
  if (isBusy) return;
  if (isDirty && pages.length > 0) {
    const ok = await confirmModal({
      title: 'Nuovo documento?',
      message: 'Le modifiche non salvate al documento aperto andranno perse.',
      confirmLabel: 'Crea nuovo',
    });
    if (!ok) return;
  }
  resetEditor().catch((error) => setStatus(error.message));
});
$('#save').addEventListener('click', () => saveDocument().catch((error) => setStatus(error.message)));
$('#refresh').addEventListener('click', () => renderArchive().catch((error) => setStatus(error.message)));
$('#pdf').addEventListener('click', async () => {
  if (isBusy || !pages.length) return;
  isBusy = true;
  updateButtons(true);
  try {
    download(await createPdf(), `${safeName(titleInput.value)}.pdf`);
  } catch (error) {
    setStatus(error.message);
  } finally {
    isBusy = false;
    updateButtons(true);
  }
});
$('#share').addEventListener('click', async () => {
  if (isBusy || !pages.length) return;
  isBusy = true;
  updateButtons(true);
  try {
    const blob = await createPdf();
    const filename = `${safeName(titleInput.value)}.pdf`;
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: safeName(titleInput.value), files: [file] });
    } else {
      download(blob, filename);
      setStatus('Condivisione file non supportata: PDF scaricato.');
    }
  } catch (error) {
    if (error.name === 'NotAllowedError') {
      setStatus('PDF pronto: tocca di nuovo “Condividi PDF” per inviarlo.');
    } else if (error.name !== 'AbortError') {
      setStatus(error.message);
    }
  } finally {
    isBusy = false;
    updateButtons(true);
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

function editCrop(page) {
  page.crop ||= { l: 0, r: 0, t: 0, b: 0 };
  const dlg = document.getElementById('cropDialog');
  const img = document.getElementById('cropImg');
  const frame = document.getElementById('cropFrame');
  img.src = page.editedUrl || page.croppedUrl || page.url;
  const fields = {
    l: document.getElementById('cropL'),
    r: document.getElementById('cropR'),
    t: document.getElementById('cropT'),
    b: document.getElementById('cropB'),
  };
  const applyFrame = () => {
    frame.style.inset = `${page.crop.t}% ${page.crop.r}% ${page.crop.b}% ${page.crop.l}%`;
  };
  Object.entries(fields).forEach(([k, input]) => {
    input.value = page.crop[k];
    input.oninput = () => {
      page.crop[k] = +input.value;
      isDirty = true;
      invalidatePdfCache();
      applyFrame();
    };
  });
  applyFrame();
  document.getElementById('cropReset').onclick = () => {
    page.crop = { l: 0, r: 0, t: 0, b: 0 };
    Object.values(fields).forEach((i) => { i.value = 0; });
    isDirty = true;
    invalidatePdfCache();
    frame.style.inset = '0';
  };
  dlg.onclose = () => renderPages();
  dlg.showModal();
}

async function detectQuad(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    const w = 320;
    const h = Math.max(1, Math.round((320 * bmp.height) / bmp.width));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const d = x.getImageData(0, 0, w, h).data;
    const gray = new Float32Array(w * h);
    let sum = 0;
    for (let i = 0; i < w * h; i += 1) {
      gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      sum += gray[i];
    }
    const mean = sum / (w * h);
    const pts = [];
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        if (gray[yy * w + xx] > mean + 18) pts.push([xx, yy]);
      }
    }
    if (pts.length < w * h * 0.08 || pts.length > w * h * 0.92) return null;
    const pick = (fn) => pts.reduce((a, p) => (fn(p) < fn(a) ? p : a), pts[0]);
    const tl = pick((p) => p[0] + p[1]);
    const tr = pick((p) => p[1] - p[0]);
    const br = pick((p) => -(p[0] + p[1]));
    const bl = pick((p) => p[0] - p[1]);
    return [tl, tr, br, bl].map((p) => ({ x: p[0] / w, y: p[1] / h }));
  } catch {
    return null;
  }
}

async function editPerspective(page) {
  if (!page.cropQuad) {
    const q = await detectQuad(page.blob);
    if (q) {
      page.cropQuad = q;
      setStatus('Angoli rilevati in automatico: correggili se serve.');
    }
  }
  const dlg = document.getElementById('perspDialog');
  const box = document.getElementById('perspBox');
  FoglioProntoPerspectiveCrop.createPerspectiveCrop({
    container: box,
    imageUrl: page.url,
    initialQuad: page.cropQuad,
    onCancel: () => dlg.close(),
    onApply: async (quad, onProgress) => {
      page.croppedBlob = await FoglioProntoPerspectiveCrop.warpBlobToJpeg(page.blob, quad, {
        onProgress,
        maxDimension: 1800,
        quality: 0.9,
      });
      page.cropQuad = quad;
      if (page.croppedUrl) URL.revokeObjectURL(page.croppedUrl);
      page.croppedUrl = URL.createObjectURL(page.croppedBlob);
      // Clear previous editedBlob so the newly straightened perspective is never shadowed
      if (page.editedUrl) URL.revokeObjectURL(page.editedUrl);
      page.editedBlob = null;
      page.editedUrl = null;
      isDirty = true;
      invalidatePdfCache();
      renderPages();
      setTimeout(() => dlg.close(), 350);
    },
  });
  dlg.showModal();
}

function applyPixelFilter(ctx, width, height, mode, contrastPct) {
  if (mode === 'original' && contrastPct === 100) return;
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  const cFactor = contrastPct / 100;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (mode === 'gray') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const out = clamp((lum - 128) * 1.15 + 128);
      r = g = b = out;
    } else if (mode === 'bw') {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) * 1.08;
      const out = clamp((lum - 128) * 2.2 + 128);
      r = g = b = out;
    } else if (mode === 'contrast') {
      r = (r - 128) * cFactor + 128;
      g = (g - 128) * cFactor + 128;
      b = (b - 128) * cFactor + 128;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = clamp(lum + (r - lum) * 0.75);
      g = clamp(lum + (g - lum) * 0.75);
      b = clamp(lum + (b - lum) * 0.75);
    } else {
      r = clamp((r - 128) * cFactor + 128);
      g = clamp((g - 128) * cFactor + 128);
      b = clamp((b - 128) * cFactor + 128);
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(imgData, 0, 0);
}

function editPage(page) {
  const dlg = document.getElementById('editDialog');
  const img = document.getElementById('editImg');
  const cv = document.getElementById('drawCanvas');
  const mode = document.getElementById('editMode');
  const range = document.getElementById('contrastRange');
  mode.value = 'original';
  range.value = '140';

  const syncCanvas = () => {
    const w = Math.max(1, Math.round(img.clientWidth));
    const h = Math.max(1, Math.round(img.clientHeight));
    cv.width = w;
    cv.height = h;
    cv.getContext('2d').clearRect(0, 0, w, h);
  };

  const upd = () => {
    const c = range.value;
    img.style.filter = mode.value === 'gray'
      ? 'grayscale(1) contrast(1.15)'
      : mode.value === 'bw'
        ? 'grayscale(1) contrast(2.2) brightness(1.08)'
        : mode.value === 'contrast'
          ? `contrast(${c}%) saturate(.75)`
          : `contrast(${c}%)`;
  };
  mode.onchange = upd;
  range.oninput = upd;
  upd();

  img.onload = () => { syncCanvas(); };
  img.src = page.croppedUrl || page.url;

  const toCanvasPt = (e) => {
    const r = cv.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * cv.width) / Math.max(1, r.width),
      ((e.clientY - r.top) * cv.height) / Math.max(1, r.height),
    ];
  };

  let drawing = false;
  let last = null;
  cv.onpointerdown = (e) => {
    drawing = true;
    last = toCanvasPt(e);
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = (e) => {
    if (!drawing || !last) return;
    const pt = toCanvasPt(e);
    const x = cv.getContext('2d');
    x.strokeStyle = '#dc2626';
    x.lineWidth = Math.max(2, cv.width / 160);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(last[0], last[1]);
    x.lineTo(pt[0], pt[1]);
    x.stroke();
    last = pt;
  };
  cv.onpointerup = cv.onpointercancel = () => { drawing = false; last = null; };
  document.getElementById('clearDraw').onclick = () => cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  document.getElementById('cancelEdit').onclick = () => dlg.close();
  document.getElementById('applyEdit').onclick = async () => {
    const bmp = await createImageBitmap(page.croppedBlob || page.blob);
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(bmp.width * scale));
    out.height = Math.max(1, Math.round(bmp.height * scale));
    const x = out.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, out.width, out.height);
    bmp.close();
    // Apply pixel filter directly via ImageData so B&W / Gray / Contrast work on iOS Safari too
    applyPixelFilter(x, out.width, out.height, mode.value, Number(range.value));
    x.drawImage(cv, 0, 0, out.width, out.height);
    page.editedBlob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
    if (page.editedUrl) URL.revokeObjectURL(page.editedUrl);
    page.editedUrl = URL.createObjectURL(page.editedBlob);
    isDirty = true;
    invalidatePdfCache();
    renderPages(true);
    dlg.close();
    setStatus('Pulizia/annotazioni applicate.');
  };
  dlg.showModal();
  if (img.complete && img.naturalWidth > 0) syncCanvas();
}
