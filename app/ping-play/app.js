'use strict';

const CF_DOWN = 'https://speed.cloudflare.com/__down';
const CF_UP = 'https://speed.cloudflare.com/__up';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('pingPlay.' + k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('pingPlay.' + k, JSON.stringify(v));
    } catch {}
  },
};

let lastTest = null;
let busy = false;
let lastNode = '';
let useFallbackPing = false;

const confirmDlg = $('confirmPointDlg');
const confirmTitleEl = $('confirmPointTitle');
const confirmMsgEl = $('confirmPointMsg');
const confirmAcceptEl = $('confirmPointAccept');

if (confirmDlg && !('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, d) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  confirmDlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, confirmDlg); });
  confirmDlg.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, confirmDlg)) confirmDlg.close(); });
}

function confirmModal({ title, message, confirmLabel = 'Elimina' }) {
  confirmTitleEl.textContent = title;
  confirmMsgEl.textContent = message;
  confirmAcceptEl.textContent = confirmLabel;
  confirmDlg.returnValue = '';
  return new Promise((resolve) => {
    confirmDlg.addEventListener('close', () => {
      const ok = confirmDlg.returnValue === 'confirm';
      confirmDlg.returnValue = '';
      resolve(ok);
    }, { once: true });
    confirmDlg.showModal();
  });
}

function updateNodeLabel(headers) {
  if (!headers) return;
  const city = headers.get('cf-meta-city');
  const colo = headers.get('cf-meta-colo');
  if (city || colo) {
    lastNode = [city, colo].filter(Boolean).join(' · ');
    const el = $('nodeInfo');
    if (el) el.textContent = `Nodo attivo: ${lastNode}.`;
  }
}

function parseWorkerDur(header) {
  if (!header) return 0;
  const m = header.match(/cfSpeedWorker;dur=([\d.]+)/i) || header.match(/cfRequestDuration;dur=([\d.]+)/i);
  return m ? parseFloat(m[1]) || 0 : 0;
}

function verdict(avg, jitter, loss) {
  if (avg == null) return 'test fallito: controlla la connessione';
  if (loss >= 25) return 'connessione a singhiozzo: troppi campioni persi';
  if (avg < 40 && jitter < 12) return 'ottimo per giocare 🎮';
  if (avg < 70 && jitter < 20) return 'buono: si gioca bene';
  if (avg < 110) return 'giocabile, ma il lag si sente';
  return 'difficile: prova un altro punto o la checklist';
}

function statsOf(samples, total) {
  const ok = samples.filter((x) => x != null);
  if (!ok.length) return { avg: null, min: null, max: null, jitter: null, loss: 100, n: 0, total };
  const sorted = ok.slice().sort((a, b) => a - b);
  // Drop single highest outlier when enough samples exist so one radio hiccup doesn't skew average
  const trimmed = ok.length >= 10 ? sorted.slice(0, -1) : sorted;
  const avg = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
  let jit = 0;
  for (let i = 1; i < ok.length; i += 1) jit += Math.abs(ok[i] - ok[i - 1]);
  jit = ok.length > 1 ? jit / (ok.length - 1) : 0;
  return {
    avg: Math.round(avg),
    min: Math.round(sorted[0]),
    max: Math.round(sorted[sorted.length - 1]),
    jitter: Math.round(jit),
    loss: Math.round(((total - ok.length) / total) * 100),
    n: ok.length,
    total,
  };
}

