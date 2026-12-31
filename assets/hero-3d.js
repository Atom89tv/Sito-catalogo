import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('pcCanvas');
const stageEl = document.querySelector('.pc-stage');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const journey = () => window.HeroJourney || { progress: 0, sceneCount: 5, activeIndex: 0 };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  renderer = null;
}

if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const scene3d = new THREE.Scene();
  scene3d.background = new THREE.Color(0x04060b);
  scene3d.fog = new THREE.FogExp2(0x04060b, 0.014);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140);

  /* ---------- Procedural Studio Environment Map (PMREM) ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04060b);
  const softbox = (w, h, color, intensity, x, y, z, rx, ry) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    envScene.add(m);
  };
  softbox(28, 6, 0xe0f2fe, 5.2, 0, 14, 4, Math.PI / 2, 0);        // Overhead crisp studio strip
  softbox(22, 5, 0x38bdf8, 4.4, -14, 9, -8, Math.PI / 3, 0.5);    // Cyan edge strip
  softbox(20, 4, 0xfacc15, 2.8, 16, 7, -10, Math.PI / 3, -0.5);   // Warm gold rim strip
  softbox(26, 5, 0xa78bfa, 2.6, 12, 8, 14, -Math.PI / 3, 0.25);   // Soft violet counter-rim
  softbox(40, 40, 0x060a14, 1.0, 0, -8, 0, -Math.PI / 2, 0);      // Dark obsidian floor reflection
  scene3d.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  /* ---------- Core Layout & Palette ---------- */
  const CORES = [
    { name: 'PDF Creator', code: 'CORE 01', sub: 'DOCUMENT ENGINE', pos: new THREE.Vector3(-13.2, 0, -4.4), color: 0x38bdf8, alt: 0xfacc15, hex: '#38bdf8', altHex: '#facc15', type: 'pdf' },
    { name: 'Voice to Text', code: 'CORE 02', sub: 'NEURAL DSP', pos: new THREE.Vector3(-5.0, 0, 5.2), color: 0xa78bfa, alt: 0xfb7185, hex: '#a78bfa', altHex: '#fb7185', type: 'voice' },
    { name: 'Budget Casa', code: 'CORE 03', sub: 'SECURE ENCLAVE', pos: new THREE.Vector3(3.2, 0, -4.8), color: 0x34d399, alt: 0xf59e0b, hex: '#34d399', altHex: '#f59e0b', type: 'budget' },
    { name: 'Lumì', code: 'CORE 04', sub: 'PIXEL MATRIX', pos: new THREE.Vector3(10.8, 0, 5.0), color: 0xf59e0b, alt: 0x38bdf8, hex: '#f59e0b', altHex: '#38bdf8', type: 'lumi' },
    { name: 'Ping Play', code: 'CORE 05', sub: 'RF TELEMETRY', pos: new THREE.Vector3(18.2, 0, -1.8), color: 0x39e6c3, alt: 0xb7f04a, hex: '#39e6c3', altHex: '#b7f04a', type: 'ping' },
    { name: 'Print Calculator', code: 'CORE 06', sub: 'FILAMENT COST ENGINE', pos: new THREE.Vector3(23.2, 0, 4.6), color: 0xe08a4c, alt: 0x22d3ee, hex: '#e08a4c', altHex: '#22d3ee', type: 'print' },
  ];

  /* ---------- Key / Rim Studio Lighting ---------- */
  scene3d.add(new THREE.HemisphereLight(0x8bb8ff, 0x090c14, 0.42));
  const key = new THREE.DirectionalLight(0xf1f5f9, 1.45);
  key.position.set(-14, 24, 16);
  scene3d.add(key);
  const rim = new THREE.DirectionalLight(0x38bdf8, 1.05);
  rim.position.set(18, 12, -16);
  scene3d.add(rim);
  const headLight = new THREE.PointLight(0x7dd3fc, 0, 14, 1.7);
  scene3d.add(headLight);

  /* ---------- Precision Silicon Lithography Textures ---------- */
  const DIE_W = 54;
  const DIE_D = 32;

  function toTexCoord(x, z, w, h) {
    return [(x / DIE_W + 0.5) * w, (z / DIE_D + 0.5) * h];
  }

  function makeDieTextures() {
    const W = 2048;
    const H = 1216;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');

    // Deep obsidian wafer base
    g.fillStyle = '#050811';
    g.fillRect(0, 0, W, H);

    // Subtle brushed wafer micro-grain
    for (let y = 0; y < H; y += 3) {
      g.fillStyle = y % 6 === 0 ? 'rgba(148,163,184,0.025)' : 'rgba(15,23,42,0.05)';
      g.fillRect(0, y, W, 1);
    }

    // Precision architectural SRAM / cache tile matrices
    const drawCacheBlock = (bx, by, bw, bh, cols, rows, accent) => {
      g.strokeStyle = 'rgba(148,163,184,0.14)';
      g.lineWidth = 2;
      g.strokeRect(bx, by, bw, bh);
      const cw = bw / cols;
      const ch = bh / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let k = 0; k < cols; k += 1) {
          const pad = 3;
          g.fillStyle = (r + k) % 3 === 0 ? 'rgba(30,41,59,0.52)' : 'rgba(15,23,42,0.55)';
          g.fillRect(bx + k * cw + pad, by + r * ch + pad, cw - pad * 2, ch - pad * 2);
          if ((r * 7 + k * 13) % 19 === 0) {
            g.fillStyle = accent;
            g.fillRect(bx + k * cw + pad, by + r * ch + pad, cw - pad * 2, 2);
          }
        }
      }
    };

    const blocks = [
      [80, 90, 260, 220, 8, 8, 'rgba(56,189,248,0.28)'],
      [80, 840, 320, 260, 10, 8, 'rgba(217,168,60,0.26)'],
      [620, 90, 380, 190, 12, 6, 'rgba(167,139,250,0.24)'],
      [1120, 910, 340, 210, 10, 6, 'rgba(52,211,153,0.25)'],
      [1610, 880, 350, 220, 10, 6, 'rgba(57,230,195,0.24)'],
      [1640, 90, 320, 200, 10, 6, 'rgba(245,158,11,0.24)'],
    ];
    blocks.forEach((b) => drawCacheBlock(...b));

    // Fine orthogonal die-wide grid
    g.strokeStyle = 'rgba(56,189,248,0.045)';
    g.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }

    // Ordered 45-degree multi-lane parallel copper/gold & cyan routing buses between cores
    const drawBus = (p0, p1, lanes, color) => {
      const [x0, y0] = toTexCoord(p0.x, p0.z, W, H);
      const [x1, y1] = toTexCoord(p1.x, p1.z, W, H);
      const midX = (x0 + x1) * 0.5;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const diag = Math.min(Math.abs(dx) * 0.35, Math.abs(dy) * 0.5);
      const sgnY = dy >= 0 ? 1 : -1;
      for (let i = 0; i < lanes; i += 1) {
        const off = (i - (lanes - 1) / 2) * 8;
        g.strokeStyle = color;
        g.lineWidth = i === Math.floor(lanes / 2) ? 2.4 : 1.3;
        g.beginPath();
        g.moveTo(x0, y0 + off);
        g.lineTo(midX - diag, y0 + off);
        g.lineTo(midX + diag, y1 + off);
        g.lineTo(x1, y1 + off);
        g.stroke();
      }
    };
    drawBus({ x: -25, z: -4.4 }, CORES[0].pos, 7, 'rgba(56,189,248,0.22)');
    drawBus(CORES[0].pos, CORES[1].pos, 7, 'rgba(217,168,60,0.20)');
    drawBus(CORES[1].pos, CORES[2].pos, 7, 'rgba(167,139,250,0.20)');
    drawBus(CORES[2].pos, CORES[3].pos, 7, 'rgba(52,211,153,0.20)');
    drawBus(CORES[3].pos, CORES[4].pos, 7, 'rgba(57,230,195,0.20)');
    drawBus(CORES[4].pos, CORES[5].pos, 7, 'rgba(224,138,76,0.22)');
    drawBus(CORES[5].pos, { x: 26.2, z: 4.6 }, 7, 'rgba(34,211,238,0.18)');

    // Fiducial crosshair marks around silicon die
    const drawFiducial = (fx, fy) => {
      g.strokeStyle = 'rgba(217,168,60,0.42)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(fx - 12, fy); g.lineTo(fx + 12, fy);
      g.moveTo(fx, fy - 12); g.lineTo(fx, fy + 12);
      g.stroke();
      g.beginPath(); g.arc(fx, fy, 6, 0, Math.PI * 2); g.stroke();
    };
    [[54, 54], [W - 54, 54], [54, H - 54], [W - 54, H - 54], [W / 2, 54], [W / 2, H - 54]].forEach(([x, y]) => drawFiducial(x, y));

    // Subtle micro-rings / pad zones beneath each Core
    CORES.forEach((core) => {
      const [cx, cy] = toTexCoord(core.pos.x, core.pos.z, W, H);
      const grad = g.createRadialGradient(cx, cy, 10, cx, cy, 150);
      grad.addColorStop(0, core.hex + '28');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cy, 150, 0, Math.PI * 2); g.fill();
      g.strokeStyle = core.hex + '44';
      g.lineWidth = 2;
      g.strokeRect(cx - 108, cy - 108, 216, 216);
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  /* ---------- Materials ---------- */
  const dieTex = makeDieTextures();
  const M = {
    wafer: new THREE.MeshStandardMaterial({ map: dieTex, roughness: 0.24, metalness: 0.78 }),
    substrate: new THREE.MeshStandardMaterial({ color: 0x090e1a, roughness: 0.42, metalness: 0.65 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0x1e2536, roughness: 0.28, metalness: 0.94 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc8d4e8, roughness: 0.16, metalness: 1.0 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.22, metalness: 1.0 }),
    cavity: new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 0.5, metalness: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x18253d,
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.68,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  };

  const world = new THREE.Group();
  scene3d.add(world);

  // Silicon Die Plate + Stepped Titanium Package Frame
  const wafer = new THREE.Mesh(new THREE.BoxGeometry(DIE_W, 0.24, DIE_D), M.wafer);
  wafer.position.set(0, -0.12, 0);
  world.add(wafer);

  const packageBase = new THREE.Mesh(new THREE.BoxGeometry(DIE_W + 4.4, 0.45, DIE_D + 4.4), M.substrate);
  packageBase.position.set(0, -0.46, 0);
  world.add(packageBase);

  // Perimeter titanium bezel rails
  const railGeoH = new THREE.BoxGeometry(DIE_W + 1.8, 0.38, 0.72);
  const railGeoV = new THREE.BoxGeometry(0.72, 0.38, DIE_D + 0.4);
  [[-DIE_D / 2 - 0.54], [DIE_D / 2 + 0.54]].forEach(([z]) => {
    const r = new THREE.Mesh(railGeoH, M.titanium);
    r.position.set(0, 0.04, z);
    world.add(r);
  });
  [[-DIE_W / 2 - 0.54], [DIE_W / 2 + 0.54]].forEach(([x]) => {
    const r = new THREE.Mesh(railGeoV, M.titanium);
    r.position.set(x, 0.04, 0);
    world.add(r);
  });

  // Instanced Gold Micro Bond Pads around all 4 package edges
  const padGeo = new THREE.BoxGeometry(0.28, 0.06, 0.58);
  const padsCount = 128;
  const padsMesh = new THREE.InstancedMesh(padGeo, M.gold, padsCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < 42; i += 1) {
    const x = -DIE_W / 2 + 1.2 + (i / 41) * (DIE_W - 2.4);
    dummy.position.set(x, 0.02, -DIE_D / 2 - 1.4); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    padsMesh.setMatrixAt(pIdx++, dummy.matrix);
    dummy.position.set(x, 0.02, DIE_D / 2 + 1.4); dummy.updateMatrix();
    padsMesh.setMatrixAt(pIdx++, dummy.matrix);
  }
  for (let i = 0; i < 22; i += 1) {
    const z = -DIE_D / 2 + 1.2 + (i / 21) * (DIE_D - 2.4);
    dummy.position.set(-DIE_W / 2 - 1.4, 0.02, z); dummy.rotation.set(0, Math.PI / 2, 0); dummy.updateMatrix();
    padsMesh.setMatrixAt(pIdx++, dummy.matrix);
    dummy.position.set(DIE_W / 2 + 1.4, 0.02, z); dummy.updateMatrix();
    padsMesh.setMatrixAt(pIdx++, dummy.matrix);
  }
  padsMesh.instanceMatrix.needsUpdate = true;
  world.add(padsMesh);

  /* ---------- Holographic Glass Emblem Texture Factory ---------- */
  function makeHoloTexture(core) {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    g.clearRect(0, 0, S, S);

    // Subtle glass frame + scanlines
    const bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, 'rgba(6,10,20,0.72)');
    bg.addColorStop(1, 'rgba(6,10,20,0.34)');
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(42, 68, S - 84, S - 136, 36);
    g.fill();

    g.strokeStyle = core.hex + 'aa';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(42, 68, S - 84, S - 136, 36);
    g.stroke();

    // Inner scanlines
    g.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 84; y < S - 84; y += 8) g.fillRect(58, y, S - 116, 2);

    // Corner ticks
    g.strokeStyle = core.altHex;
    g.lineWidth = 5;
    const tick = (x, y, dx, dy) => {
      g.beginPath(); g.moveTo(x, y + dy); g.lineTo(x, y); g.lineTo(x + dx, y); g.stroke();
    };
    tick(66, 92, 26, 26); tick(S - 66, 92, -26, 26);
    tick(66, S - 92, 26, -26); tick(S - 66, S - 92, -26, -26);

    // Header label
    g.fillStyle = core.hex;
    g.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText(`${core.code} // ${core.sub}`, S / 2, 134);

    // Vector emblem per core
    g.save();
    g.translate(S / 2, S / 2 + 12);
    g.shadowColor = core.hex;
    g.shadowBlur = 24;
    if (core.type === 'pdf') {
      g.fillStyle = core.hex + '33';
      g.strokeStyle = core.hex;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(-58, -78); g.lineTo(26, -78); g.lineTo(62, -42); g.lineTo(62, 78); g.lineTo(-58, 78); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = core.altHex;
      g.beginPath(); g.moveTo(26, -78); g.lineTo(62, -42); g.lineTo(26, -42); g.closePath(); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-34, -18); g.lineTo(34, -18); g.moveTo(-34, 14); g.lineTo(34, 14); g.moveTo(-34, 46); g.lineTo(8, 46); g.stroke();
      g.strokeStyle = core.altHex; g.lineWidth = 7;
      g.beginPath(); g.moveTo(-78, 0); g.lineTo(82, 0); g.stroke();
    } else if (core.type === 'voice') {
      g.strokeStyle = core.hex; g.lineWidth = 10; g.lineCap = 'round';
      const heights = [28, 56, 86, 64, 96, 52, 78, 42, 24];
      heights.forEach((h, i) => {
        const x = (i - 4) * 20;
        g.strokeStyle = i % 2 === 0 ? core.hex : core.altHex;
        g.beginPath(); g.moveTo(x, -h / 2); g.lineTo(x, h / 2); g.stroke();
      });
    } else if (core.type === 'budget') {
      g.strokeStyle = core.hex; g.lineWidth = 9;
      g.beginPath(); g.arc(0, 0, 74, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = core.altHex; g.lineWidth = 6;
      g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffffff'; g.font = '800 72px Inter, system-ui, sans-serif';
      g.textBaseline = 'middle'; g.fillText('€', 0, 4);
    } else if (core.type === 'lumi') {
      const pattern = [
        [0, 1, 0, 0, 0, 1, 0],
        [1, 1, 1, 0, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 0, 0, 0],
      ];
      const cell = 20;
      pattern.forEach((row, r) => row.forEach((v, k) => {
        if (!v) return;
        g.fillStyle = (r + k) % 2 === 0 ? core.hex : '#fde68a';
        g.beginPath();
        g.roundRect((k - 3.5) * cell + 2, (r - 3.5) * cell + 2, cell - 4, cell - 4, 4);
        g.fill();
      }));
    } else if (core.type === 'print') {
      // Filament spool + euro: copper flange, cyan wound filament
      g.strokeStyle = core.hex; g.lineWidth = 11;
      g.beginPath(); g.arc(-16, 0, 66, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = core.altHex; g.lineWidth = 7;
      [48, 36, 24].forEach((r) => { g.beginPath(); g.arc(-16, 0, r, 0, Math.PI * 2); g.stroke(); });
      g.fillStyle = core.altHex;
      g.beginPath(); g.arc(-16, 0, 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = core.altHex; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(38, -34); g.quadraticCurveTo(78, -18, 70, 22); g.quadraticCurveTo(66, 48, 92, 62); g.stroke();
      g.fillStyle = '#ffffff'; g.font = '800 54px Inter, system-ui, sans-serif';
      g.textBaseline = 'middle'; g.fillText('€', 58, 44);
    } else {
      // Ping Play signal bars
      [34, 58, 86, 114, 142].forEach((h, i) => {
        g.fillStyle = i >= 3 ? core.altHex : core.hex;
        g.beginPath();
        g.roundRect((i - 2) * 28 - 9, 64 - h, 18, h, 6);
        g.fill();
      });
      g.strokeStyle = core.hex + '99'; g.lineWidth = 4;
      g.beginPath(); g.arc(0, 0, 88, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    }
    g.restore();

    // Footer title
    g.fillStyle = '#f8fafc';
    g.font = '800 38px Inter, system-ui, sans-serif';
    g.fillText(core.name, S / 2, S - 104);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /* ---------- Build 6 Custom Architectural Cores ---------- */
  const coreNodes = [];
  const basePlateGeo = new THREE.BoxGeometry(5.6, 0.34, 5.6);
  const rimFrameGeo = (w, t) => [
    [w, t, -w / 2], [w, t, w / 2], [t, w, -w / 2], [t, w, w / 2],
  ];

  CORES.forEach((core, idx) => {
    const group = new THREE.Group();
    group.position.copy(core.pos);
    world.add(group);

    // Base titanium socket
    const base = new THREE.Mesh(basePlateGeo, M.titanium);
    base.position.set(0, 0.17, 0);
    group.add(base);

    // Cavity under elevated cap
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 4.4), M.cavity);
    cavity.position.set(0, 0.35, 0);
    group.add(cavity);

    // Perimeter glowing LED ring on base
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      emissive: core.color,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const altLedMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      emissive: core.alt,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    });
    rimFrameGeo(5.1, 0.08).forEach(([w, d, off], k) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(k < 2 ? w : d, 0.06, k < 2 ? d : w), ledMat);
      m.position.set(k < 2 ? 0 : off, 0.37, k < 2 ? off : 0);
      group.add(m);
    });

    // Gold corner interconnect pins (exposed as cap elevates!)
    const pinGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12);
    [[-2.05, -2.05], [2.05, -2.05], [-2.05, 2.05], [2.05, 2.05]].forEach(([px, pz]) => {
      const pin = new THREE.Mesh(pinGeo, M.gold);
      pin.position.set(px, 0.56, pz);
      group.add(pin);
    });

    // Under-core active point light
    const light = new THREE.PointLight(core.color, 1.8, 12, 1.6);
    light.position.set(0, 1.8, 0);
    group.add(light);

    // Elevated Cap Group (moves smoothly +0.42 Y when energized!)
    const cap = new THREE.Group();
    cap.position.set(0, 0.58, 0);
    group.add(cap);

    const anim = {};

    if (core.type === 'pdf') {
      // Tiered silicon plinth + smoked quartz optical slab + sweeping gold laser bar
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 4.2), M.titanium);
      cap.add(plinth);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 3.8), M.glass);
      slab.position.set(0, 0.28, 0);
      cap.add(slab);
      for (let i = -2; i <= 2; i += 1) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 0.14), M.chrome);
        line.position.set(0, 0.18, i * 0.55);
        cap.add(line);
      }
      const laser = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.07, 0.12), altLedMat);
      laser.position.set(0, 0.44, 0);
      cap.add(laser);
      anim.laser = laser;
    } else if (core.type === 'voice') {
      // Neural DSP: circular metallic base + 20 oscillating vertical harmonic acoustic bars
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.24, 48), M.titanium);
      cap.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.055, 16, 64), ledMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.16;
      cap.add(ring);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.92, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
      dome.position.y = 0.14;
      cap.add(dome);
      const bars = [];
      for (let i = 0; i < 20; i += 1) {
        const ang = (i / 20) * Math.PI * 2;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), i % 3 === 0 ? altLedMat : ledMat);
        bar.position.set(Math.cos(ang) * 1.48, 0.55, Math.sin(ang) * 1.48);
        cap.add(bar);
        bars.push(bar);
      }
      anim.bars = bars;
    } else if (core.type === 'budget') {
      // Secure Enclave Vault: octagonal titanium block + counter-rotating precision gold rings
      const oct = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.34, 8), M.titanium);
      cap.add(oct);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), ledMat);
      crystal.position.y = 0.62;
      cap.add(crystal);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 16, 64), M.gold);
      ringA.position.y = 0.62;
      cap.add(ringA);
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.038, 16, 64), M.chrome);
      ringB.position.y = 0.62;
      ringB.rotation.x = Math.PI / 2;
      cap.add(ringB);
      anim.ringA = ringA;
      anim.ringB = ringB;
      anim.crystal = crystal;
    } else if (core.type === 'lumi') {
      // Pixel Matrix Engine: 7x7 crystal micro-LED grid beneath smoked glass
      const tray = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 4.2), M.titanium);
      cap.add(tray);
      const cover = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 3.8), M.glass);
      cover.position.y = 0.36;
      cap.add(cover);
      const heart = [
        [0, 1, 0, 0, 0, 1, 0],
        [1, 1, 1, 0, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 0, 0, 0],
      ];
      const cellGeo = new THREE.BoxGeometry(0.36, 0.16, 0.36);
      const cells = [];
      for (let r = 0; r < 7; r += 1) {
        for (let k = 0; k < 7; k += 1) {
          const isLit = heart[r][k] === 1;
          const m = new THREE.Mesh(cellGeo, isLit ? (r % 2 === 0 ? ledMat : altLedMat) : M.cavity);
          m.position.set((k - 3) * 0.48, 0.2, (r - 3) * 0.48);
          cap.add(m);
          if (isLit) cells.push(m);
        }
      }
      anim.cells = cells;
    } else if (core.type === 'print') {
      // Filament Cost Engine: detailed spool, copper flanges, cyan wound filament
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, 0.24, 48), M.titanium);
      cap.add(disc);
      const spool = new THREE.Group();
      spool.position.y = 0.18;
      cap.add(spool);
      const copperMat = new THREE.MeshStandardMaterial({ color: 0x8a4b24, emissive: core.color, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.32 });
      [0.12, 1.28].forEach((y) => {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.16, 56), copperMat);
        flange.position.y = y;
        spool.add(flange);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.045, 12, 72), ledMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = y;
        spool.add(rim);
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 20), M.cavity);
          hole.position.set(Math.cos(a) * 1.02, y, Math.sin(a) * 1.02);
          spool.add(hole);
        }
      });
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.24, 40), M.chrome);
      hub.position.y = 0.7;
      spool.add(hub);
      for (let i = 0; i < 9; i += 1) {
        const wind = new THREE.Mesh(new THREE.TorusGeometry(1.18 - (i % 3) * 0.05, 0.075, 12, 72), i % 3 === 0 ? ledMat : altLedMat);
        wind.rotation.x = Math.PI / 2;
        wind.position.y = 0.3 + i * 0.1;
        spool.add(wind);
      }
      const strand = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.055, 0.055), altLedMat);
      strand.position.set(1.85, 1.02, 0.55);
      strand.rotation.z = -0.32;
      strand.rotation.y = -0.45;
      cap.add(strand);
      const euroRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 12, 48), M.gold);
      euroRing.position.set(1.55, 0.52, -1.25);
      euroRing.rotation.x = Math.PI / 2.6;
      cap.add(euroRing);
      anim.spool = spool;
      anim.strand = strand;
    } else {
      // Ping Play RF Telemetry: concentric waveguide rings + 5 ascending signal bars + radar arm
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, 0.24, 48), M.titanium);
      cap.add(disc);
      [1.0, 1.55, 2.08].forEach((rad, k) => {
        const rg = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.04, 12, 64), k === 2 ? M.chrome : ledMat);
        rg.rotation.x = Math.PI / 2;
        rg.position.y = 0.16;
        cap.add(rg);
      });
      const pillars = [];
      [0.45, 0.72, 1.0, 1.32, 1.65].forEach((h, i) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), i >= 3 ? altLedMat : ledMat);
        pil.position.set((i - 2) * 0.52, 0.15 + h / 2, 0);
        cap.add(pil);
        pillars.push(pil);
      });
      const sweep = new THREE.Group();
      sweep.position.y = 0.22;
      const needle = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.04, 0.07), altLedMat);
      needle.position.x = 0.97;
      sweep.add(needle);
      cap.add(sweep);
      anim.pillars = pillars;
      anim.sweep = sweep;
    }

    // Floating Holographic Glass Emblem Plaque
    const holoMat = new THREE.MeshBasicMaterial({
      map: makeHoloTexture(core),
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const holo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), holoMat);
    holo.position.set(0, 3.05, 0);
    group.add(holo);

    coreNodes.push({ core, group, cap, ledMat, altLedMat, light, holo, holoMat, anim, lift: 0, energy: idx === 0 ? 1 : 0 });
  });

  /* ---------- Multi-Lane Photon Data Bus ---------- */
  const busPoints = [
    new THREE.Vector3(-25.0, 0.16, -4.4),
    new THREE.Vector3(-19.0, 0.16, -4.4),
    new THREE.Vector3(-13.2, 0.16, -4.4),
    new THREE.Vector3(-9.2, 0.16, 0.5),
    new THREE.Vector3(-5.0, 0.16, 5.2),
    new THREE.Vector3(-1.0, 0.16, 0.2),
    new THREE.Vector3(3.2, 0.16, -4.8),
    new THREE.Vector3(7.0, 0.16, 0.2),
    new THREE.Vector3(10.8, 0.16, 5.0),
    new THREE.Vector3(14.5, 0.16, 1.6),
    new THREE.Vector3(18.2, 0.16, -1.8),
    new THREE.Vector3(20.8, 0.16, 1.4),
    new THREE.Vector3(23.2, 0.16, 4.6),
    new THREE.Vector3(26.0, 0.16, 4.6),
  ];
  const busCurve = new THREE.CatmullRomCurve3(busPoints, false, 'centripetal');

  const laneOffsets = [-0.62, -0.31, 0, 0.31, 0.62];
  const busUniforms = {
    uP: { value: 0 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(CORES[0].color) },
  };
  const busMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: busUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uP;
      uniform float uTime;
      uniform vec3 uColor;
      void main() {
        if (vUv.x > uP) discard;
        float head = smoothstep(0.055, 0.0, uP - vUv.x);
        float packets = smoothstep(0.45, 0.98, sin(vUv.x * 160.0 - uTime * 7.5));
        float base = 0.52 + 0.58 * packets;
        vec3 col = mix(uColor, vec3(0.95, 0.99, 1.0), head * 0.9 + packets * 0.25);
        float alpha = base + head * 1.45;
        gl_FragColor = vec4(col * alpha, alpha);
      }`,
  });
  const bedMat = new THREE.MeshStandardMaterial({
    color: 0x0b1222,
    roughness: 0.35,
    metalness: 0.85,
    emissive: 0x111a2e,
    emissiveIntensity: 0.45,
  });

  function makeOffsetCurve(offset) {
    const samples = 140;
    const pts = [];
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();
    for (let i = 0; i <= samples; i += 1) {
      const f = i / samples;
      busCurve.getPointAt(f, pt);
      busCurve.getTangentAt(f, tan);
      tan.y = 0;
      if (tan.lengthSq() < 0.0001) tan.set(1, 0, 0);
      tan.normalize();
      side.set(-tan.z, 0, tan.x);
      pts.push(pt.clone().addScaledVector(side, offset));
    }
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  }

  laneOffsets.forEach((off, idx) => {
    const c = makeOffsetCurve(off);
    const radius = idx === 2 ? 0.088 : 0.046;
    const bed = new THREE.Mesh(new THREE.TubeGeometry(c, 220, radius * 1.4, 6, false), bedMat);
    world.add(bed);
    const glow = new THREE.Mesh(new THREE.TubeGeometry(c, 260, radius * 1.2, 6, false), busMat);
    world.add(glow);
  });

  /* ---------- Soft Procedural Glow Sprite at Photon Head (Optical Bloom Feel) ---------- */
  function makeGlowSpriteTex() {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.2, 'rgba(180,235,255,0.85)');
    gr.addColorStop(0.55, 'rgba(56,189,248,0.22)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const headSpriteMat = new THREE.SpriteMaterial({
    map: makeGlowSpriteTex(),
    color: CORES[0].color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headSprite = new THREE.Sprite(headSpriteMat);
  headSprite.scale.set(3.2, 3.2, 1);
  scene3d.add(headSprite);

  /* ---------- Subtle Silicon Air Dust ---------- */
  const dustCount = 260;
  const dustGeo = new THREE.BufferGeometry();
  const dp = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    dp[i * 3] = (Math.random() - 0.5) * 56;
    dp[i * 3 + 1] = 0.6 + Math.random() * 10;
    dp[i * 3 + 2] = (Math.random() - 0.5) * 32;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.06, transparent: true, opacity: 0.36, depthWrite: false })
  );
  scene3d.add(dust);

  /* ---------- Compute Exact Curve Fractions for Each Core ---------- */
  const stopFractions = [];
  {
    let last = 0;
    const tmp = new THREE.Vector3();
    for (const core of CORES) {
      let best = last;
      let bd = Infinity;
      for (let i = 0; i <= 1000; i += 1) {
        const f = i / 1000;
        if (f < last) continue;
        busCurve.getPointAt(f, tmp);
        const d = tmp.distanceToSquared(core.pos);
        if (d < bd) { bd = d; best = f; }
      }
      stopFractions.push(best);
      last = best;
    }
  }

  const smooth = (x) => {
    x = THREE.MathUtils.clamp(x, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  };

  function timeline(p, n) {
    const phases = n + 1;
    const seg = THREE.MathUtils.clamp(p, 0, 1) * phases;
    const phase = Math.min(phases - 1, Math.floor(seg));
    const local = THREE.MathUtils.clamp(seg - phase, 0, 1);
    const frac = (i) => stopFractions[i % stopFractions.length];
    if (phase < n) {
      const from = phase === 0 ? 0 : frac(phase - 1);
      const to = frac(phase);
      if (local < 0.62) return { travel: THREE.MathUtils.lerp(from, to, smooth(local / 0.62)), phase, local, dwell: 0, stop: phase };
      return { travel: to, phase, local, dwell: (local - 0.62) / 0.38, stop: phase };
    }
    const from = frac(n - 1);
    if (local < 0.72) return { travel: THREE.MathUtils.lerp(from, 1, smooth(local / 0.72)), phase, local, dwell: 0, stop: n - 1 };
    return { travel: 1, phase, local, dwell: (local - 0.72) / 0.28, stop: n - 1 };
  }

  const _head = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _orbit = new THREE.Vector3();
  const _aim = new THREE.Vector3();
  const _targetAccent = new THREE.Color(CORES[0].color);
  const _camRight = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  function poseAt(p, out) {
    const n = journey().sceneCount || CORES.length;
    const tl = timeline(p, n);
    const travel = Math.min(tl.travel, 0.999);
    busCurve.getPointAt(travel, _head);
    busCurve.getTangentAt(travel, _tan);
    _tan.y = 0;
    if (_tan.lengthSq() < 0.001) _tan.set(1, 0, 0);
    _tan.normalize();
    _side.set(-_tan.z, 0, _tan.x);

    const isMobile = (canvas.clientWidth || innerWidth) < 760;
    const outroW = tl.phase === n ? smooth(tl.local) : 0;

    // Traveling macro camera low above the silicon highway
    out.cam.copy(_head)
      .addScaledVector(_tan, -(6.8 + outroW * 12))
      .addScaledVector(_side, isMobile ? 3.2 : 4.2);
    out.cam.y = 4.4 + outroW * 11.5;
    out.at.copy(_head).add(new THREE.Vector3(0, 1.0, 0));

    // Dwell orbit around the energized Core
    const approach = tl.phase < n ? (tl.dwell > 0 ? 1 : smooth(THREE.MathUtils.clamp((tl.local - 0.35) / 0.27, 0, 1))) : 0;
    if (approach > 0) {
      const corePos = CORES[tl.stop % CORES.length].pos;
      const sweep = (smooth(tl.dwell) - 0.5) * 0.65;
      const baseAng = tl.stop % 2 === 0 ? 1.15 : 1.98;
      const ang = baseAng + sweep;
      const radius = isMobile ? 12.2 : 13.6;
      _orbit.set(corePos.x + Math.cos(ang) * radius, isMobile ? 6.6 : 6.8, corePos.z + Math.sin(ang) * radius);
      out.cam.lerp(_orbit, approach);
      _aim.set(corePos.x, isMobile ? 1.1 : 2.15, corePos.z);
      out.at.lerp(_aim, approach);
    } else if (outroW > 0) {
      _orbit.set(2.5, 22.0, 32.0);
      out.cam.lerp(_orbit, outroW);
      _aim.set(2.0, 0.2, 0.0);
      out.at.lerp(_aim, outroW);
    }

    // Shift lookAt slightly left on desktop so the active Core sits cleanly right of the hero typography
    if (!isMobile) {
      const viewDir = _aim.subVectors(out.at, out.cam).normalize();
      _camRight.crossVectors(viewDir, _up).normalize();
      out.at.addScaledVector(_camRight, -1.85 * (1 - outroW * 0.85));
    }

    return tl;
  }

  const pose = { cam: new THREE.Vector3(), at: new THREE.Vector3() };
  poseAt(0, pose);
  const camPos = pose.cam.clone();
  const camAt = pose.at.clone();

  function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 760 ? 48 : 35;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const clock = new THREE.Clock();
  let lastFrameT = clock.getElapsedTime();
  function frame() {
    requestAnimationFrame(frame);
    const t = clock.getElapsedTime();
    const dt = Math.min(0.1, Math.max(0.001, t - lastFrameT));
    lastFrameT = t;
    const camK = reduced ? 1 : (1 - Math.exp(-dt * 5.8));
    const atK = reduced ? 1 : (1 - Math.exp(-dt * 7.2));
    const fxK = reduced ? 1 : (1 - Math.exp(-dt * 6.5));

    const p = journey().progress || 0;
    const tl = poseAt(p, pose);
    const activeIdx = tl.stop % coreNodes.length;

    camPos.lerp(pose.cam, camK);
    camAt.lerp(pose.at, atK);
    camera.position.copy(camPos);
    camera.lookAt(camAt);

    // Update Photon Data Bus & glowing head sprite
    busUniforms.uP.value = tl.travel;
    busUniforms.uTime.value = t;
    _targetAccent.setHex(CORES[activeIdx].color);
    busUniforms.uColor.value.lerp(_targetAccent, fxK);

    busCurve.getPointAt(Math.min(tl.travel, 0.999), _head);
    headLight.position.set(_head.x, _head.y + 0.9, _head.z);
    headLight.color.copy(busUniforms.uColor.value);
    headLight.intensity = tl.travel > 0 && tl.travel < 1 ? 26 : 12;

    headSprite.position.set(_head.x, _head.y + 0.25, _head.z);
    headSpriteMat.color.copy(busUniforms.uColor.value);
    const pulseScale = 2.6 + Math.sin(t * 6.0) * 0.45;
    headSprite.scale.set(pulseScale, pulseScale, 1);

    // Animate all 6 Cores (elevation, LED energy, holographic plaque billboard, custom sub-animations)
    coreNodes.forEach((node, i) => {
      const visited = i < activeIdx;
      const isCurrent = i === activeIdx;
      const targetEnergy = isCurrent ? 1 : visited ? 0.42 : 0.14;
      node.energy += (targetEnergy - node.energy) * fxK;
      node.lift += ((isCurrent ? 0.42 : 0) - node.lift) * fxK;

      node.cap.position.y = 0.58 + node.lift;
      node.ledMat.emissiveIntensity = 0.25 + node.energy * 1.95;
      node.altLedMat.emissiveIntensity = 0.3 + node.energy * 2.1;
      node.light.intensity = 0.6 + node.energy * 8.5;

      // Holographic glass plaque gently floats and faces camera when energized
      const holoBase = node.core.type === 'budget' ? 3.45 : 2.95;
      node.holo.position.y = holoBase + node.lift * 0.55 + Math.sin(t * 1.6 + i) * 0.06;
      node.holo.quaternion.copy(camera.quaternion);
      const targetOp = isCurrent ? 0.94 : visited ? 0.18 : 0.06;
      node.holoMat.opacity += (targetOp - node.holoMat.opacity) * fxK;

      // Bespoke per-core motion
      if (node.anim.laser) {
        node.anim.laser.position.z = Math.sin(t * 2.2) * 1.45;
      }
      if (node.anim.bars) {
        node.anim.bars.forEach((b, bi) => {
          const s = 0.35 + (0.65 + 0.35 * Math.sin(t * 4.2 + bi * 0.55)) * (0.4 + node.energy * 0.75);
          b.scale.y = s;
          b.position.y = 0.14 + 0.425 * s;
        });
      }
      if (node.anim.ringA) {
        node.anim.ringA.rotation.y = t * (0.65 + node.energy * 0.5);
        node.anim.ringA.rotation.x = Math.sin(t * 0.8) * 0.28;
        node.anim.ringB.rotation.z = -t * (0.85 + node.energy * 0.6);
        node.anim.crystal.rotation.y = t * 1.1;
      }
      if (node.anim.cells) {
        node.anim.cells.forEach((c, ci) => {
          c.position.y = 0.2 + Math.sin(t * 3.0 + ci * 0.4) * 0.03 * node.energy;
        });
      }
      if (node.anim.spool) {
        node.anim.spool.rotation.y = t * (0.35 + node.energy * 0.9);
        if (node.anim.strand) node.anim.strand.position.y = 1.02 + Math.sin(t * 2.4) * 0.05 * node.energy;
      }
      if (node.anim.sweep) {
        node.anim.sweep.rotation.y = -t * 1.85;
        node.anim.pillars.forEach((pMesh, pi) => {
          pMesh.scale.y = 0.72 + 0.28 * Math.sin(t * 3.5 - pi * 0.65);
        });
      }
    });

    dust.rotation.y = t * 0.008;
    renderer.render(scene3d, camera);

    if (!canvas.classList.contains('on')) {
      canvas.classList.add('on');
      if (stageEl) stageEl.classList.add('has-3d');
    }
  }
  frame();
} else {
  canvas.classList.remove('on');
}
