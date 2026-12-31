'use strict';

/* PDF Creator perspective crop — pure JS, no external libraries. */
(function (global) {
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function solveLinearSystem(matrix, vector) {
    const n = vector.length;
    const rows = matrix.map((row, i) => [...row, vector[i]]);
    for (let col = 0; col < n; col += 1) {
      let pivot = col;
      for (let row = col + 1; row < n; row += 1) {
        if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
      }
      if (Math.abs(rows[pivot][col]) < 1e-10) throw new Error('Angoli non validi: quadrilatero degenere.');
      [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
      const divisor = rows[col][col];
      for (let j = col; j <= n; j += 1) rows[col][j] /= divisor;
      for (let row = 0; row < n; row += 1) {
        if (row === col) continue;
        const factor = rows[row][col];
        for (let j = col; j <= n; j += 1) rows[row][j] -= factor * rows[col][j];
      }
    }
    return rows.map((row) => row[n]);
  }

  // Homography mapping destination rectangle -> source quad, for inverse sampling.
  function homographyFromRectToQuad(width, height, quad) {
    const src = [
      { x: 0, y: 0 }, { x: width - 1, y: 0 },
      { x: width - 1, y: height - 1 }, { x: 0, y: height - 1 },
    ];
    const matrix = [];
    const vector = [];
    src.forEach((point, i) => {
      const target = quad[i];
      matrix.push([point.x, point.y, 1, 0, 0, 0, -target.x * point.x, -target.x * point.y]);
      vector.push(target.x);
      matrix.push([0, 0, 0, point.x, point.y, 1, -target.y * point.x, -target.y * point.y]);
      vector.push(target.y);
    });
    const h = solveLinearSystem(matrix, vector);
    return [...h, 1];
  }

  function outputSize(quad, maxDimension = 1800) {
    let width = Math.round(Math.max(distance(quad[0], quad[1]), distance(quad[3], quad[2])));
    let height = Math.round(Math.max(distance(quad[0], quad[3]), distance(quad[1], quad[2])));
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    width = Math.max(2, Math.round(width * scale));
    height = Math.max(2, Math.round(height * scale));
    return { width, height };
  }

  function sampleBilinear(data, width, height, x, y, out, offset) {
    const x0 = clamp(Math.floor(x), 0, width - 1);
    const y0 = clamp(Math.floor(y), 0, height - 1);
    const x1 = Math.min(width - 1, x0 + 1);
    const y1 = Math.min(height - 1, y0 + 1);
    const fx = clamp(x - x0, 0, 1);
    const fy = clamp(y - y0, 0, 1);
    for (let channel = 0; channel < 4; channel += 1) {
      const top = data[(y0 * width + x0) * 4 + channel] * (1 - fx) + data[(y0 * width + x1) * 4 + channel] * fx;
      const bottom = data[(y1 * width + x0) * 4 + channel] * (1 - fx) + data[(y1 * width + x1) * 4 + channel] * fx;
      out[offset + channel] = top * (1 - fy) + bottom * fy;
    }
  }

  async function warpImageData(source, quad, options = {}) {
    const maxDimension = options.maxDimension || 1800;
    const { width, height } = outputSize(quad, maxDimension);
    const h = homographyFromRectToQuad(width, height, quad);
    const output = new Uint8ClampedArray(width * height * 4);
    const chunkRows = options.chunkRows || 80;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const denominator = h[6] * x + h[7] * y + h[8];
        const sourceX = (h[0] * x + h[1] * y + h[2]) / denominator;
        const sourceY = (h[3] * x + h[4] * y + h[5]) / denominator;
        sampleBilinear(source.data, source.width, source.height, sourceX, sourceY, output, (y * width + x) * 4);
      }
      if (options.onProgress && y % chunkRows === 0) options.onProgress(y / height);
      if (options.yield !== false && y > 0 && y % chunkRows === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (options.onProgress) options.onProgress(1);
    return { data: output, width, height };
  }

  async function blobToImageData(blob, maxDimension = 2400) {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  async function warpBlobToJpeg(blob, quadNormalized, options = {}) {
    const source = await blobToImageData(blob, options.maxSourceDimension || 2400);
    const quad = quadNormalized.map((point) => ({
      x: clamp(point.x, 0, 1) * (source.width - 1),
      y: clamp(point.y, 0, 1) * (source.height - 1),
    }));
    const warped = await warpImageData(source, quad, options);
    const canvas = document.createElement('canvas');
    canvas.width = warped.width;
    canvas.height = warped.height;
    canvas.getContext('2d').putImageData(new ImageData(warped.data, warped.width, warped.height), 0, 0);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', options.quality || 0.9));
    if (!jpeg) throw new Error('Impossibile creare JPEG ritagliato.');
    return jpeg;
  }

  function defaultQuad() {
    return [
      { x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 },
    ];
  }

  function createPerspectiveCrop(options) {
    const { container, imageUrl, onApply, onCancel } = options;
    let quad = (options.initialQuad || defaultQuad()).map((point) => ({ ...point }));
    const history = [];
    const wrapper = document.createElement('div');
    wrapper.className = 'pcrop';
    wrapper.innerHTML = `
      <div class="pcrop__stage">
        <img class="pcrop__image" alt="Foto da raddrizzare" draggable="false">
        <svg class="pcrop__overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon class="pcrop__polygon"></polygon>
        </svg>
        ${quad.map((_, i) => `<button type="button" class="pcrop__handle" data-index="${i}" aria-label="Angolo ${i + 1}"></button>`).join('')}<div class="pcrop__loupe" aria-hidden="true"><span></span></div>
      </div>
      <p class="pcrop__status" aria-live="polite">Trascina i quattro angoli sui bordi del documento.</p>
      <div class="pcrop__actions">
        <button type="button" data-action="undo">Annulla spostamento</button>
        <button type="button" data-action="reset">Ripristina angoli</button>
        <button type="button" data-action="cancel">Annulla</button>
        <button type="button" data-action="apply" class="pcrop__primary">Applica ritaglio</button>
      </div>`;
    container.replaceChildren(wrapper);
    const stage = wrapper.querySelector('.pcrop__stage');
    const image = wrapper.querySelector('.pcrop__image');
    const polygon = wrapper.querySelector('.pcrop__polygon');
    const status = wrapper.querySelector('.pcrop__status');
    const handles = [...wrapper.querySelectorAll('.pcrop__handle')];
    const loupe = wrapper.querySelector('.pcrop__loupe');
    image.src = imageUrl;

    function render() {
      polygon.setAttribute('points', quad.map((p) => `${p.x * 100},${p.y * 100}`).join(' '));
      handles.forEach((handle, i) => {
        handle.style.left = `${quad[i].x * 100}%`;
        handle.style.top = `${quad[i].y * 100}%`;
      });
    }

    function pushHistory() {
      history.push(quad.map((point) => ({ ...point })));
      if (history.length > 30) history.shift();
    }

    handles.forEach((handle) => {
      handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        pushHistory();
        handle.setPointerCapture(event.pointerId);
        const index = Number(handle.dataset.index);
        const move = (moveEvent) => {
          const rect = stage.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          quad[index] = {
            x: clamp((moveEvent.clientX - rect.left) / rect.width, 0, 1),
            y: clamp((moveEvent.clientY - rect.top) / rect.height, 0, 1),
          };
          render();
          const zoom = 2.6;
          const size = 132;
          loupe.style.display = 'block';
          loupe.style.left = `${clamp(quad[index].x * rect.width, size / 2 + 4, rect.width - size / 2 - 4)}px`;
          loupe.style.top = `${quad[index].y * rect.height > size + 24 ? quad[index].y * rect.height - size - 28 : quad[index].y * rect.height + 36}px`;
          loupe.style.backgroundImage = `url(${imageUrl})`;
          loupe.style.backgroundSize = `${rect.width * zoom}px ${rect.height * zoom}px`;
          loupe.style.backgroundPosition = `${size / 2 - quad[index].x * rect.width * zoom}px ${size / 2 - quad[index].y * rect.height * zoom}px`;
        };
        move(event);
        const up = () => {
          loupe.style.display = 'none';
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', up);
          handle.removeEventListener('pointercancel', up);
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
      });
    });

    wrapper.addEventListener('click', async (event) => {
      const action = event.target.dataset?.action;
      if (!action) return;
      if (action === 'undo' && history.length) { quad = history.pop(); render(); }
      if (action === 'reset') { pushHistory(); quad = defaultQuad(); render(); }
      if (action === 'cancel' && onCancel) onCancel();
      if (action === 'apply' && onApply) {
        status.textContent = 'Raddrizzamento in corso…';
        try {
          await onApply(quad.map((point) => ({ ...point })), (progress) => {
            status.textContent = `Raddrizzamento ${Math.round(progress * 100)}%`;
          });
          status.textContent = 'Ritaglio applicato. Originale conservato.';
        } catch (error) {
          status.textContent = error.message;
        }
      }
    });

    render();
    return {
      getQuad: () => quad.map((point) => ({ ...point })),
      setQuad(next) { pushHistory(); quad = next.map((point) => ({ ...point })); render(); },
      destroy() { container.replaceChildren(); },
    };
  }

  const api = { createPerspectiveCrop, warpBlobToJpeg, warpImageData, homographyFromRectToQuad, outputSize, defaultQuad };
  global.FoglioProntoPerspectiveCrop = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