async function warmupPing() {
  useFallbackPing = false;
  try {
    for (let k = 0; k < 2; k += 1) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(`${CF_DOWN}?bytes=0&warm=${Date.now()}-${k}`, {
        cache: 'no-store',
        mode: 'cors',
        signal: ctrl.signal,
      });
      await r.arrayBuffer();
      clearTimeout(timer);
      if (!r.ok) throw new Error('cf warmup http ' + r.status);
      updateNodeLabel(r.headers);
    }
  } catch {
    useFallbackPing = true;
    try {
      const r = await fetch(`../../manifest.webmanifest?ping=warm-${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      await r.text().catch(() => {});
    } catch {}
  }
}

async function pingOnce(index) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  const nonce = `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
  const url = useFallbackPing
    ? `../../manifest.webmanifest?ping=${nonce}`
    : `${CF_DOWN}?bytes=0&ping=${nonce}`;
  const t0 = performance.now();
  try {
    const r = await fetch(url, {
      method: useFallbackPing ? 'HEAD' : 'GET',
      cache: 'no-store',
      mode: useFallbackPing ? 'same-origin' : 'cors',
      signal: ctrl.signal,
    });
    if (!useFallbackPing) {
      await r.arrayBuffer();
      updateNodeLabel(r.headers);
    }
    const t1 = performance.now();
    clearTimeout(timer);
    if (!r.ok) return null;
    const workerDur = useFallbackPing ? 0 : parseWorkerDur(r.headers.get('server-timing'));
    let rtt = null;
    if (performance.getEntriesByName) {
      const entries = performance.getEntriesByName(url);
      const entry = entries.length ? entries[entries.length - 1] : null;
      if (entry && entry.responseStart > 0 && entry.requestStart > 0) {
        rtt = Math.max(1, (entry.responseStart - entry.requestStart) - workerDur);
      }
    }
    if (rtt == null) rtt = Math.max(1, (t1 - t0) - workerDur);
    return rtt;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function runPing(n, onSample) {
  await warmupPing();
  try { performance.clearResourceTimings?.(); } catch {}
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const v = await pingOnce(i);
    samples.push(v);
    if (onSample) onSample(samples.slice(), i + 1, n);
    if (i < n - 1) await new Promise((r) => setTimeout(r, 80));
  }
  return statsOf(samples, n);
}

/* Download / Upload reali su Cloudflare Anycast (a regime, senza slow-start) */
const fmt = (v) => (v == null ? '—' : v.toFixed(1).replace('.', ','));

function computeSteadyMbps(samples, startAt, totalBytes, endAt, rampMs) {
  if (totalBytes <= 0 || endAt <= startAt) return null;
  const elapsed = endAt - startAt;
  if (elapsed > rampMs * 3) {
    const anchor = samples.find((s) => s.t >= startAt + rampMs);
    if (anchor && endAt - anchor.t >= 250 && totalBytes > anchor.b) {
      const mbps = ((totalBytes - anchor.b) * 8) / ((endAt - anchor.t) / 1000) / 1e6;
      if (Number.isFinite(mbps) && mbps > 0) return Math.round(mbps * 10) / 10;
    }
  }
  const fallback = (totalBytes * 8) / (elapsed / 1000) / 1e6;
  return Number.isFinite(fallback) && fallback > 0 ? Math.round(fallback * 10) / 10 : null;
}

async function runDownloadWave(streams, chunkBytes, deadlineMs, state, onProgress, budgetTotal) {
  const controllers = [];
  const sampleTimer = setInterval(() => {
    if (state.firstAt != null) {
      state.samples.push({ t: performance.now(), b: state.bytes });
    }
  }, 100);
  const cutoff = setTimeout(() => {
    state.abortedByTimer = true;
    controllers.forEach((c) => c.abort());
  }, Math.max(50, deadlineMs - performance.now()));

  const one = async (idx) => {
    const ctrl = new AbortController();
    controllers.push(ctrl);
    try {
      const r = await fetch(`${CF_DOWN}?bytes=${chunkBytes}&dl=${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`, {
        cache: 'no-store',
        mode: 'cors',
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) throw new Error('download http ' + r.status);
      updateNodeLabel(r.headers);
      const reader = r.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const now = performance.now();
        if (state.firstAt === null) {
          state.firstAt = now;
          state.samples.push({ t: now, b: 0 });
        }
        state.bytes += value.byteLength;
        state.lastAt = now;
        if (onProgress) onProgress(Math.min(state.bytes, budgetTotal), budgetTotal);
      }
    } catch (e) {
      if (e.name === 'AbortError' && state.abortedByTimer) return;
      throw e;
    }
  };

  try {
    const results = await Promise.allSettled(Array.from({ length: streams }, (_, i) => one(i)));
    const succeeded = results.some((res) => res.status === 'fulfilled');
    if (!succeeded && state.bytes < 200000) {
      const firstErr = results.find((res) => res.status === 'rejected');
      throw firstErr ? firstErr.reason : new Error('download fallito');
    }
  } finally {
    clearTimeout(cutoff);
    clearInterval(sampleTimer);
  }
}

async function measureDownload(isFull, onProgress) {
  const streams = isFull ? 3 : 2;
  const chunkBytes = isFull ? 10 * 1024 * 1024 : 4 * 1024 * 1024;
  const burstBytes = isFull ? 10 * 1024 * 1024 : 6 * 1024 * 1024;
  const maxDurationMs = isFull ? 5500 : 4200;
  const fastThresholdMs = isFull ? 900 : 750;
  const budget = streams * chunkBytes;
  const state = { bytes: 0, firstAt: null, lastAt: null, samples: [], abortedByTimer: false };

  // Ensure connection is warm if run standalone
  if (!lastNode) {
    try {
      const wr = await fetch(`${CF_DOWN}?bytes=0&dl=warm-${Date.now()}`, { cache: 'no-store', mode: 'cors' });
      await wr.arrayBuffer();
      updateNodeLabel(wr.headers);
    } catch {}
  }

  const waveStart = performance.now();
  const deadline = waveStart + maxDurationMs;
  await runDownloadWave(streams, chunkBytes, deadline, state, onProgress, budget);

  // If the first wave finished quickly (fast 5G / Fiber), take one more burst to capture steady-state speed
  const waveElapsed = state.lastAt != null && state.firstAt != null ? state.lastAt - state.firstAt : 0;
  if (!state.abortedByTimer && waveElapsed < fastThresholdMs && performance.now() < deadline - 300) {
    await runDownloadWave(streams, burstBytes, deadline, state, onProgress, state.bytes + streams * burstBytes);
  }

  if (state.bytes < 100000 || state.firstAt == null || state.lastAt == null) {
    throw new Error('download troppo corto');
  }
  state.samples.push({ t: state.lastAt, b: state.bytes });
  const mbps = computeSteadyMbps(state.samples, state.firstAt, state.bytes, state.lastAt, 300);
  if (mbps == null) throw new Error('misura download non valida');
  return mbps;
}

function makeUploadBlob(bytes) {
  const chunk = new Uint8Array(256 * 1024);
  for (let i = 0; i < chunk.length; i += 1) chunk[i] = (i * 31 + 17) % 251;
  const parts = [];
  let made = 0;
  while (made < bytes) {
    const n = Math.min(chunk.length, bytes - made);
    parts.push(chunk.subarray(0, n));
    made += n;
  }
  return new Blob(parts, { type: 'text/plain' });
}

async function runUploadWave(streams, blob, deadlineMs, state, onProgress, budgetTotal) {
  const xhrs = [];
  const loadedPerStream = new Array(streams).fill(0);
  const sampleTimer = setInterval(() => {
    if (state.firstAt != null) {
      const total = state.baseBytes + loadedPerStream.reduce((a, b) => a + b, 0);
      state.samples.push({ t: performance.now(), b: total });
    }
  }, 100);
  const cutoff = setTimeout(() => {
    state.abortedByTimer = true;
    xhrs.forEach((x) => { try { x.abort(); } catch {} });
  }, Math.max(50, deadlineMs - performance.now()));

  const one = (idx) => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhrs.push(xhr);
    xhr.open('POST', `${CF_UP}?ul=${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`, true);
    xhr.setRequestHeader('Content-Type', 'text/plain');
    xhr.upload.onprogress = (ev) => {
      const now = performance.now();
      if (state.firstAt === null && ev.loaded > 0) {
        state.firstAt = now;
        state.samples.push({ t: now, b: state.baseBytes });
      }
      loadedPerStream[idx] = ev.loaded;
      const total = state.baseBytes + loadedPerStream.reduce((a, b) => a + b, 0);
      state.bytes = Math.max(state.bytes, total);
      state.lastAt = now;
      if (onProgress) onProgress(Math.min(state.bytes, budgetTotal), budgetTotal);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        state.okCount += 1;
        loadedPerStream[idx] = blob.size;
        const total = state.baseBytes + loadedPerStream.reduce((a, b) => a + b, 0);
        state.bytes = Math.max(state.bytes, total);
        state.lastAt = performance.now();
        resolve();
      } else {
        reject(new Error('upload http ' + xhr.status));
      }
    };
    xhr.onerror = () => reject(new Error('upload network error'));
    xhr.onabort = () => {
      if (state.abortedByTimer) resolve();
      else reject(new Error('upload annullato'));
    };
    xhr.send(blob);
  });

  try {
    const results = await Promise.allSettled(Array.from({ length: streams }, (_, i) => one(i)));
    state.baseBytes = state.bytes;
    const validCutoff = state.abortedByTimer && state.bytes > 256 * 1024;
    if (state.okCount === 0 && !validCutoff) {
      const firstErr = results.find((res) => res.status === 'rejected');
      throw firstErr ? firstErr.reason : new Error('upload fallito');
    }
  } finally {
    clearTimeout(cutoff);
    clearInterval(sampleTimer);
  }
}

