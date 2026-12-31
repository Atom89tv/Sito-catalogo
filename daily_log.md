# Daily Log - 2026-12-31

## Commit pushati oggi
- `72da329` Ripristina Hero v25 e 5 app; `a09657e` Hero v26 Inside the Chip, Ping Play, fix PDF Creator
- `ec9fded` Print Calculator v0.1.0; `3849079` Daily handoff; `1ee8779` Print v0.1.1 core Ultron test 19/19
- `3c0df92` Print CSS Visione; `3b9b607` Print manifest/SW; `3c19d00` Print icone PNG; `622a3de` Print v0.1.1 dialog live test 20/20
- `00488b7` Daily log TASK #1; `63d6fb7` Lumì v0.2.0 pet-core v2 Ultron
- `d2bb353` Lumì UI Visione CSS/sprites/icone; `0d4d27f` Daily handoff intermedio team
- `2c28628` Lumì integrazione Jarvis index/app.js/PWA/catalogo; `0be7481` Lumì icone PNG 180/192/512
- `1d9382f` Lumì rimossi WebP; `10cc672` Daily log TASK #2; commit Lumì v0.2.1 TASK #3 a seguire su main

## File creati/modificati
- `[Ultron] app/pocket-pet/pet-core.js` stato v2, decay cap, sonno, 4 cibi/preferito/dolci, cacchine, XP/stadi, migrazione v0.1.0
- `[Ultron] tests/pocket-pet.test.mjs` 13 test core Lumì; `[Ultron] app/print-calculator/print-core.js, tests/print-calculator.test.mjs` TASK #1
- `[Visione] app/pocket-pet/app.css, pet-sprites.js` console pocket 360px, drawScene pixel art 4 stanze/3 specie/stadi/pose
- `[Visione] app/pocket-pet/icons/icon.svg, icon-maskable.svg` pixel pet; `[Jarvis] icons/icon-180.png, icon-192.png, icon-512.png` da maskable
- `[Jarvis] app/pocket-pet/index.html, app.js` Catalogo/audio, loop, menu cibo a morsi, carezze, mini-gioco stelline, chiptune, storage try/catch
- `[Jarvis] app/pocket-pet/manifest.webmanifest, service-worker.js` PWA v0.2.0 cache pocket-pet-v0.2.0 icone dedicate
- `[Jarvis] data/projects.json, vercel.json` Lumì 0.2.0 descrizione/feature, no-cache pocket-pet index/manifest/SW
- `[Jarvis] app/pocket-pet/assets/*.webp` rimossi 3 WebP inutilizzati, pixel art 100% procedurale
- `[Jarvis] daily_log.md, logs/2026-12-31_log.md` handoff finale; TASK #3 v0.2.1: coordinate particelle/HUD/cibo specie [Visione], app.js sonno/bellyAche/stelline [Jarvis], regressioni sprites [Ultron+Jarvis]

## Verifiche eseguite
- `node --check` app.js/pet-core.js/pet-sprites.js/service-worker.js/tests pocket-pet: OK
- Validazione JSON manifest pocket-pet, data/projects.json, vercel.json: OK
- `node --test tests/pocket-pet.test.mjs tests/print-calculator.test.mjs` 37/37 verde (Lumì 17/17 con regressioni sprites, Print 20/20)
- Render mock canvas 6 scene Lumì ispezionato visivamente: specie/stanze/pose riconoscibili; live pocket-pet HTTP 200 v0.2.0
- NON testato: telefono reale 360px/screenshot, audio reale, installazione PWA iOS/Android, salvataggio v0.1.0 reale su dispositivo

## Aggiornamento mappa Graphify
- SÌ - nuovi da indicizzare: `app/pocket-pet/pet-core.js`, `pet-sprites.js`, `app.js`, `tests/pocket-pet.test.mjs`

## Punti aperti / rischi per Antigravity
- `app/pocket-pet/app.js:loop` frame step 150ms e particelle: verificare fluidità/batteria su telefono reale
- `app/pocket-pet/pet-sprites.js:drawScene` rendering reale canvas/clip cibo a morsi da confermare in browser mobile
- `app/pocket-pet/pet-core.js:applyOfflineDecay` cap 24h/cacchine 8h: bilanciamento bisogni da provare in uso reale
- `app/pocket-pet/service-worker.js` cache v0.2.0 con PNG: verificare aggiornamento da v0.1.0 e installazione PWA
- `app/print-calculator/print-core.js:parsePrintFile` plate reale >64MB e file Bambu/Orca reale ancora da provare
