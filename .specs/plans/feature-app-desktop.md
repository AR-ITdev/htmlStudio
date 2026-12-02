# Feature: Applicazione desktop

## Obiettivo

Rendere disponibile Landing Builder come applicazione desktop locale riutilizzando le funzionalità di gestione dei progetti.

## Dipendenze

Editor web e importazione/esportazione locale completati. Tauri v2 è stato scelto dall'utente il 2026-12-01.

## Stack

Tauri v2 e React/Next.js esistenti. Il frontend desktop viene compilato come export statico; la build web standard non cambia.

## Comportamento dei file

- L'apertura di un progetto `.hstudio` usa il dialogo nativo con filtro dedicato. Il percorso selezionato viene verificato per estensione e dimensione tramite `stat` prima della lettura; il parser `.hstudio` esistente applica poi le stesse validazioni web.
- Il salvataggio `.hstudio`, l'export ZIP e il download dei singoli file usano il dialogo nativo di salvataggio. Se l'utente annulla, il progetto non viene marcato come salvato.
- Importazione di codice e immagini resta esplicita tramite i selettori file dell'interfaccia.
- `tauri-plugin-fs` riceve scope solo sui file selezionati dal dialogo nativo; non è concesso accesso generico alle cartelle o alle unità. Non ci sono backend, autosalvataggio o caricamenti remoti.

## Sviluppo e build

Da `web/`:

```bash
npm run tauri:dev
npm run tauri:build
```

La build desktop Next.js usa `npm run build:desktop` e genera `web/out`; la build web ordinaria continua a usare `npm run build`. Su Windows i bundle MSI e NSIS sono generati in `web/src-tauri/target/release/bundle/`.
Le porte locali sono distinte: sviluppo web `3010`, Tauri `3011`, test E2E `3012`.

La workflow `.github/workflows/desktop-build.yml` compila i bundle MSI/NSIS su Windows, DEB/AppImage su Ubuntu 22.04 e DMG su macOS per le pull request o tramite avvio manuale. Carica i pacchetti come artifact Actions per 7 giorni per consentire la verifica, senza pubblicare release.

## Output atteso

Applicazione desktop locale coerente con i flussi e i formati del prodotto web, con comportamento di accesso ai file definito e verificato.

## Status

[x] Implementata e verificata localmente su Windows; CI multipiattaforma completata con build e upload artifact MSI/NSIS, DEB/AppImage e DMG.

## Riferimenti

- [ADR-003 — Applicazione desktop Tauri](../../ADR.md#adr-003--applicazione-desktop-tauri)
- [README dell'app web](../../web/README.md)