async function measureUpload(isFull, onProgress) {
  // Real CORS warm-up POST (no preflight because Content-Type: text/plain)
  const warmCtrl = new AbortController();
  const warmTimer = setTimeout(() => warmCtrl.abort(), 5000);
  try {
    const wr = await fetch(`${CF_UP}?warm=${Date.now()}`, {
      method: 'POST',
      mode: 'cors',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain' },
      body: makeUploadBlob(16 * 1024),
      signal: warmCtrl.signal,
    });
    if (!wr.ok) throw new Error('upload warmup http ' + wr.status);
    updateNodeLabel(wr.headers);
  } finally {
    clearTimeout(warmTimer);
  }

  const streams = isFull ? 3 : 2;
  const partBytes = isFull ? 5 * 1024 * 1024 : Math.round(2.5 * 1024 * 1024);
  const burstBytes = isFull ? 5 * 1024 * 1024 : 4 * 1024 * 1024;
  const maxDurationMs = isFull ? 5500 : 4500;
  const fastThresholdMs = 700;
  const blob = makeUploadBlob(partBytes);
  const state = { baseBytes: 0, bytes: 0, okCount: 0, firstAt: null, lastAt: null, samples: [], abortedByTimer: false };
  const deadline = performance.now() + maxDurationMs;

  if (onProgress) onProgress(0, streams * partBytes);
  await runUploadWave(streams, blob, deadline, state, onProgress, streams * partBytes);

  const waveElapsed = state.lastAt != null && state.firstAt != null ? state.lastAt - state.firstAt : 0;
  if (!state.abortedByTimer && waveElapsed < fastThresholdMs && performance.now() < deadline - 350) {
    const burstBlob = makeUploadBlob(burstBytes);
    await runUploadWave(streams, burstBlob, deadline, state, onProgress, state.bytes + streams * burstBytes);
  }

  if (state.bytes < 64 * 1024 || state.firstAt == null || state.lastAt == null) {
    throw new Error('upload troppo corto');
  }
  state.samples.push({ t: state.lastAt, b: state.bytes });
  const mbps = computeSteadyMbps(state.samples, state.firstAt, state.bytes, state.lastAt, 250);
  if (mbps == null) throw new Error('misura upload non valida');
  return mbps;
}

