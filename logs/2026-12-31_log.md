# Daily Handoff - 2026-12-31

## 1. File modificati o creati
- `[NEW] app/print-calculator/index.html` — UI Print Calculator locale
- `[NEW] app/print-calculator/app.css` — layout mobile/desktop rame/ciano
- `[NEW] app/print-calculator/app.js` — flusso import/costi/bobine/storico
- `[NEW] app/print-calculator/print-core.js` — parser/logica Ultron integrati
- `[NEW] app/print-calculator/manifest.webmanifest` — PWA Print Calculator
- `[NEW] app/print-calculator/service-worker.js` — cache offline app
- `[NEW] app/print-calculator/icons/icon.svg` — icona bobina app
- `[NEW] assets/icons/print-calculator.svg` — icona catalogo Visione
- `[MOD] data/projects.json` — sesta app Print Calculator
- `[MOD] index.html` — catalogo/Hero v27 CORE 06
- `[MOD] assets/hero-3d.js` — bobina 3D CORE 06
- `[MOD] assets/hero-controller.js` — sesta scena/dock Print
- `[NEW] daily_log.md` — handoff Antigravity giornaliero
- `[NEW] logs/2026-12-31_log.md` — copia archivio handoff
- `[NEW] print-calculator-core.zip` — pacchetto tecnico Ultron, SHA b17e1497
- `[NEW] print-calculator-design/v1/*` — mockup/spec/icona Visione A1

## 2. Aggiornamento mappa (per Graphify)
- SÌ — nuovi moduli `app/print-calculator/app.js`, `print-core.js`; Hero/catalogo collegati a CORE 06.

## 3. Errori aperti o test falliti
- Nessun test fallito finale: core 11/11, extra 4/4, totale 15/15.
- Screenshot mobile non eseguito: nessun Chromium/Playwright disponibile.
- Golden test file Bambu reale mancante; fixture sintetiche soltanto.

## 4. Punti da revisionare (priorità per Antigravity)
- Parser `.gcode.3mf/.gcode` reale Bambu/Orca: grammi/tempo/slot/purge.
- Mobile reale 360px/Hero CORE 06: overflow, dock sei pulsanti.
- Storage locale bobine/preventivi: limiti localStorage, backup/export JSON.

## 5. Comando/Contesto di verifica
- `node --test print-calculator-core/tests/print-calculator.test.mjs`
- Live: https://catarisano-portfolio.vercel.app/app/print-calculator/ — deploy READY, HTTP 200 verificati.
