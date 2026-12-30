'use strict';

const DB_NAME = 'foglio-pronto';
const DB_VERSION = 1;
const STORE = 'documents';
const MAX_IMAGE_DIM = 1800;
const JPEG_QUALITY = 0.88;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

let pages = [];
let currentId = null;
let currentCreatedAt = null;
let isDirty = false;
let isBusy = false;
let installPrompt = null;

const $ = (selector) => document.querySelector(selector);
const titleInput = $('#title');
const newTitleEl = $('#new-title');
const newDocBtn = $('#new-doc');
const importBtn = $('#import-btn');
const cameraBtn = $('#camera-btn');
const pagesEl = $('#pages');
const statusEl = $('#status');
const archiveEl = $('#archive');
const archiveEmptyEl = $('#archive-empty');
const confirmDialog = $('#confirm-dialog');
const confirmTitleEl = $('#confirm-title');
const confirmMessageEl = $('#confirm-message');
const confirmAcceptEl = $('#confirm-accept');

function setStatus(message) { statusEl.textContent = message; }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function safeName(value) { return (value || 'Documento').trim().replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'Documento'; }

if (confirmDialog && !('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (event, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  confirmDialog.addEventListener('pointerdown', (event) => {
    pressedOutside = outside(event, confirmDialog);
  });
  confirmDialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && outside(event, confirmDialog)) confirmDialog.close();
  });
}