function showSpeeds(down, up) {
  $('bigDown').textContent = fmt(down);
  $('bigUp').textContent = fmt(up);
}

async function runFullTest(onPhase) {
  const isFull = $('testMode') && $('testMode').value === 'full';
  if (onPhase) onPhase('ping', 0, 20);
  const s = await runPing(20, (samples, i, n) => {
    drawBars(samples);
    showStats(statsOf(samples, n));
    if (onPhase) onPhase('ping', i, n);
  });
  showStats(s);
  let down = null;
  let up = null;
  let downErr = null;
  let upErr = null;
  try {
    if (onPhase) onPhase('download', 0, 1);
    down = await measureDownload(isFull, (b, t) => { if (onPhase) onPhase('download', b, t); });
  } catch (e) {
    downErr = e.message;
  }
  showSpeeds(down, up);
  try {
    if (onPhase) onPhase('upload', 0, 1);
    up = await measureUpload(isFull, (b, t) => { if (onPhase) onPhase('upload', b, t); });
  } catch (e) {
    upErr = e.message;
  }
  showSpeeds(down, up);
  return Object.assign({}, s, {
    down,
    up,
    downErr,
    upErr,
    node: lastNode || (useFallbackPing ? 'fallback' : ''),
    mode: isFull ? 'completo' : 'leggero',
    at: Date.now(),
  });
}

