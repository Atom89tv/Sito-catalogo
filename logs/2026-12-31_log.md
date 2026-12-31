# Daily Handoff - 2026-12-31

## 1. File modificati o creati
- `[MOD] index.html, assets/hero-3d.js, assets/hero-controller.js` — Hero v26/v27, CORE 06 Print
- `[MOD] app/ping-play/app.js, app/foglio-pronto/app.js` — test Cloudflare, fix PDF Creator
- `[MOD] data/projects.json` — Print Calculator 0.1.1 in catalogo
- `[NEW] app/print-calculator/index.html, app/print-calculator/app.js` — UI import, bobine AMS, costi, prezzo
- `[NEW] app/print-calculator/print-core.js` — parser Bambu/Orca Ultron, v0.1.1
- `[NEW] app/print-calculator/app.css, app/print-calculator/icons/icon.svg` — CSS Visione pulito, icona bobina
- `[NEW] app/print-calculator/icons/icon-maskable.svg, icon-180.png, icon-192.png, icon-512.png` — icone PWA dedicate
- `[NEW] app/print-calculator/manifest.webmanifest, app/print-calculator/service-worker.js` — PWA offline, cache v0.1.1
- `[NEW] assets/icons/print-calculator.svg` — icona catalogo Visione
- `[NEW] tests/print-calculator.test.mjs` — regressioni core, finale 20/20
- `[NEW] app/pocket-pet/pet-core.js` — logica Lumì v2 Ultron, 13/13
- `[NEW] tests/pocket-pet.test.mjs` — test decay, cibi, migrazione salvataggi
- `[MOD] app/pocket-pet/index.html` — markup Lumì v0.2.0 integrato
- `[NEW] app/pocket-pet/app.css, app/pocket-pet/pet-sprites.js` — console/sprite pixel Visione, integrazione in corso
- `[NEW] app/pocket-pet/icons/icon.svg, app/pocket-pet/icons/icon-maskable.svg` — icone pet pixel Visione
- `[MOD] app/pocket-pet/manifest.webmanifest, app/pocket-pet/service-worker.js` — PWA Lumì, integrazione in corso
- `[NEW] daily_log.md, logs/2026-12-31_log.md` — handoff Antigravity giornaliero

## 2. Aggiornamento mappa (per Graphify)
- SÌ — nuovi moduli `print-core.js`, `pet-core.js`, `pet-sprites.js` (`drawScene`), test in `tests/`, Hero CORE 06.

## 3. Errori aperti o test falliti
- Nessun test fallito finale: Print Calculator 20/20, Lumì core 13/13, sprite mock OK.
- Non testato: mobile reale 360px/screenshot, file Bambu/Orca reale, plate >64 MB.
- Lumì: integrazione completa app.js/PNG/push non verificata a HEAD `63d6fb7`.

## 4. Punti da revisionare (priorità per Antigravity)
- `print-core.js:parseGcodeHeader/parsePrintFile` — overlap testa+coda, plate reale >64 MB.
- Lumì `pet-core.js`+`pet-sprites.js` — DOM, storage, rendering canvas, mobile reali.
- Print/Lumì localStorage e PWA — limiti, backup/export, installazione iOS/Android.

## 5. Comando/Contesto di verifica
- `node --test tests/print-calculator.test.mjs tests/pocket-pet.test.mjs`
- Live Print: https://catarisano-portfolio.vercel.app/app/print-calculator/