function confirmModal({ title, message, confirmLabel = 'Conferma' }) {
  confirmTitleEl.textContent = title;
  confirmMessageEl.textContent = message;
  confirmAcceptEl.textContent = confirmLabel;
  confirmDialog.returnValue = '';
  return new Promise((resolve) => {
    confirmDialog.addEventListener('close', () => {
      const confirmed = confirmDialog.returnValue === 'confirm';
      confirmDialog.returnValue = '';
      resolve(confirmed);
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
  const hasPages = pages.length > 0;
  $('#save').disabled = !hasPages || isBusy;
  $('#pdf').disabled = !hasPages || isBusy;
  $('#share').disabled = !hasPages || isBusy;
  importBtn.disabled = isBusy;
  cameraBtn.disabled = isBusy;
  newDocBtn.disabled = isBusy;
  newDocBtn.hidden = !(currentId !== null || hasPages);
  newTitleEl.textContent = currentId ? 'Modifica documento' : 'Nuovo documento';
  if (!keepStatus && !isBusy) {
    setStatus(hasPages ? `${pages.length} ${pages.length === 1 ? 'pagina pronta' : 'pagine pronte'}.` : 'Aggiungi almeno una pagina.');
  }
}

function renderPages(keepStatus = false) {
  pagesEl.replaceChildren(...pages.map((page, index) => {
    const item = document.createElement('li');
    item.className = 'page';
    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    const image = document.createElement('img');
    image.src = page.url;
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
      ['↻', 'Ruota', () => rotatePage(index), isBusy],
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
  renderPages();
}

function rotatePage(index) {
  pages[index].rotation = ((pages[index].rotation || 0) + 90) % 360;
  isDirty = true;
  renderPages();
}

function removePage(index) {
  URL.revokeObjectURL(pages[index].url);
  pages.splice(index, 1);
  isDirty = pages.length > 0 || currentId !== null;
  renderPages();
}

async function normalizeImageBlob(blob) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const jpegBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!jpegBlob) throw new Error('Impossibile preparare una pagina.');
  return { blob: jpegBlob, width, height };
}

function isLikelyImage(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('image/')) return true;
  return !file.type && IMAGE_EXT_RE.test(file.name || '');
}

async function addFiles(fileList) {
  const candidates = [...fileList].filter(isLikelyImage);
  if (!candidates.length) {
    setStatus('Seleziona immagini valide.');
    return;
  }
  isBusy = true;
  updateButtons(true);
  setStatus('Preparazione immagini sul dispositivo…');
  let added = 0;
  let skipped = 0;
  try {
    for (const file of candidates) {
      try {
        const normalized = await normalizeImageBlob(file);
        pages.push({
          id: uid(),
          name: file.name || 'Foto',
          blob: normalized.blob,
          width: normalized.width,
          height: normalized.height,
          rotation: 0,
          url: URL.createObjectURL(normalized.blob),
        });
        added += 1;
        isDirty = true;
      } catch {
        skipped += 1;
      }
    }
  } finally {
    isBusy = false;
    renderPages(skipped > 0 || added === 0);
    if (added === 0 && skipped > 0) {
      setStatus('Nessuna immagine leggibile selezionata.');
    } else if (skipped > 0) {
      setStatus(`${pages.length} ${pages.length === 1 ? 'pagina pronta' : 'pagine pronte'} (${skipped} file ignorati).`);
    }
  }
}

async function resetEditor() {
  pages.forEach((page) => URL.revokeObjectURL(page.url));
  pages = [];
  currentId = null;
  currentCreatedAt = null;
  isDirty = false;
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
      pages: pages.map(({ id, name, blob, width, height, rotation }) => ({
        id,
        name,
        blob,
        width,
        height,
        rotation: ((rotation || 0) % 360 + 360) % 360,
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
    const pageCount = doc.pages.length;
    detail.textContent = `${pageCount} ${pageCount === 1 ? 'pagina' : 'pagine'} · ${new Date(doc.updatedAt).toLocaleString('it-IT')}`;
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
  pages.forEach((page) => URL.revokeObjectURL(page.url));
  currentId = doc.id;
  currentCreatedAt = doc.createdAt || doc.updatedAt;
  isDirty = false;
  titleInput.value = doc.title;
  pages = doc.pages.map((page) => ({
    ...page,
    rotation: ((page.rotation || 0) % 360 + 360) % 360,
    url: URL.createObjectURL(page.blob),
  }));
  renderPages();
  renderArchive().catch((error) => setStatus(error.message));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function preparePdfImage(page) {
  const rotation = ((page.rotation || 0) % 360 + 360) % 360;
  if (page.blob && page.blob.type === 'image/jpeg' && page.width && page.height) {
    return {
      bytes: new Uint8Array(await page.blob.arrayBuffer()),
      width: page.width,
      height: page.height,
      rotation,
    };
  }
  const normalized = await normalizeImageBlob(page.blob);
  const oldUrl = page.url;
  page.blob = normalized.blob;
  page.width = normalized.width;
  page.height = normalized.height;
  page.url = URL.createObjectURL(normalized.blob);
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  return {
    bytes: new Uint8Array(await normalized.blob.arrayBuffer()),
    width: normalized.width,
    height: normalized.height,
    rotation,
  };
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
    const rot = image.rotation || 0;
    const rotated = rot === 90 || rot === 270;
    const effW = rotated ? image.height : image.width;
    const effH = rotated ? image.width : image.height;
    const landscape = effW > effH;
    const pageWidth = landscape ? 841.89 : 595.28;
    const pageHeight = landscape ? 595.28 : 841.89;
    const margin = 24;
    const scale = Math.min((pageWidth - margin * 2) / effW, (pageHeight - margin * 2) / effH);
    const W = effW * scale;
    const H = effH * scale;
    const x = (pageWidth - W) / 2;
    const y = (pageHeight - H) / 2;

    let matrix;
    if (rot === 90) {
      matrix = `0 ${(-H).toFixed(2)} ${W.toFixed(2)} 0 ${x.toFixed(2)} ${(y + H).toFixed(2)}`;
    } else if (rot === 180) {
      matrix = `${(-W).toFixed(2)} 0 0 ${(-H).toFixed(2)} ${(x + W).toFixed(2)} ${(y + H).toFixed(2)}`;
    } else if (rot === 270) {
      matrix = `0 ${H.toFixed(2)} ${(-W).toFixed(2)} 0 ${(x + W).toFixed(2)} ${y.toFixed(2)}`;
    } else {
      matrix = `${W.toFixed(2)} 0 0 ${H.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
    }

    const content = `q ${matrix} cm /Im${index} Do Q`;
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
  for (const page of pages) images.push(await preparePdfImage(page));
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

titleInput.addEventListener('input', () => {
  if (pages.length > 0 || currentId) isDirty = true;
});
importBtn.addEventListener('click', () => { if (!isBusy) $('#import').click(); });
cameraBtn.addEventListener('click', () => { if (!isBusy) $('#camera').click(); });
$('#import').addEventListener('change', (event) => {
  addFiles(event.target.files).catch((error) => setStatus(error.message));
  event.target.value = '';
});
$('#camera').addEventListener('change', (event) => {
  addFiles(event.target.files).catch((error) => setStatus(error.message));
  event.target.value = '';
});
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
    if (error.name !== 'AbortError') setStatus(error.message);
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