function phaseText(phase, i, n) {
  if (phase === 'ping') return `Ping… ${i} / ${n}`;
  if (phase === 'download') return `⬇ Download… ${Math.round((i / Math.max(1, n)) * 100)}%`;
  return `⬆ Upload… ${Math.round((i / Math.max(1, n)) * 100)}%`;
}

function drawBars(samples) {
  const max = Math.max(120, ...samples.filter((x) => x != null));
  $('bars').innerHTML = samples.map((v) => (v == null
    ? '<i class="bad" style="height:100%"></i>'
    : `<i class="${v > 110 ? 'bad' : ''}" style="height:${Math.max(6, Math.round((v / max) * 100))}%"></i>`)).join('');
}

function showStats(s) {
  $('bigPing').textContent = s.avg == null ? '—' : s.avg;
  $('bigVerdict').textContent = verdict(s.avg, s.jitter, s.loss);
  $('stAvg').textContent = s.avg == null ? '—' : s.avg + ' ms';
  $('stMin').textContent = s.min == null ? '—' : s.min + ' ms';
  $('stMax').textContent = s.max == null ? '—' : s.max + ' ms';
  $('stJitter').textContent = s.jitter == null ? '—' : s.jitter + ' ms';
  $('stLoss').textContent = s.loss + '%';
}

$('btnPing').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const btn = $('btnPing');
  btn.disabled = true;
  lastTest = await runFullTest((ph, i, n) => { btn.textContent = phaseText(ph, i, n); });
  $('dlResult').textContent = `⬇ ${fmt(lastTest.down)} Mbps · ⬆ ${fmt(lastTest.up)} Mbps`
    + (lastTest.node && lastTest.node !== 'fallback' ? ` · ${lastTest.node}` : '')
    + (lastTest.downErr || lastTest.upErr ? ' (una misura non riuscita: riprova)' : '');
  btn.textContent = '▶ Test completo: ping + download + upload';
  btn.disabled = false;
  busy = false;
});

/* Prima / Dopo */
function renderCompare() {
  const a = store.get('baseline', null);
  const b = store.get('after', null);
  const box = $('compare');
  if (!a && !b) { box.hidden = true; return; }
  box.hidden = false;
  const line = (label, x) => (x
    ? `${label}: <b>${x.avg} ms</b> · jitter ${x.jitter} ms · persi ${x.loss}% · ⬇ <b>${fmt(x.down ?? null)} Mbps</b> · ⬆ <b>${fmt(x.up ?? null)} Mbps</b>`
    : `${label}: non salvato`);
  let html = `${line('PRIMA', a)}<br>${line('DOPO', b)}`;
  if (a && b && a.avg != null && b.avg != null) {
    const d = b.avg - a.avg;
    html += `<br>${d < 0 ? `✅ Ping migliorato di <b>${Math.abs(d)} ms</b>` : d > 0 ? `⚠️ Ping peggiorato di <b>${d} ms</b>` : '➖ Ping uguale'}`;
    if (a.down != null && b.down != null) html += `<br>Download: ${b.down >= a.down ? '✅ +' : '⚠️ '}${fmt(b.down - a.down)} Mbps`;
    if (a.up != null && b.up != null) html += ` · Upload: ${b.up >= a.up ? '✅ +' : '⚠️ '}${fmt(b.up - a.up)} Mbps`;
  }
  box.innerHTML = html;
}

function saveSlot(key) {
  if (!lastTest) { $('bigVerdict').textContent = 'fai prima un test completo'; return; }
  store.set(key, lastTest);
  renderCompare();
}

$('btnBaseline').addEventListener('click', () => saveSlot('baseline'));
$('btnAfter').addEventListener('click', () => saveSlot('after'));
renderCompare();

