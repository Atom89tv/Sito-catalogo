# Giovanni's Portfolio — prima fetta

Portfolio statico + PWA FoglioPronto. Nessun backend, API o database server.
Nessuna pubblicazione effettuata da questa build: è pronta per revisione anteprima.

## Struttura
- `index.html` — catalogo hero premium a scorrimento, card da `data/projects.json`, ricerca client.
- `progetti/foglio-pronto/` — scheda progetto.
- `app/foglio-pronto/` — PWA locale: importa/fotografa, pagine aggiungi/elimina/riordina/ruota,
  PDF A4 sul dispositivo, archivio IndexedDB, condividi/download, manifest + service worker offline.
- `assets/` — design system hero, icone SVG (Visione), `og-image.png` per anteprime social, reveal/parallasse senza librerie.
- `vercel.json` — solo header cache statici; nessuna funzione server.

## Test locale
```bash
python3 -m http.server 8000
```
Apri `/`, `/progetti/foglio-pronto/`, `/app/foglio-pronto/`.

## Limiti noti
- Niente bordi automatici, ritaglio prospettico o OCR in questa fetta; PDF immagine non ricercabile (con orientamento A4 verticale/orizzontale automatico).
- Camera/condivisione file variano per browser; IndexedDB soggetto a quota/pulizia browser.
- Icone PNG `180`/`192`/`512` e variante `maskable-512` generate dall'SVG Visione incluse in `app/foglio-pronto/icons/`.
- Nome catalogo: Giovanni's Portfolio (scelto da Giovanni il 2026-12-30).

## Prima di push/deploy
1. Approvazione anteprima Giovanni (design hero, nome, testi).
2. Push su Atom89tv/Sito-catalogo (contenuto di questa cartella alla radice repo).
3. Progetto Vercel statico team gionny, output radice, nessuna funzione; dominio *.vercel.app gratuito.
4. Verifica post-deploy: pagine, manifest/service worker, installazione, offline, limiti Hobby.
