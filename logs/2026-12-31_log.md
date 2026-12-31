# Daily Log - 2026-12-31

## Commit pushati oggi
- `72da329` Ripristina versione completa Hero v25 e tutte le 5 app da Vercel
- `a09657e` Hero v26 Inside the Chip, test Cloudflare in Ping Play e fix PDF Creator
- `ec9fded` Print Calculator v0.1.0 CORE 06: import Bambu locale, bobine AMS, costo e prezzo vendita
- `3849079` Daily handoff 2026-12-31 per Antigravity
- `1ee8779` Print Calculator v0.1.1: core Ultron, materialBase, updateSpool, test 19/19
- `3c0df92` Print Calculator v0.1.1: CSS pulito Visione e icona maskable
- `3b9b607` Print Calculator: manifest/SW senza PNG non deployabili, icona maskable SVG
- `3c19d00` Print Calculator v0.1.1: icone PNG dedicate 180/192/512
- `622a3de` Print Calculator v0.1.1: dialog live, materiale custom, manifest PNG, test 20/20

## File creati/modificati
- `[Ultron] app/print-calculator/print-core.js` parser testa+coda, plate 3MF try/catch, material/materialBase, updateSpool, resolveActualGramsBySlot, v0.1.1
- `[Jarvis] app/print-calculator/print-core.js` soglia testa+coda 250KB e preservazione campi extra in updateSpool
- `[Ultron] tests/print-calculator.test.mjs` regressioni bug 1-5 e core; `[Jarvis]` regressione G-code 300-500KB con header block
- `[Jarvis] app/print-calculator/app.js` amsSlot/materiale custom preservati, preset tariffa invalidano preventivo, dialog grammi live e 0 reale, save localStorage try/catch
- `[Visione] app/print-calculator/app.css` CSS unico pulito, duplicati coda unificati, verifica 360px statica/simulata
- `[Visione] app/print-calculator/icons/icon-maskable.svg` bobina maskable rame/ciano; `[Jarvis] icons/icon-180.png, icon-192.png, icon-512.png` PNG dedicati da sorgente Visione
- `[Jarvis] app/print-calculator/index.html, manifest.webmanifest, service-worker.js` v0.1.1, ?v=2, cache print-calculator-v0.1.1, icone dedicate, apple-touch-icon 180
- `[Jarvis] data/projects.json` Print Calculator version 0.1.1
- `[Jarvis] daily_log.md, logs/2026-12-31_log.md` handoff Antigravity formato standard

## Verifiche eseguite
- `node --check app/print-calculator/app.js app/print-calculator/print-core.js app/print-calculator/service-worker.js tests/print-calculator.test.mjs` OK (singoli file)
- Validazione JSON Python su `data/projects.json`, `vercel.json`, manifest app e root: OK
- `node --test tests/print-calculator.test.mjs` 20/20 verde
- SHA-256 PNG locali = PNG su main dopo commit `3c19d00`; grep sezione CSS duplicata: assente
- NON testato: mobile reale 360px/screenshot, file Bambu/Orca reale, plate reale >64MB, PWA/browser reale, deploy Vercel post-push

## Aggiornamento mappa Graphify
- SÌ - nuovi da indicizzare: `tests/print-calculator.test.mjs`, `daily_log.md`, `logs/2026-12-31_log.md`

## Punti aperti / rischi per Antigravity
- `app/print-calculator/print-core.js:parseGcodeHeader` overlap testa+coda 250-500KB: verificare config duplicata e summary coda su file reale
- `app/print-calculator/print-core.js:parsePrintFile` plate >64MB con slice_info: warning non bloccante, da provare con .gcode.3mf reale grande
- `app/print-calculator/app.js:refreshDeductionSummary` dialog live dipende da calculation globale; provare fallita/parziale su telefono
- `app/print-calculator/service-worker.js` cache v0.1.1 con PNG: verificare installazione PWA e apple-touch-icon su iOS/Android reali
- `app/print-calculator/app.css` 360px solo verifica statica Visione: overflow/touch da confermare su dispositivo reale