/* Punti casa */
const DEFAULT_POINTS = ['Vicino alla Play', 'Finestra', 'Balcone', 'Altra stanza'];
let points = store.get('points', null);
if (!Array.isArray(points) || !points.length) points = DEFAULT_POINTS.map((name) => ({ name, result: null }));

function score(r) {
  return r == null || r.avg == null
    ? Infinity
    : r.avg + r.jitter * 1.5 + r.loss * 10 - Math.min(r.down || 0, 50) * 0.2 - Math.min(r.up || 0, 20) * 0.3;
}

function renderPoints() {
  const tested = points.filter((p) => p.result && p.result.avg != null);
  const best = tested.length ? tested.reduce((a, b) => (score(a.result) <= score(b.result) ? a : b)) : null;
  $('points').innerHTML = '';
  points.forEach((p, i) => {
    const div = document.createElement('div');
    div.className = 'point' + (best && p === best && tested.length > 1 ? ' best' : '');
    const r = p.result;
    const when = r && r.at ? new Date(r.at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const hist = (p.history || []).slice(0, 4)
      .map((h) => `${new Date(h.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}: ${h.avg}ms ⬇${fmt(h.down ?? null)} ⬆${fmt(h.up ?? null)}`)
      .join(' · ');
    div.innerHTML = `<div class="point__main"><div class="point__name"></div><div class="point__res">`
      + (r
        ? (r.avg == null
          ? 'test fallito'
          : `<b>${r.avg} ms</b> · jitter ${r.jitter} · persi ${r.loss}%<br>⬇ <b>${fmt(r.down ?? null)} Mbps</b> · ⬆ <b>${fmt(r.up ?? null)} Mbps</b>${when ? ' · ' + when : ''}`)
        : 'non ancora misurato')
      + `</div>${hist ? '<div class="point__hist">Storico: ' + hist + '</div>' : ''}</div>`;
    div.querySelector('.point__name').textContent = (best && p === best && tested.length > 1 ? '🏆 ' : '') + p.name;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Test qui';
    btn.setAttribute('aria-label', `Test qui ${p.name}`);
    btn.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      btn.disabled = true;
      const res = await runFullTest((ph, cur, tot) => {
        btn.textContent = ph === 'ping'
          ? `${cur}/${tot}`
          : ph === 'download'
            ? `⬇ ${Math.round((cur / Math.max(1, tot)) * 100)}%`
            : `⬆ ${Math.round((cur / Math.max(1, tot)) * 100)}%`;
      });
      if (p.result) p.history = [p.result, ...(p.history || [])].slice(0, 5);
      p.result = res;
      lastTest = res;
      $('dlResult').textContent = `${p.name}: ⬇ ${fmt(res.down)} Mbps · ⬆ ${fmt(res.up)} Mbps`
        + (res.node && res.node !== 'fallback' ? ` · ${res.node}` : '');
      store.set('points', points);
      busy = false;
      renderPoints();
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = '✕';
    del.setAttribute('aria-label', `Elimina punto ${p.name}`);
    del.addEventListener('click', async () => {
      if (busy) return;
      const ok = await confirmModal({
        title: 'Eliminare punto?',
        message: `“${p.name}” e le sue misure salvate verranno rimossi.`,
        confirmLabel: 'Conferma',
      });
      if (!ok) return;
      points.splice(i, 1);
      store.set('points', points);
      renderPoints();
    });

    div.append(btn, del);
    $('points').append(div);
  });

  const w = $('winner');
  if (best && tested.length > 1) {
    w.hidden = false;
    w.innerHTML = `🏆 Punto migliore finora: <b></b> — ${best.result.avg} ms, jitter ${best.result.jitter} ms, ⬇ ${fmt(best.result.down ?? null)} Mbps, ⬆ ${fmt(best.result.up ?? null)} Mbps. Metti lì il telefono quando giochi, e tienilo in carica.`;
    w.querySelector('b').textContent = best.name;
  } else {
    w.hidden = true;
  }
}

$('addPointForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('newPoint').value.trim();
  if (!name) return;
  points.push({ name, result: null });
  $('newPoint').value = '';
  store.set('points', points);
  renderPoints();
});
renderPoints();

