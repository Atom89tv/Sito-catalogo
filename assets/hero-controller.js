(function(){
  var sec = document.getElementById('pcScroll');
  var title = document.getElementById('pcTitle');
  var sub = document.getElementById('pcSub');
  var bar = document.querySelector('.pc-progress');
  var cta = document.getElementById('pcCta');
  var hint = document.querySelector('.pc-hint');
  var appCta = document.getElementById('pcAppCta');
  var appLink = document.getElementById('pcAppLink');
  var chipTag = document.getElementById('pcChipTag');
  var dock = document.getElementById('pcDock');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CORES = [
    { short: '01 PDF', tag: 'CORE 01 // DOCUMENT ENGINE', accent: '#38bdf8' },
    { short: '02 Voice', tag: 'CORE 02 // NEURAL DSP', accent: '#a78bfa' },
    { short: '03 Budget', tag: 'CORE 03 // SECURE ENCLAVE', accent: '#34d399' },
    { short: '04 Lumì', tag: 'CORE 04 // PIXEL MATRIX', accent: '#f59e0b' },
    { short: '05 Ping', tag: 'CORE 05 // RF TELEMETRY', accent: '#39e6c3' },
    { short: '06 Print', tag: 'CORE 06 // FILAMENT COST ENGINE', accent: '#e08a4c' },
  ];

  var scenes = [
    ['PDF Creator.', 'Fotografa o importa documenti, sistema pagine e angoli, poi crea e condividi un PDF A4.', 'app/foglio-pronto/'],
    ['Voice to Text.', 'Registra una nota vocale e trasformala in testo ordinato con etichette, pronto da cercare e condividere.', null],
    ['Budget Casa.', 'Segna entrate, spese e bollette, controlla quanto resta e metti da parte soldi nel salvadanaio.', 'app/quanto-resta/'],
    ['Lumì.', 'Gioco virtual pet pixel art: scegli un animaletto e nutrilo, fallo giocare, lavalo e mettilo a dormire.', 'app/pocket-pet/'],
    ['Ping Play.', "Giocchi con l'hotspot del telefono? Misura ping reale, download e upload in casa e ottimizza la PlayStation.", 'app/ping-play/'],
    ['Print Calculator.', 'Sai quanto costa davvero una stampa: importa il file slicerato Bambu Studio e stima costo e prezzo di vendita.', 'app/print-calculator/'],
  ];

  var current = 0;
  var shown = -1;
  var lastEmit = 0;
  var lastP = 0;
  var lastT = performance.now();
  var vel = 0;
  var dockBtns = [];

  window.HeroJourney = { progress: 0, sceneCount: scenes.length, version: 'v27', activeIndex: 0 };

  function setHeight() {
    sec.style.height = reduced ? '100svh' : ((scenes.length + 1) * 165) + 'svh';
    window.HeroJourney.sceneCount = scenes.length;
  }

  function rawProgress() {
    var r = sec.getBoundingClientRect();
    var span = Math.max(1, sec.offsetHeight - window.innerHeight);
    return Math.min(1, Math.max(0, -r.top / span));
  }

  function scrollToCore(idx) {
    if (reduced) {
      apply((idx + 0.84) / (scenes.length + 1));
      return;
    }
    var span = Math.max(1, sec.offsetHeight - window.innerHeight);
    var secTop = sec.getBoundingClientRect().top + window.scrollY;
    var targetP = (idx + 0.84) / (scenes.length + 1);
    window.scrollTo({ top: secTop + span * targetP, behavior: 'smooth' });
  }

  function buildDock() {
    if (!dock) return;
    dock.replaceChildren();
    dockBtns = scenes.map(function (s, idx) {
      var meta = CORES[idx % CORES.length];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pc-dock__btn';
      b.style.setProperty('--btn-accent', meta.accent);
      b.setAttribute('aria-label', 'Vai a ' + s[0].replace(/\.$/, ''));
      var dot = document.createElement('i');
      dot.setAttribute('aria-hidden', 'true');
      var txt = document.createElement('span');
      txt.textContent = meta.short;
      b.append(dot, txt);
      b.addEventListener('click', function () { scrollToCore(idx); });
      dock.append(b);
      return b;
    });
  }

  function updateDock(idx) {
    dockBtns.forEach(function (b, i) {
      var active = i === idx;
      b.classList.toggle('is-active', active);
      if (active) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }

  function apply(p) {
    window.HeroJourney.progress = p;
    if (bar) bar.style.transform = 'scaleX(' + p + ')';
    var phase = p * (scenes.length + 1);
    var idx = Math.min(scenes.length - 1, Math.max(0, Math.floor(phase)));
    window.HeroJourney.activeIndex = idx;

    if (idx !== shown) {
      var firstShown = shown < 0;
      shown = idx;
      if (!firstShown) {
        window.dispatchEvent(new CustomEvent('hero-scene', { detail: { index: idx } }));
      }
      var meta = CORES[idx % CORES.length];
      sec.style.setProperty('--core-accent', meta.accent);
      if (chipTag) {
        var spanEl = chipTag.querySelector('span');
        if (spanEl) spanEl.textContent = meta.tag;
      }
      title.textContent = scenes[idx][0];
      sub.textContent = scenes[idx][1];
      updateDock(idx);

      if (appLink) {
        var url = scenes[idx][2];
        if (url) {
          appLink.href = url;
          appLink.textContent = 'Apri app';
          appLink.removeAttribute('aria-disabled');
          appLink.classList.remove('is-disabled');
        } else {
          appLink.removeAttribute('href');
          appLink.textContent = 'In preparazione';
          appLink.setAttribute('aria-disabled', 'true');
          appLink.classList.add('is-disabled');
        }
      }
    }

    var end = p > 0.92;
    if (appCta) appCta.classList.toggle('on', !end);
    if (cta) cta.classList.toggle('on', end || reduced);
    if (hint) {
      hint.textContent = end
        ? 'Fine del chip · Catalogo'
        : 'Core ' + (idx + 1) + ' di ' + scenes.length + ' · Scorri';
    }
  }

  function loop() {
    var now = performance.now();
    var dt = Math.max(1, now - lastT);
    var dtSec = Math.min(0.1, dt / 1000);
    var target = rawProgress();
    var k = reduced ? 1 : (1 - Math.exp(-dtSec * 6.5));
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.0005) current = target;
    apply(current);
    var inst = (current - lastP) / (dt / 1000);
    vel = vel * 0.72 + inst * 0.28;
    lastP = current;
    lastT = now;
    if (now - lastEmit >= 48) {
      lastEmit = now;
      var r = sec.getBoundingClientRect();
      window.dispatchEvent(new CustomEvent('hero-progress', {
        detail: {
          progress: current,
          velocity: vel,
          direction: vel < 0 ? -1 : 1,
          index: shown,
          inHero: r.bottom > 0 && r.top < window.innerHeight,
        },
      }));
    }
    requestAnimationFrame(loop);
  }

  setHeight();
  buildDock();
  apply(0);
  loop();
  window.addEventListener('resize', setHeight, { passive: true });

  fetch('data/projects.json?v=27', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (Array.isArray(d) && d.length) {
        scenes = d.map(function (p) { return [p.name + '.', p.description || '', p.url || null]; });
        shown = -1;
        setHeight();
        buildDock();
        apply(current);
      }
    })
    .catch(function () {});
})();