/* Test completo dalla card velocità */
$('btnDownload').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const btn = $('btnDownload');
  btn.disabled = true;
  const out = $('dlResult');
  lastTest = await runFullTest((ph, i, n) => { btn.textContent = phaseText(ph, i, n); });
  out.textContent = `Ping ${lastTest.avg} ms · ⬇ ${fmt(lastTest.down)} Mbps · ⬆ ${fmt(lastTest.up)} Mbps`
    + (lastTest.node && lastTest.node !== 'fallback' ? ` · ${lastTest.node}` : '')
    + (lastTest.downErr || lastTest.upErr ? ' (una misura non riuscita: riprova)' : '');
  btn.textContent = 'Test completo qui dove sei';
  btn.disabled = false;
  busy = false;
});

/* Checklist */
const CHECKS = [
  ['Banda hotspot giusta', 'Play vicina al telefono (stessa stanza): hotspot 5 GHz, meno affollata e più veloce. Play lontana o muri in mezzo: 2,4 GHz, arriva più lontano. Impostazioni → Hotspot → Banda.'],
  ['Telefono nel punto migliore', 'Usa la classifica qui sopra. In alto, vicino a una finestra, lontano da microonde e router dei vicini. Ma non troppo lontano dalla Play: deve restare vicino a entrambi.'],
  ['Telefono in carica', "L'hotspot consuma e scalda. In carica niente cali di potenza; se scalda troppo, togli la cover."],
  ['Risparmio batteria spento', "Il risparmio energetico strozza hotspot e rete. Disattivalo mentre giochi e metti l'hotspot tra le app senza restrizioni."],
  ['Niente download in sottofondo', 'Aggiornamenti PlayStation, giochi in download, cloud foto, streaming di altri in casa: ognuno ruba banda e alza il ping. Mettili in pausa.'],
  ['VPN e app pesanti chiuse', 'VPN attiva = giro più lungo = più lag. Chiudila, insieme alle app che sincronizzano.'],
  ['Prova 4G contro 5G', 'A volte il 5G è agganciato male e il 4G è più stabile (o il contrario). Prova entrambi con un test ping qui sopra e tieni il migliore: Impostazioni → Rete mobile → Tipo di rete.'],
  ["Riavvia l'hotspot", "Se lagga all'improvviso: spegni e riaccendi hotspot (o modalità aereo 10 secondi). Spesso aggancia una cella migliore."],
  ['PlayStation: controlla il NAT', "Impostazioni → Rete → Verifica connessione. NAT tipo 2 è l'ideale; tipo 3 con hotspot mobile è frequente e può dare problemi in party e matchmaking, non è colpa tua: dipende dall'operatore."],
  ['DNS PlayStation (opzionale, con cautela)', 'DNS manuale 1.1.1.1 / 1.0.0.1 può rendere più rapidi menu e matchmaking, ma NON abbassa il ping in partita. Se qualcosa non va, rimetti Automatico.'],
  ['Quando arriva la linea fissa', 'Collega la Play con cavo Ethernet al router: è il salto più grande, più di qualsiasi trucco. Wi-Fi solo se il cavo è impossibile.'],
];

const checks = store.get('checks', {});
function renderChecks() {
  const box = $('checklist');
  box.innerHTML = '';
  CHECKS.forEach((c, i) => {
    const label = document.createElement('label');
    label.className = 'check' + (checks[i] ? ' done' : '');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checks[i];
    input.addEventListener('change', () => { checks[i] = input.checked; store.set('checks', checks); renderChecks(); });
    const div = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = c[0];
    const span = document.createElement('span');
    span.textContent = c[1];
    div.append(b, span);
    label.append(input, div);
    box.append(label);
  });
  const done = CHECKS.filter((c, i) => checks[i]).length;
  $('checkProgress').textContent = `${done} di ${CHECKS.length} fatti`
    + (done === CHECKS.length ? ' — ora rifai il test ping e salvalo come DOPO 🎮' : '');
}
renderChecks();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).catch(() => {});
}
